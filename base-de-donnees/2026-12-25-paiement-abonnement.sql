-- 25/12/2026 — PAYER SON ABONNEMENT PAR MOBILE MONEY (CamerPay), en essai.
-- Le patron : « Essayons CamerPay ». Le téléphone ne décide de RIEN : le prix,
-- la vérification et l'activation se font ici et dans la fonction `payer`.
-- La table et les fonctions ne sont ouvertes qu'au serveur (service_role).
create table if not exists public.abo_paiements (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null,
  code        text not null,
  formule     text not null check (formule in ('pro','fondateur','grossiste','essai')),
  montant     int  not null check (montant between 100 and 1000000),
  boutiques   int  not null default 1,
  statut      text not null default 'attente' check (statut in ('attente','paye','echec','rembourse')),
  bac_a_sable boolean,                    -- dit par CamerPay, jamais par nous
  ref_op      text unique,                -- l'identifiant de la transaction chez CamerPay
  lien        text,
  moyen       text,
  jusqu       date,                       -- la date que ce paiement a donnée
  cree_le     timestamptz not null default now(),
  paye_le     timestamptz
);
create index if not exists abo_paiements_user on public.abo_paiements (user_id, cree_le desc);
alter table public.abo_paiements enable row level security;
revoke all on public.abo_paiements from public, anon, authenticated;
grant select, insert, update on public.abo_paiements to service_role;

-- Le dernier jour offert (mêmes dates que index.html : ABO_FONDATEURS_AVANT,
-- ABO_FONDATEURS_JUSQU, ABO_PAYANT_DES, ABO_ESSAI_JOURS — le banc t455 compare).
create or replace function public._abo_fondateur(p_cree timestamptz, p_plan text)
returns boolean language sql stable set search_path to 'public', 'pg_temp' as $$
  select lower(coalesce(p_plan,'')) = 'fondateur' or p_cree is null
      or (p_cree at time zone 'Africa/Douala')::date <= date '2026-12-31'
$$;
create or replace function public._abo_dernier_jour_offert(p_cree timestamptz, p_plan text)
returns date language sql stable set search_path to 'public', 'pg_temp' as $$
  select case when public._abo_fondateur(p_cree, p_plan) then date '2027-06-01'
         else greatest(date '2027-03-01', (p_cree at time zone 'Africa/Douala')::date + 30) end - 1
$$;

-- Le prix, calculé ici : seul le PROPRIÉTAIRE de la boutique a un devis.
create or replace function public.abo_devis(p_user uuid, p_code text, p_formule text)
returns table(formule text, montant int, boutiques int)
language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
declare b record; n int; f text := lower(coalesce(p_formule,''));
begin
  select x.created_at, x.plan into b from boutiques x
   where x.code = p_code and x.owner_id = p_user and coalesce(x.actif, true) limit 1;
  if not found then return; end if;
  select count(*) into n from boutiques x where x.owner_id = p_user and coalesce(x.actif, true);
  if f = 'grossiste' then return query select 'grossiste', 5000 + greatest(n - 3, 0) * 1000, n;
  elsif f in ('pro','fondateur') then
    if public._abo_fondateur(b.created_at, b.plan) then return query select 'fondateur', 2000, 1;
    else return query select 'pro', 3000, 1; end if;
  elsif f = 'essai' and exists (select 1 from app_admins a where a.user_id = p_user) then
    return query select 'essai', 500, 1;       -- le paiement d'essai de l'exploitant : n'active rien
  end if;
end $$;

-- Ouvre un paiement, ou rend celui d'il y a moins de 30 minutes : deux
-- touches ne font pas deux paiements. Dix par compte et par jour au plus.
create or replace function public.abo_ouvrir(p_user uuid, p_code text, p_formule text)
returns table(id uuid, formule text, montant int, lien text, motif text)
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare d record; e record; n int; v uuid;
begin
  perform pg_advisory_xact_lock(hashtext('abo:' || p_user::text));
  select * into d from public.abo_devis(p_user, p_code, p_formule);
  if not found then return query select null::uuid, null::text, null::int, null::text, 'refuse'; return; end if;
  select a.id, a.lien into e from abo_paiements a
   where a.user_id = p_user and a.code = p_code and a.formule = d.formule and a.montant = d.montant
     and a.statut = 'attente' and a.lien is not null and a.cree_le > now() - interval '30 minutes'
   order by a.cree_le desc limit 1;
  if found then return query select e.id, d.formule, d.montant, e.lien, null::text; return; end if;
  select count(*) into n from abo_paiements a where a.user_id = p_user and a.cree_le > now() - interval '1 day';
  if n >= 10 then return query select null::uuid, null::text, null::int, null::text, 'trop'; return; end if;
  insert into abo_paiements(user_id, code, formule, montant, boutiques)
  values (p_user, p_code, d.formule, d.montant, d.boutiques) returning abo_paiements.id into v;
  return query select v, d.formule, d.montant, null::text, null::text;
end $$;

-- L'opérateur a répondu. ⚠️ UNE SEULE FOIS : la ligne est verrouillée, un
-- paiement déjà compté ne redonne pas un mois (CamerPay peut annoncer deux
-- fois, et confirmer APRÈS avoir dit « échec »). ⚠️ Le bac à sable et le
-- paiement d'essai ne touchent JAMAIS une boutique. Le mois commence après
-- les jours déjà payés ou offerts : payer en avance ne fait rien perdre.
create or replace function public.abo_confirmer(p_id uuid, p_statut text, p_montant numeric, p_sable boolean, p_moyen text)
returns table(statut text, formule text, montant int, jusqu date, bac_a_sable boolean, nouveau boolean)
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare p abo_paiements%rowtype; j date; neuf boolean := false; auj date := (now() at time zone 'Africa/Douala')::date;
begin
  select * into p from abo_paiements a where a.id = p_id for update;
  if not found then return; end if;
  if p_statut = 'completed' and p.statut in ('attente','echec') then
    if coalesce(p_montant, 0) < p.montant or p_sable is null then
      return query select 'attente'::text, p.formule, p.montant, null::date, p.bac_a_sable, false; return;
    end if;
    if not p_sable and p.formule <> 'essai' then
      update boutiques b
         set plan = p.formule,
             abonne_jusqu = (greatest(auj, b.abonne_jusqu, public._abo_dernier_jour_offert(b.created_at, b.plan)) + interval '1 month')::date
       where b.owner_id = p.user_id and coalesce(b.actif, true)
         and (b.code = p.code or p.formule = 'grossiste');
      select b.abonne_jusqu into j from boutiques b where b.code = p.code and b.owner_id = p.user_id limit 1;
    end if;
    update abo_paiements a set statut = 'paye', paye_le = now(), bac_a_sable = p_sable, moyen = left(p_moyen, 30), jusqu = j where a.id = p.id;
    neuf := true;
  elsif p_statut in ('failed','cancelled') and p.statut = 'attente' then
    update abo_paiements a set statut = 'echec', bac_a_sable = p_sable, moyen = left(p_moyen, 30) where a.id = p.id;
  elsif p_statut = 'refunded' and p.statut <> 'rembourse' then
    update abo_paiements a set statut = 'rembourse' where a.id = p.id;   -- l'exploitant retire la formule lui-même
  end if;
  return query select a.statut, a.formule, a.montant, a.jusqu, a.bac_a_sable, neuf from abo_paiements a where a.id = p.id;
end $$;

revoke execute on function public._abo_fondateur(timestamptz, text) from public, anon, authenticated;
revoke execute on function public._abo_dernier_jour_offert(timestamptz, text) from public, anon, authenticated;
revoke execute on function public.abo_devis(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.abo_ouvrir(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.abo_confirmer(uuid, text, numeric, boolean, text) from public, anon, authenticated;
grant execute on function public.abo_devis(uuid, text, text) to service_role;
grant execute on function public.abo_ouvrir(uuid, text, text) to service_role;
grant execute on function public.abo_confirmer(uuid, text, numeric, boolean, text) to service_role;
