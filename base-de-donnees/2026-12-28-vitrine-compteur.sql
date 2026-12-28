-- ═══════════════════════════════════════════════════════════════════
--  LE COMPTEUR DE LA VITRINE (28/12/2026, le patron : « Les deux », pour
--  le compteur et l'image du jour, après l'étude « comment faire payer »).
--
--  Le commerçant partage sa vitrine sans savoir si quelqu'un la regarde.
--  Le compteur lui dit, pour la semaine : combien de visites, combien
--  d'articles touchés, combien de commandes envoyées sur WhatsApp, et
--  quels articles plaisent le plus. C'est ce qui lui donne envie de
--  partager tous les jours, et plus tard la base d'une limite du gratuit
--  (étude : « gratuit jusqu'à 30 commandes par mois »).
--
--  ⚠️ CE QUI EST GARDÉ, ET RIEN D'AUTRE : la vitrine (slug), le jour (heure
--  de Douala), trois nombres et, par article, son NOM et un nombre de
--  touches. Jamais l'adresse du client, son téléphone, ce qu'il a mis au
--  panier ni le montant : la commande, elle, part sur WhatsApp.
--
--  · vitrine_compter(slug, quoi, article) : ouverte à anon (la vitrine est
--    publique). Ne compte que pour une vitrine ALLUMÉE qui existe, pour ne
--    pas laisser n'importe qui remplir la table de slugs inventés.
--    ⚠️ Quelqu'un peut gonfler les chiffres d'une vitrine : ce sont des
--    statistiques, jamais de l'argent ni un droit. Plafonds par jour.
--  · vitrine_stats_lire(code, pin) : le PATRON seulement (même porte que
--    boutique_lire, avec le compteur d'essais de PIN), pour SA vitrine.
--
--  Joué d'abord sur MyBoutiQ-essai (kjjfmkobvuqwnfmhsbrq), banc en bas.
-- ═══════════════════════════════════════════════════════════════════

create table if not exists public.vitrine_stats (
  slug      text not null,
  jour      date not null,
  vues      integer not null default 0,
  touches   integer not null default 0,
  commandes integer not null default 0,
  arts      jsonb not null default '{}'::jsonb,   -- { "Riz": 12, "Huile": 3 }
  primary key (slug, jour)
);
alter table public.vitrine_stats enable row level security;
-- Aucune règle : personne ne lit ni n'écrit la table directement.
revoke all on table public.vitrine_stats from anon, authenticated;

create or replace function public.vitrine_compter(p_slug text, p_quoi text, p_article text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_jour date := (now() at time zone 'Africa/Douala')::date;
  v_nm text;
begin
  if p_slug is null or p_slug !~ '^[a-z0-9-]{6,60}$' then return; end if;
  if p_quoi not in ('vue', 'touche', 'commande') then return; end if;
  if not exists (select 1 from boutiques b
                  where b.data->'cfg'->'vitrine'->>'slug' = p_slug
                    and b.data->'cfg'->'vitrine'->>'on' = 'true') then return; end if;
  -- Le nom tel que la vitrine l'affiche, nettoyé comme dans vitrine_lire.
  v_nm := left(trim(regexp_replace(coalesce(p_article, ''), '[<>"`\u0001-\u001f]', ' ', 'g')), 60);

  insert into vitrine_stats as s (slug, jour) values (p_slug, v_jour)
  on conflict (slug, jour) do nothing;

  update vitrine_stats s set
    vues      = s.vues      + case when p_quoi = 'vue'      and s.vues      < 100000 then 1 else 0 end,
    commandes = s.commandes + case when p_quoi = 'commande' and s.commandes < 100000 then 1 else 0 end,
    touches   = s.touches   + case when p_quoi = 'touche'   and s.touches   < 100000 then 1 else 0 end,
    -- Un article de plus seulement s'il en reste la place (300 noms par jour).
    arts = case
      when p_quoi <> 'touche' or v_nm = '' then s.arts
      when s.arts ? v_nm then jsonb_set(s.arts, array[v_nm], to_jsonb(least(100000, (s.arts->>v_nm)::int + 1)))
      when (select count(*) from jsonb_object_keys(s.arts)) < 300 then s.arts || jsonb_build_object(v_nm, 1)
      else s.arts end
  where s.slug = p_slug and s.jour = v_jour;
end;
$$;

create or replace function public.vitrine_stats_lire(p_code text, p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.boutiques%rowtype;
  v_wait int; v_slug text; v_jour date := (now() at time zone 'Africa/Douala')::date;
  v_jours jsonb; v_top jsonb;
begin
  v_wait := public._pin_attente(p_code);
  if v_wait > 0 then raise exception 'PIN_BLOQUE:%', v_wait using errcode = 'P0001'; end if;
  select * into v_row from public.boutiques where code = p_code and actif = true limit 1;
  if v_row.id is null or public._boutique_role_du_pin(v_row, p_pin) is distinct from 'patron' then
    perform public._pin_echec(p_code);
    return null;
  end if;
  perform public._pin_succes(p_code);
  v_slug := v_row.data->'cfg'->'vitrine'->>'slug';
  if v_slug is null or v_slug !~ '^[a-z0-9-]{6,60}$' then return jsonb_build_object('jours', '[]'::jsonb, 'top', '[]'::jsonb); end if;

  -- Les 7 derniers jours, aujourd'hui compris, même les jours vides.
  select coalesce(jsonb_agg(jsonb_build_object('jour', d::date, 'vues', coalesce(s.vues, 0),
           'touches', coalesce(s.touches, 0), 'commandes', coalesce(s.commandes, 0)) order by d), '[]'::jsonb)
    into v_jours
    from generate_series(v_jour - 6, v_jour, interval '1 day') d
    left join vitrine_stats s on s.slug = v_slug and s.jour = d::date;

  -- Les 5 articles les plus touchés sur ces 7 jours.
  select coalesce(jsonb_agg(jsonb_build_object('nm', k, 'n', n) order by n desc, k), '[]'::jsonb)
    into v_top
    from (select e.key k, sum((e.value)::int) n
            from vitrine_stats s, jsonb_each_text(s.arts) e
           where s.slug = v_slug and s.jour > v_jour - 7
           group by e.key order by 2 desc, 1 limit 5) t;

  return jsonb_build_object('jours', v_jours, 'top', v_top);
end;
$$;

revoke all on function public.vitrine_compter(text, text, text) from public;
revoke all on function public.vitrine_stats_lire(text, text) from public;
grant execute on function public.vitrine_compter(text, text, text) to anon, authenticated;
grant execute on function public.vitrine_stats_lire(text, text) to anon, authenticated;
