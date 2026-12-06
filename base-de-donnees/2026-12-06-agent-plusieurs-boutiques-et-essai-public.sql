-- ═══════════════════════════════════════════════════════════════════
--  MyVendeur — plusieurs boutiques, l'essai pour toute boutique, le lien
--  public (06/12/2026). Le patron : « si le patron a plusieurs boutiques,
--  comment l'agent peut se comporter ? », « à travers juste un lien,
--  n'importe qui arrive à tester », puis « 10 messages par jour et 2000
--  tous, go ». Joué d'abord sur MyBoutiQ-essai, puis en production.
--
--  · agent_boutiques_du_patron(tel) : TOUTES ses boutiques (10 au plus),
--    au lieu de la plus récente — l'agent demande laquelle.
--  · agent_autoriser rend aussi `premier` : le premier jour d'usage de la
--    boutique (l'essai de 7 jours part de là).
--  · agent_demo + agent_demo_compter : le compteur du lien public, par
--    appareil et par adresse (empreintes, jamais l'adresse elle-même) et
--    pour tout le monde, vérifié ET compté d'un seul coup (deux requêtes
--    en même temps ne passent pas toutes les deux au-dessus du plafond).
--  · agent_purger : les compteurs de démo partent après 2 jours. Les
--    conversations de la démo (code « DEMO-VENDEUR », qui n'est pas une
--    boutique) partent déjà chaque nuit avec la règle des boutiques
--    disparues.
--  ⚠️ Fermé comme le reste : RLS sans politique, revoke, revoke execute.
-- ═══════════════════════════════════════════════════════════════════

create or replace function public.agent_boutiques_du_patron(p_tel text)
returns table (code text, nom text, data jsonb)
language sql
stable
security definer
set search_path to 'public'
as $$
  select b.code, coalesce(nullif(b.data #>> '{cfg,nom}', ''), b.nom), b.data
    from public.boutiques b
   where b.actif = true
     and length(regexp_replace(coalesce(p_tel, ''), '\D', '', 'g')) >= 8
     and right(regexp_replace(coalesce(b.data #>> '{cfg,tel}', ''), '\D', '', 'g'), 9)
       = right(regexp_replace(coalesce(p_tel, ''), '\D', '', 'g'), 9)
   order by b.updated_at desc nulls last
   limit 10;
$$;
revoke execute on function public.agent_boutiques_du_patron(text) from public, anon, authenticated;

create or replace function public.agent_autoriser(p_code text, p_pin text, p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_row  public.boutiques%rowtype;
  v_role text;
  v_wait int;
  v_ab   public.agent_boutiques%rowtype;
  v_reg  public.agent_reglages%rowtype;
  v_jour date := (now() at time zone 'Africa/Douala')::date;
  v_j    public.agent_usage%rowtype;
  v_mois int := 0;
  v_prem date;
begin
  select * into v_row from public.boutiques where code = p_code and actif = true limit 1;
  if v_row.id is not null and p_user is not null and v_row.owner_id = p_user then
    v_role := 'patron';
  else
    v_wait := public._pin_attente(p_code);
    if v_wait > 0 then
      return jsonb_build_object('ok', false, 'motif', 'bloque', 'attente', v_wait);
    end if;
    if coalesce(p_pin, '') = '' then
      return jsonb_build_object('ok', false, 'motif', 'acces');
    end if;
    if v_row.id is null then
      perform public._pin_echec(p_code);
      return jsonb_build_object('ok', false, 'motif', 'acces');
    end if;
    v_role := public._boutique_role_du_pin(v_row, coalesce(p_pin, ''));
    if v_role is null then
      perform public._pin_echec(p_code);
      return jsonb_build_object('ok', false, 'motif', 'acces');
    end if;
    perform public._pin_succes(p_code);
  end if;

  select * into v_reg from public.agent_reglages where id = 1;
  select * into v_ab  from public.agent_boutiques where code = p_code;
  select * into v_j   from public.agent_usage where code = p_code and jour = v_jour;
  select coalesce(sum(reponses), 0) into v_mois from public.agent_usage
   where code = p_code and date_trunc('month', jour) = date_trunc('month', v_jour);
  select min(jour) into v_prem from public.agent_usage where code = p_code;
  return jsonb_build_object('ok', true, 'role', v_role,
    'reglages', to_jsonb(v_reg),
    'boutique', case when v_ab.code is null then null else jsonb_build_object('actif', v_ab.actif, 'recharge', v_ab.recharge) end,
    'usage', jsonb_build_object('jour', jsonb_build_object('reponses', coalesce(v_j.reponses, 0), 'images', coalesce(v_j.images, 0)),
                                'mois', jsonb_build_object('reponses', v_mois)),
    'premier', v_prem);
end;
$$;
revoke execute on function public.agent_autoriser(text, text, uuid) from public, anon, authenticated;

create table if not exists public.agent_demo (
  cle      text not null,              -- '*' (tout le monde), 'a:<empreinte appareil>', 'i:<empreinte adresse>'
  jour     date not null,
  n        int not null default 0,
  cout_usd numeric not null default 0,
  primary key (cle, jour)
);
alter table public.agent_demo enable row level security;
revoke all on public.agent_demo from anon, authenticated;

-- Vérifie ET compte une réponse de la démo. Refus si l'appareil ('a:…') a
-- déjà p_max réponses aujourd'hui, l'adresse ('i:…') p_max_ip, ou tout le
-- monde p_global.
-- ⚠️ Banc SQL du 06/12 : avec la même limite pour l'adresse, un second
-- téléphone derrière la même adresse était refusé. Or les opérateurs
-- mobiles du Cameroun mettent des milliers d'abonnés derrière une même
-- adresse : la limite par adresse est donc large (abus grossiers), celle
-- par téléphone est celle du patron (10), et 2 000 par jour tient la facture.
drop function if exists public.agent_demo_compter(text[], int, int);
create or replace function public.agent_demo_compter(p_cles text[], p_max int, p_max_ip int, p_global int)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_jour date := (now() at time zone 'Africa/Douala')::date;
  v_cles text[] := array['*'] || coalesce(p_cles, array[]::text[]);
  v_g int; v_a int; v_i int;
begin
  if array_length(v_cles, 1) > 3 then return jsonb_build_object('ok', false, 'motif', 'cles'); end if;
  insert into public.agent_demo (cle, jour) select unnest(v_cles), v_jour on conflict do nothing;
  perform 1 from public.agent_demo where jour = v_jour and cle = any(v_cles) order by cle for update;
  select n into v_g from public.agent_demo where cle = '*' and jour = v_jour;
  if v_g >= p_global then return jsonb_build_object('ok', false, 'motif', 'global'); end if;
  select coalesce(max(n), 0) into v_a from public.agent_demo where jour = v_jour and cle = any(p_cles) and cle like 'a:%';
  if v_a >= p_max then return jsonb_build_object('ok', false, 'motif', 'appareil'); end if;
  select coalesce(max(n), 0) into v_i from public.agent_demo where jour = v_jour and cle = any(p_cles) and cle like 'i:%';
  if v_i >= p_max_ip then return jsonb_build_object('ok', false, 'motif', 'adresse'); end if;
  update public.agent_demo set n = n + 1 where jour = v_jour and cle = any(v_cles);
  return jsonb_build_object('ok', true, 'reste', p_max - v_a - 1);
end;
$$;
revoke execute on function public.agent_demo_compter(text[], int, int, int) from public, anon, authenticated;

-- Ce que la démo a coûté (pour savoir, pas pour bloquer).
create or replace function public.agent_demo_cout(p_cout numeric)
returns void
language sql
security definer
set search_path to 'public'
as $$
  update public.agent_demo set cout_usd = cout_usd + greatest(coalesce(p_cout, 0), 0)
   where cle = '*' and jour = (now() at time zone 'Africa/Douala')::date;
$$;
revoke execute on function public.agent_demo_cout(numeric) from public, anon, authenticated;

create or replace function public.agent_purger()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare n1 int; n2 int; n3 int; n4 int; n5 int;
begin
  delete from public.agent_conversations where maj_le < now() - interval '90 days';
  get diagnostics n1 = row_count;
  delete from public.agent_propositions
   where (statut <> 'en_attente' and traite_le < now() - interval '90 days')
      or (statut = 'en_attente' and cree_le < now() - interval '90 days');
  get diagnostics n2 = row_count;
  delete from public.agent_conversations c where not exists (select 1 from public.boutiques b where b.code = c.code);
  get diagnostics n3 = row_count;
  delete from public.agent_propositions p where not exists (select 1 from public.boutiques b where b.code = p.code);
  get diagnostics n4 = row_count;
  delete from public.agent_numeros a where a.role = 'boutique' and not exists (select 1 from public.boutiques b where b.code = a.code);
  delete from public.agent_boutiques a where not exists (select 1 from public.boutiques b where b.code = a.code);
  delete from public.agent_usage where jour < current_date - 400
      or not exists (select 1 from public.boutiques b where b.code = agent_usage.code);
  get diagnostics n5 = row_count;
  delete from public.agent_demo where jour < current_date - 2;
  return jsonb_build_object('conversations', n1 + n3, 'propositions', n2 + n4, 'usage', n5);
end;
$$;
revoke execute on function public.agent_purger() from public, anon, authenticated;
