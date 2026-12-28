-- ═══════════════════════════════════════════════════════════════════
--  25.47 — LES PRIX À DISCUTER (28/12/2026, le patron : « Les négociations
--  de prix, comment gérer ça ? » puis « Oui, prépare-les »).
--
--  · vitrine_lire rend aussi 'neg' (true) pour un article que le
--    commerçant a coché « prix à discuter » (article.neg dans boutiques.data).
--    Rien d'autre ne sort : ni prix plancher, ni prix d'achat.
--  · vitrine_commande_envoyer garde aussi 'pp' : le prix que le client
--    propose pour une unité, seulement s'il est plus bas que le prix de la
--    vitrine. Le total de la commande reste celui de la vitrine.
--
--  Les deux fonctions sont recopiées telles qu'elles sont en production
--  (vérifié le 28/12 : identiques à 2026-12-06-vitrine-publique.sql et
--  2026-12-28-vitrine-commandes.sql), avec seulement ces deux ajouts.
--  Les droits ne changent pas (create or replace les garde).
--  Joué d'abord sur MyBoutiQ-essai (kjjfmkobvuqwnfmhsbrq).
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
      -- 25.47 : « prix à discuter », coché par le commerçant (Ma vitrine).
      coalesce(a->>'neg', '') in ('true', '1') neg,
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
      'neg', case when neg then true end,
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

create or replace function public.vitrine_commande_envoyer(p_slug text, p_code text, p_lignes jsonb)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  re_sale constant text := '[<>"`\u0001-\u001f]';
  v_l jsonb; v_tot numeric := 0; x jsonb; v_q numeric; v_px numeric; v_pp numeric;
begin
  if p_slug is null or p_slug !~ '^[a-z0-9-]{6,60}$' then return false; end if;
  if p_code is null or p_code !~ '^[A-Z2-9]{4,8}$' then return false; end if;
  if jsonb_typeof(p_lignes) <> 'array' or jsonb_array_length(p_lignes) < 1 or jsonb_array_length(p_lignes) > 50 then return false; end if;
  if not exists (select 1 from boutiques b
                  where b.data->'cfg'->'vitrine'->>'slug' = p_slug
                    and b.data->'cfg'->'vitrine'->>'on' = 'true') then return false; end if;
  -- Une vitrine ne reçoit pas plus de 100 commandes par jour.
  if (select count(*) from vitrine_commandes where slug = p_slug and cree > now() - interval '1 day') >= 100 then return false; end if;

  v_l := '[]'::jsonb;
  for x in select * from jsonb_array_elements(p_lignes) loop
    if jsonb_typeof(x) <> 'object' or coalesce(trim(x->>'nm'), '') = '' then continue; end if;
    v_q := case when coalesce(x->>'q', '') ~ '^[0-9]{1,4}(\.[0-9]{1,2})?$' then (x->>'q')::numeric else 0 end;
    if v_q <= 0 or v_q > 1000 then continue; end if;
    v_px := case when coalesce(x->>'px', '') ~ '^[0-9]{1,9}$' then (x->>'px')::numeric else 0 end;
    -- 25.47 : le prix que le client propose (par unité), seulement s'il est
    -- plus bas que celui de la vitrine. Ce n'est qu'une proposition : le
    -- total reste celui de la vitrine, et la caisse ne change rien seule.
    v_pp := case when coalesce(x->>'pp', '') ~ '^[0-9]{1,9}$' then (x->>'pp')::numeric else 0 end;
    if v_pp <= 0 or (v_px > 0 and v_pp >= v_px) then v_pp := null; end if;
    v_l := v_l || jsonb_strip_nulls(jsonb_build_object(
      'nm', left(trim(regexp_replace(x->>'nm', re_sale, ' ', 'g')), 60),
      'so', nullif(left(trim(regexp_replace(coalesce(x->>'so', ''), re_sale, ' ', 'g')), 30), ''),
      'q', v_q, 'px', nullif(v_px, 0), 'pp', v_pp));
    v_tot := v_tot + v_q * v_px;
  end loop;
  if jsonb_array_length(v_l) = 0 then return false; end if;

  delete from vitrine_commandes where slug = p_slug and cree < now() - interval '60 days';
  insert into vitrine_commandes (slug, code, lignes, total) values (p_slug, p_code, v_l, round(v_tot))
  on conflict (slug, code) do nothing;
  return found;
end;
$$;
