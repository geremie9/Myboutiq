-- 04/12/2026 — appliqué en production (bbncilovxzkcvlxvoqtg), APRÈS avoir
-- été joué sur la base d'essai (kjjfmkobvuqwnfmhsbrq, voir ESSAI.md).
-- Trouvé en relisant toutes les fonctions et règles pour le dossier
-- d'audit (AUDIT-2026-12-04.md).
--
-- 1. LE PATRON POUVAIT RÉÉCRIRE SON ABONNEMENT.
--    La règle upd_owner autorise toute la ligne de SA boutique : par l'API,
--    sans passer par l'app, il pouvait vider `abonne_jusqu` (= accès libre,
--    voir index.html « RÈGLE QUI COMMANDE TOUT LE RESTE »), se mettre en
--    `plan` pro, annuler une suspension (`actif`). L'app n'écrit plus ces
--    colonnes qu'à la création : rien ne change pour elle. L'exploitant y
--    touche par admin_abonnement / admin_formule (SECURITY DEFINER :
--    current_user n'y est pas « authenticated »).
--    Banc d'essai : création en « pro jusqu'en 2099 » → gratuit, sans date ;
--    l'exploitant pose 2027-04-01 + suspension + pro ; le patron tente de
--    tout effacer → plan, date, suspension et propriétaire inchangés, son
--    nom et ses ventes bien écrits.
create or replace function public._proteger_colonnes_exploitant()
 returns trigger language plpgsql set search_path to 'public'
as $function$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    new.abonne_jusqu := null;
    new.plan := 'gratuit';
    new.actif := true;
  else
    new.abonne_jusqu := old.abonne_jusqu;
    new.plan := old.plan;
    new.actif := old.actif;
    new.owner_id := old.owner_id;
  end if;
  return new;
end $function$;
revoke execute on function public._proteger_colonnes_exploitant() from public, anon, authenticated;
create trigger trg_proteger_colonnes before insert or update on public.boutiques
  for each row execute function public._proteger_colonnes_exploitant();

-- 2. « SI VOUS SUPPRIMEZ VOTRE BOUTIQUE, TOUT EST EFFACÉ… AUCUNE COPIE N'EST
--    CONSERVÉE » (politique-confidentialite.html). Trois écarts mesurés :
--    a) la sauvegarde de nuit gardait des copies 60 jours, et la DERNIÈRE
--       copie de chaque boutique pour toujours, même supprimée ;
--    b) les photos restaient : la caisse demande à les effacer
--       (confirmerSupprBoutique), mais aucune règle ne l'y autorisait —
--       l'échec était muet ;
--    c) le compte (le numéro) restait, alors que la page dit « votre
--       boutique et votre compte ».
--    Banc d'essai : un patron à une boutique perd son compte, un patron à
--    deux boutiques le garde, l'exploitant le garde toujours ; ses photos
--    partent, celles d'une autre boutique et une photo partagée restent ;
--    une copie de 40 jours d'une boutique disparue part, une de 5 jours
--    reste.
CREATE OR REPLACE FUNCTION public.supprimer_ma_boutique(p_code text, p_pin text)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare v_row public.boutiques%rowtype; v_role text; v_wait int;
begin
  v_wait := public._pin_attente(p_code);
  if v_wait > 0 then
    raise exception 'PIN_BLOQUE:%', v_wait using errcode = 'P0001';
  end if;
  select * into v_row from public.boutiques where code = p_code and actif = true limit 1;
  if v_row.id is null then perform public._pin_echec(p_code); return false; end if;
  v_role := public._boutique_role_du_pin(v_row, p_pin);
  -- Seul le PATRON supprime. Un vendeur avec le PIN équipe est refusé.
  if v_role is distinct from 'patron' then
    perform public._pin_echec(p_code);
    return false;
  end if;
  perform public._pin_succes(p_code);
  delete from public.boutique_signal where code = p_code;
  delete from public.boutiques       where id = v_row.id;
  delete from public.pin_essais      where code = p_code;
  delete from public.pin_essais_code where code = p_code;
  -- « Aucune copie n'est conservée » doit rester vrai : ni la copie de
  -- sécurité interne, ni les sauvegardes de nuit (04/12/2026).
  delete from public._sauvegarde_boutiques_supprimees where (boutique->>'code') = p_code;
  delete from public.sauvegardes_boutiques where code = p_code;
  -- Le compte, s'il n'a plus aucune boutique (04/12/2026).
  begin
    if v_row.owner_id is not null
       and not exists (select 1 from public.boutiques where owner_id = v_row.owner_id)
       and not exists (select 1 from public.app_admins where user_id = v_row.owner_id) then
      delete from public.notif_envois where user_id = v_row.owner_id;
      delete from auth.users where id = v_row.owner_id;
    end if;
  exception when others then null;
  end;
  return true;
end;
$function$;
revoke execute on function public.supprimer_ma_boutique(text, text) from public;
grant execute on function public.supprimer_ma_boutique(text, text) to anon, authenticated, service_role;

-- Les copies d'une boutique qui n'existe plus partent au bout de 30 jours
-- (le temps de rattraper une erreur de l'exploitant, pas plus). Les 21
-- copies des doublons retirés le 03/12 partiront donc le 02/01/2027.
CREATE OR REPLACE FUNCTION public.sauvegarder_boutiques()
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare n int;
begin
  insert into public.sauvegardes_boutiques (code, nom, owner_id, actif, plan, abonne_jusqu, maj_boutique, data)
  select b.code, b.nom, b.owner_id, b.actif, b.plan, b.abonne_jusqu, b.updated_at, b.data
    from public.boutiques b
   where b.code is not null
     and not exists (
       select 1 from public.sauvegardes_boutiques s
        where s.code = b.code
          and s.maj_boutique is not distinct from b.updated_at
          and s.data = b.data);
  get diagnostics n = row_count;
  delete from public.sauvegardes_boutiques s
   where s.pris_le < now() - interval '60 days'
     and s.id <> (select max(s2.id) from public.sauvegardes_boutiques s2 where s2.code = s.code);
  delete from public.sauvegardes_boutiques s
   where s.pris_le < now() - interval '30 days'
     and not exists (select 1 from public.boutiques b where b.code = s.code);
  delete from public._sauvegarde_boutiques_supprimees
   where sauvegarde_le < now() - interval '30 days';
  return n;
end;
$function$;
revoke execute on function public.sauvegarder_boutiques() from public, anon, authenticated;

-- Le patron VOIT et EFFACE ses photos (nommées products/<code>-…, voir
-- index.html : « var path='products/'+(DB.cfg.code… »). Jamais celles
-- d'une autre boutique, jamais une photo devenue photo partagée. Sans la
-- règle SELECT, Postgres ne laisse rien effacer (mesuré sur la base
-- d'essai : 0 photo effacée avec la seule règle DELETE).
create policy patron_voit_ses_photos on storage.objects as permissive for select to authenticated
using (
  bucket_id = 'APP'
  and (storage.foldername(name))[1] = 'products'
  and exists (select 1 from public.boutiques b
               where b.owner_id = (select auth.uid())
                 and storage.objects.name like 'products/' || b.code || '-%')
);
create policy patron_efface_ses_photos on storage.objects as permissive for delete to authenticated
using (
  bucket_id = 'APP'
  and (storage.foldername(name))[1] = 'products'
  and exists (select 1 from public.boutiques b
               where b.owner_id = (select auth.uid())
                 and storage.objects.name like 'products/' || b.code || '-%')
  and not exists (select 1 from public.photos_partagees p
                   where p.url like '%/' || storage.objects.name)
);
