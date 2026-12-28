-- ═══════════════════════════════════════════════════════════════════
--  LA COMMANDE DE LA VITRINE ENTRE DANS LA CAISSE (28/12/2026, le patron :
--  « Oui, lance-la », après l'étude « ce que WhatsApp et Facebook ne font
--  pas » : la commande WhatsApp reste un message, se note dans un cahier,
--  s'oublie, et le stock ne bouge pas).
--
--  Le client touche « Commander » sur la vitrine : WhatsApp s'ouvre avec le
--  message (comme avant), et la vitrine envoie EN MÊME TEMPS la commande ici,
--  sous un petit code (« K7MQ ») écrit dans le message. Dans la caisse, le
--  commerçant voit « 🛒 Commande de la vitrine K7MQ » et la met au panier en
--  une touche : puis il encaisse (espèces, Orange, MTN, crédit) ou en fait
--  une commande à livrer, avec les écrans qu'il connaît déjà.
--
--  ⚠️ CE QUI EST GARDÉ : la vitrine (slug), le code, les lignes (nom de
--  l'article, sorte, quantité, prix vu sur la vitrine), l'heure, l'état.
--  JAMAIS le nom ni le téléphone du client : ils arrivent par WhatsApp.
--  ⚠️ Une commande d'ici n'est NI une vente NI une dette : rien ne bouge
--  dans la boutique tant que le commerçant ne l'a pas encaissée lui-même.
--  N'importe qui peut envoyer une commande à une vitrine allumée (comme un
--  message WhatsApp) : plafonds par jour, lignes et quantités bornées.
--  Effacées au bout de 60 jours.
--
--  · vitrine_commande_envoyer(slug, code, lignes) : anon.
--  · vitrine_commandes_lire(code, pin) : patron ou vendeur (même porte que
--    boutique_lire, avec le compteur d'essais de PIN), les commandes
--    « nouvelles » des 3 derniers jours de SA vitrine.
--  · vitrine_commande_traiter(code, pin, id, etat) : « prise » ou « refusee ».
--
--  Joué d'abord sur MyBoutiQ-essai (kjjfmkobvuqwnfmhsbrq).
-- ═══════════════════════════════════════════════════════════════════

create table if not exists public.vitrine_commandes (
  id      bigserial primary key,
  slug    text not null,
  code    text not null,
  lignes  jsonb not null,
  total   numeric not null default 0,
  etat    text not null default 'nouvelle' check (etat in ('nouvelle', 'prise', 'refusee')),
  cree    timestamptz not null default now(),
  traitee timestamptz,
  unique (slug, code)
);
create index if not exists vitrine_commandes_slug_cree on public.vitrine_commandes (slug, cree desc);
alter table public.vitrine_commandes enable row level security;
revoke all on table public.vitrine_commandes from anon, authenticated;
revoke all on sequence public.vitrine_commandes_id_seq from anon, authenticated;

create or replace function public.vitrine_commande_envoyer(p_slug text, p_code text, p_lignes jsonb)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  re_sale constant text := '[<>"`\u0001-\u001f]';
  v_l jsonb; v_tot numeric := 0; x jsonb; v_q numeric; v_px numeric;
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
    v_l := v_l || jsonb_strip_nulls(jsonb_build_object(
      'nm', left(trim(regexp_replace(x->>'nm', re_sale, ' ', 'g')), 60),
      'so', nullif(left(trim(regexp_replace(coalesce(x->>'so', ''), re_sale, ' ', 'g')), 30), ''),
      'q', v_q, 'px', nullif(v_px, 0)));
    v_tot := v_tot + v_q * v_px;
  end loop;
  if jsonb_array_length(v_l) = 0 then return false; end if;

  delete from vitrine_commandes where slug = p_slug and cree < now() - interval '60 days';
  insert into vitrine_commandes (slug, code, lignes, total) values (p_slug, p_code, v_l, round(v_tot))
  on conflict (slug, code) do nothing;
  return found;
end;
$$;

-- La porte du patron ou du vendeur : rend la ligne de la boutique, ou null.
create or replace function public._vitrine_porte(p_code text, p_pin text)
returns public.boutiques
language plpgsql
security definer
set search_path = public
as $$
declare v_row public.boutiques%rowtype; v_wait int;
begin
  v_wait := public._pin_attente(p_code);
  if v_wait > 0 then raise exception 'PIN_BLOQUE:%', v_wait using errcode = 'P0001'; end if;
  select * into v_row from public.boutiques where code = p_code and actif = true limit 1;
  if v_row.id is null or public._boutique_role_du_pin(v_row, p_pin) is null then
    perform public._pin_echec(p_code);
    return null;
  end if;
  perform public._pin_succes(p_code);
  return v_row;
end;
$$;

create or replace function public.vitrine_commandes_lire(p_code text, p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_row public.boutiques%rowtype; v_slug text; r jsonb;
begin
  v_row := public._vitrine_porte(p_code, p_pin);
  if v_row.id is null then return null; end if;
  v_slug := v_row.data->'cfg'->'vitrine'->>'slug';
  if v_slug is null or v_slug !~ '^[a-z0-9-]{6,60}$' then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'code', c.code, 'lignes', c.lignes,
           'total', c.total, 'cree', c.cree) order by c.cree), '[]'::jsonb)
    into r
    from (select * from vitrine_commandes
           where slug = v_slug and etat = 'nouvelle' and cree > now() - interval '3 days'
           order by cree desc limit 20) c;
  return r;
end;
$$;

create or replace function public.vitrine_commande_traiter(p_code text, p_pin text, p_id bigint, p_etat text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare v_row public.boutiques%rowtype; v_slug text;
begin
  if p_etat not in ('prise', 'refusee') then return false; end if;
  v_row := public._vitrine_porte(p_code, p_pin);
  if v_row.id is null then return false; end if;
  v_slug := v_row.data->'cfg'->'vitrine'->>'slug';
  update vitrine_commandes set etat = p_etat, traitee = now()
   where id = p_id and slug = v_slug and etat = 'nouvelle';
  return found;
end;
$$;

revoke all on function public.vitrine_commande_envoyer(text, text, jsonb) from public;
revoke all on function public._vitrine_porte(text, text) from public, anon, authenticated;
revoke all on function public.vitrine_commandes_lire(text, text) from public;
revoke all on function public.vitrine_commande_traiter(text, text, bigint, text) from public;
grant execute on function public.vitrine_commande_envoyer(text, text, jsonb) to anon, authenticated;
grant execute on function public.vitrine_commandes_lire(text, text) to anon, authenticated;
grant execute on function public.vitrine_commande_traiter(text, text, bigint, text) to anon, authenticated;
