-- 2026-12-13 — Audit O7 : le code équipe n'est plus gardé en clair nulle part.
--
-- Le constat (production, 13/12/2026) :
--   · les PIN servent toujours par leur empreinte bcrypt (pin_hash,
--     pin_vendeur_hash) : 69 boutiques sur 69 et 22 sur 22 ;
--   · MAIS le déclencheur _maj_empreintes_pin recopiait aussi le code équipe
--     en clair dans `pin_vendeur_clair`, « pour le rappeler au patron » :
--     8 boutiques le portaient ;
--   · et les empreintes elles-mêmes partaient vers le téléphone du patron
--     (droit SELECT sur toute la table). Une empreinte bcrypt d'un code de
--     4 à 6 chiffres se retrouve en quelques secondes hors ligne : la lire,
--     c'est lire le code ;
--   · 6 copies de boutiques supprimées (_sauvegarde_boutiques_supprimees)
--     gardaient elles aussi un PIN en clair.
--
-- Ce que change ce fichier :
--   1. le déclencheur ne recopie plus jamais le code en clair ;
--   2. les 8 copies en clair sont effacées, sans réveiller les autres
--      déclencheurs (ni updated_at, ni fusion des ventes, ni signal) ;
--   3. une contrainte garantit que la colonne reste vide. La colonne n'est
--      PAS supprimée : les téléphones en service la demandent encore
--      (select=code,data,pin_vendeur_clair) et un refus les empêcherait
--      d'ouvrir leur boutique. Ils la reçoivent vide, ce qu'ils savent déjà
--      gérer (« Le code équipe n'est plus sur ce téléphone »).
--   4. les téléphones ne peuvent plus lire `pin`, `pin_hash` ni
--      `pin_vendeur_hash`. Ils peuvent toujours les ÉCRIRE (changer de PIN).
--      ⚠️ Toute NOUVELLE colonne de `boutiques` devra recevoir son
--      « grant select (colonne) … to authenticated » : le droit n'est plus
--      donné sur la table entière.
--   5. les PIN en clair sortent des copies de boutiques supprimées.
--
-- Ce que le patron perd : un téléphone NEUF ne peut plus lui « rappeler » le
-- code équipe. Le téléphone où il l'a posé le garde ; sinon il en pose un
-- nouveau (Réglages → Code équipe → Nouveau).
--
-- Personne n'a à changer son code : les empreintes ne bougent pas.
--
-- Appliqué en production le 13/12/2026 à 19:03 UTC, sur l'accord du propriétaire.
-- Joué d'abord sur la base d'essai (kjjfmkobvuqwnfmhsbrq), avec le banc SQL
-- base-de-donnees/2026-12-13-code-equipe-sans-clair.banc.sql.

-- 1. Le déclencheur ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._maj_empreintes_pin()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_pin text := coalesce(new.pin, new.data->'cfg'->>'pin');
  v_pv  text := new.data->'cfg'->>'pinVendeur';
begin
  if v_pin is not null and length(trim(v_pin)) >= 4
     and (new.pin_hash is null or extensions.crypt(v_pin, new.pin_hash) <> new.pin_hash) then
    new.pin_hash := extensions.crypt(v_pin, extensions.gen_salt('bf', 8));
  end if;

  -- Chaîne vide = le patron retire l'accès vendeur : on efface l'empreinte.
  if v_pv is not null and length(trim(v_pv)) = 0 then
    new.pin_vendeur_hash := null;
  elsif v_pv is not null and length(trim(v_pv)) >= 4 then
    if new.pin_vendeur_hash is null
       or extensions.crypt(v_pv, new.pin_vendeur_hash) <> new.pin_vendeur_hash then
      new.pin_vendeur_hash := extensions.crypt(v_pv, extensions.gen_salt('bf', 8));
    end if;
  end if;

  -- ⚠️ 13/12/2026 (audit O7) : plus de « rappel » en clair. La colonne
  -- pin_vendeur_clair reste pour les téléphones qui la demandent, toujours
  -- vide. Un code lisible au serveur, c'est un code lisible par quiconque
  -- lit la base, ses copies ou la session du patron.
  new.pin_vendeur_clair := null;

  -- Aucun code en clair ne reste dans le blob partagé : ni celui du patron,
  -- ni celui de l'équipe.
  if new.pin_hash is not null then
    new.pin := null;
    new.data := new.data #- '{cfg,pin}';
  end if;
  new.data := new.data #- '{cfg,pinVendeur}';

  return new;
end;
$function$;
revoke execute on function public._maj_empreintes_pin() from public, anon, authenticated;

-- 2. Effacer les copies en clair, sans toucher au reste de la ligne ─────────
set local session_replication_role = replica;
update public.boutiques set pin_vendeur_clair = null where pin_vendeur_clair is not null;
set local session_replication_role = origin;

-- 3. Et qu'elle reste vide ─────────────────────────────────────────────────
alter table public.boutiques drop constraint if exists pin_vendeur_clair_toujours_vide;
alter table public.boutiques add constraint pin_vendeur_clair_toujours_vide
  check (pin_vendeur_clair is null);

-- 4. Les téléphones ne lisent plus ni PIN ni empreinte ───────────────────────
revoke select on table public.boutiques from anon, authenticated;
grant select (id, nom, code, secteur, pays, region, devise_symbole, devise_code,
              langue, telephone, fonds_depart, objectif, plan, actif, created_at,
              owner_id, updated_at, data, pin_vendeur_clair, abonne_jusqu)
  on table public.boutiques to authenticated;

-- 5. Les copies de boutiques supprimées ─────────────────────────────────────
update public._sauvegarde_boutiques_supprimees
   set boutique = (boutique - 'pin' - 'pin_vendeur_clair')
                  #- '{data,cfg,pin}' #- '{data,cfg,pinVendeur}'
 where boutique ? 'pin' or boutique ? 'pin_vendeur_clair'
    or (boutique->'data'->'cfg') ? 'pin' or (boutique->'data'->'cfg') ? 'pinVendeur';

-- ── Retour arrière ─────────────────────────────────────────────────────────
-- Les 8 codes effacés ne reviennent pas (c'est le but). Pour revenir au
-- comportement d'avant :
--   alter table public.boutiques drop constraint pin_vendeur_clair_toujours_vide;
--   grant select on table public.boutiques to authenticated;
--   puis remettre _maj_empreintes_pin d'avant (ci-dessous), suivie de
--   revoke execute on function public._maj_empreintes_pin() from public, anon, authenticated;
-- Le rappel reviendrait pour chaque boutique à la prochaine pose du code.
/*
CREATE OR REPLACE FUNCTION public._maj_empreintes_pin()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_pin text := coalesce(new.pin, new.data->'cfg'->>'pin');
  v_pv  text := new.data->'cfg'->>'pinVendeur';
begin
  if v_pin is not null and length(trim(v_pin)) >= 4
     and (new.pin_hash is null or extensions.crypt(v_pin, new.pin_hash) <> new.pin_hash) then
    new.pin_hash := extensions.crypt(v_pin, extensions.gen_salt('bf', 8));
  end if;
  if v_pv is not null and length(trim(v_pv)) = 0 then
    new.pin_vendeur_hash  := null;
    new.pin_vendeur_clair := null;
  elsif v_pv is not null and length(trim(v_pv)) >= 4 then
    if new.pin_vendeur_hash is null
       or extensions.crypt(v_pv, new.pin_vendeur_hash) <> new.pin_vendeur_hash then
      new.pin_vendeur_hash := extensions.crypt(v_pv, extensions.gen_salt('bf', 8));
    end if;
    new.pin_vendeur_clair := trim(v_pv);
  end if;
  if new.pin_hash is not null then
    new.pin := null;
    new.data := new.data #- '{cfg,pin}';
  end if;
  new.data := new.data #- '{cfg,pinVendeur}';
  return new;
end;
$function$;
*/
