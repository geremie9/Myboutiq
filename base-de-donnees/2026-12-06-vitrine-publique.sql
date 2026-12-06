-- ═══════════════════════════════════════════════════════════════════
--  LA VITRINE PUBLIQUE (06/12/2026, le patron : « go pour la vitrine »).
--
--  Une page par boutique, myboutiq.online/b/<slug>, que Google et les
--  agents d'achat savent lire (balisage schema.org), et que le commerçant
--  partage dans son statut WhatsApp. Le client coche ses articles et
--  commande sur WhatsApp : MyVendeur (ou le patron) reçoit un message clair.
--
--  ⚠️ CE QUI SORT, ET RIEN D'AUTRE : le nom de la boutique, son numéro
--  WhatsApp, livraison / paiement / horaires (cfg.agent), le code
--  d'invitation (déjà imprimé sur chaque reçu), et pour chaque article :
--  nom, rayon, prix affiché, unité, photo (notre stockage ou /photos-off
--  seulement), « en stock » / « sur commande ». JAMAIS le code boutique,
--  le prix d'achat, le prix plancher, les quantités, les clients, les ventes.
--  ⚠️ Le stock n'est jamais dit « épuisé » : beaucoup de commerçants ne
--  comptent pas (cerveau.js, jamaisCompte) — 0 se lit « sur commande ».
--
--  La boutique choisit : cfg.vitrine = { on: true, slug, t } posé par le
--  PATRON dans l'app. Éteinte (on ≠ true) ou slug inconnu → null, la même
--  réponse : on ne dit pas qu'une vitrine existe mais est fermée.
--
--  68 boutiques le 06/12/2026 : le parcours de la table coûte moins qu'un
--  index. ⚠️ Au-delà de quelques milliers, ajouter
--    create index on boutiques ((data->'cfg'->'vitrine'->>'slug'));
--
--  Joué d'abord sur MyBoutiQ-essai (kjjfmkobvuqwnfmhsbrq) avec un petit banc
--  (rôle anon), puis en production.
-- ═══════════════════════════════════════════════════════════════════

create or replace function public.vitrine_lire(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  d jsonb; c jsonb; ag jsonb; arts jsonb; tel text; inv text;
  -- Une image sûre : notre stockage, ou une photo livrée avec l'app.
  re_img constant text := '^(https://bbncilovxzkcvlxvoqtg\.supabase\.co/storage/[A-Za-z0-9_/.%-]+|/?(photos-off|photos)/[A-Za-z0-9_/.%-]+\.(jpg|jpeg|png|webp))$';
  re_sale constant text := '[<>"`\u0001-\u001f]';
begin
  if p_slug is null or p_slug !~ '^[a-z0-9-]{6,60}$' then return null; end if;
  select b.data into d from boutiques b
   where b.data->'cfg'->'vitrine'->>'slug' = p_slug
     and b.data->'cfg'->'vitrine'->>'on' = 'true'
   order by b.updated_at desc nulls last
   limit 1;
  if d is null or jsonb_typeof(d->'cfg') <> 'object' then return null; end if;
  c := d->'cfg';
  ag := case when jsonb_typeof(c->'agent') = 'object' then c->'agent' else '{}'::jsonb end;

  -- Les articles : un prix (le sien ou celui d'une sorte), pas supprimés.
  with a0 as (
    select a, ord from jsonb_array_elements(case when jsonb_typeof(d->'articles') = 'array' then d->'articles' else '[]'::jsonb end) with ordinality t(a, ord)
     where jsonb_typeof(a) = 'object'
       and coalesce(a->>'supprime', 'false') not in ('true', '1')
       and coalesce(a->>'archive', 'false') not in ('true', '1')
       and coalesce(trim(a->>'nm'), '') <> ''
  ), a1 as (
    select ord,
      left(trim(regexp_replace(a->>'nm', re_sale, ' ', 'g')), 60) nm,
      left(trim(regexp_replace(coalesce(a->>'cat', ''), re_sale, ' ', 'g')), 30) cat,
      case when coalesce(a->>'px', '') ~ '^[0-9]{1,9}(\.[0-9]+)?$' then round((a->>'px')::numeric) else 0 end px,
      case when a->>'um' in ('kg', 'L') then a->>'um' end um,
      case when coalesce(a->>'img', '') ~ re_img then a->>'img' end img,
      case when coalesce(a->>'stk', a->>'stk0', '') ~ '^-?[0-9]{1,9}(\.[0-9]+)?$' then (coalesce(a->>'stk', a->>'stk0'))::numeric else 0 end stk,
      (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
          'nm', left(trim(regexp_replace(coalesce(v->>'nm', ''), re_sale, ' ', 'g')), 30),
          'px', case when coalesce(v->>'px', '') ~ '^[0-9]{1,9}(\.[0-9]+)?$' then nullif(round((v->>'px')::numeric), 0) end,
          'img', case when coalesce(v->>'img', '') ~ re_img then v->>'img' end,
          -- ⚠️ CASE et pas AND : SQL ne promet pas l'ordre, « 1.2.3 » casserait le cast.
          'ok', case when coalesce(v->>'stk', '') ~ '^[0-9]{1,9}(\.[0-9]+)?$' then (v->>'stk')::numeric > 0 else false end))), '[]'::jsonb)
         from (select v from jsonb_array_elements(case when jsonb_typeof(a->'vr') = 'array' then a->'vr' else '[]'::jsonb end) v
                where jsonb_typeof(v) = 'object' and coalesce(trim(v->>'nm'), '') <> '' limit 30) vv) vr
    from a0
  ), a2 as (
    select * from a1
     where px > 0 or exists (select 1 from jsonb_array_elements(vr) s where (s->>'px') is not null)
     order by ord limit 300
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'nm', nm, 'cat', nullif(cat, ''), 'px', nullif(px, 0), 'um', um, 'img', img,
      'ok', stk > 0 or exists (select 1 from jsonb_array_elements(vr) s where (s->>'ok')::boolean),
      'vr', case when jsonb_array_length(vr) > 0 then vr end)) order by ord), '[]'::jsonb)
    into arts from a2;

  -- Le numéro WhatsApp choisi pour la vitrine (cfg.vitrine.wa), sinon celui
  -- du patron. ⚠️ L'app ne touche pas cfg.tel : il sert aussi à reconnaître
  -- le propriétaire d'une boutique ancienne (index.html, _aMoi).
  tel := regexp_replace(coalesce(nullif(c->'vitrine'->>'wa', ''), c->>'tel', ''), '[^0-9]', '', 'g');
  if length(tel) < 8 or length(tel) > 15 then tel := null; end if;
  inv := coalesce(c->>'invite', ag->>'invite');
  if inv !~ '^[A-Z0-9]{5,10}$' or inv ~ '^PR' then inv := null; end if;

  return jsonb_strip_nulls(jsonb_build_object(
    'nom', left(trim(regexp_replace(coalesce(c->>'nom', ''), re_sale, ' ', 'g')), 60),
    'tel', tel,
    'cc', nullif(regexp_replace(coalesce(c->'pays'->>'cc', ''), '[^0-9]', '', 'g'), ''),
    'pays', left(regexp_replace(coalesce(c->'pays'->>'n', ''), re_sale, ' ', 'g'), 30),
    'sym', left(regexp_replace(coalesce(c->>'s', c->'pays'->>'s', 'F'), re_sale, ' ', 'g'), 6),
    'iso', case when coalesce(c->'pays'->>'c', '') ~ '^[A-Z]{3}$' then c->'pays'->>'c' end,
    'lang', case when c->>'lang' = 'en' then 'en' else 'fr' end,
    'livraison', nullif(left(trim(regexp_replace(coalesce(ag->>'livraison', ''), re_sale, ' ', 'g')), 300), ''),
    'horaires', nullif(left(trim(regexp_replace(coalesce(ag->>'horaires', ''), re_sale, ' ', 'g')), 120), ''),
    'paiement', (select jsonb_agg(k) from jsonb_array_elements_text(case when jsonb_typeof(ag->'paiement') = 'array' then ag->'paiement' else '[]'::jsonb end) k
                  where k in ('especes', 'orange', 'mtn', 'moov', 'livraison')),
    'invite', inv,
    'articles', arts));
end;
$$;

-- La vitrine est PUBLIQUE par nature : seule cette fonction est ouverte.
revoke all on function public.vitrine_lire(text) from public;
grant execute on function public.vitrine_lire(text) to anon, authenticated;
