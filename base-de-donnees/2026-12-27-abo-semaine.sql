-- 27/12/2026 — PAYER LE PRO À LA SEMAINE.
-- Le patron, 27/12 : « Au semaine aussi en ligne ». Le mois reste EXACTEMENT
-- comme avant (abo_devis / abo_ouvrir à 3 arguments ne changent pas) ; la
-- semaine passe par deux fonctions à part, appelées par `payer` seulement
-- quand le téléphone demande duree = 'semaine'.
-- ⚠️ Le prix de la semaine (ABO_PRIX_SEMAINE dans index.html) est écrit ICI
-- aussi : le téléphone ne décide jamais du prix.
-- Les fondateurs gardent leur prix au mois (2 000 F à vie) : pas de semaine.
alter table public.abo_paiements add column if not exists duree text not null default 'mois';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'abo_paiements_duree_check') then
    alter table public.abo_paiements add constraint abo_paiements_duree_check check (duree in ('mois','semaine'));
  end if;
end $$;

create or replace function public.abo_devis_duree(p_user uuid, p_code text, p_formule text, p_duree text)
returns table(formule text, montant int, boutiques int, duree text)
language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
declare b record; f text := lower(coalesce(p_formule,''));
begin
  if coalesce(p_duree,'mois') <> 'semaine' then
    return query select d.formule, d.montant, d.boutiques, 'mois'::text from public.abo_devis(p_user, p_code, p_formule) d;
    return;
  end if;
  select x.created_at, x.plan into b from boutiques x
   where x.code = p_code and x.owner_id = p_user and coalesce(x.actif, true) limit 1;
  if not found then return; end if;
  if f = 'pro' and not public._abo_fondateur(b.created_at, b.plan) then
    return query select 'pro'::text, 900, 1, 'semaine'::text;
  end if;
end $$;

create or replace function public.abo_ouvrir_duree(p_user uuid, p_code text, p_formule text, p_duree text)
returns table(id uuid, formule text, montant int, lien text, motif text)
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare d record; e record; n int; v uuid;
begin
  perform pg_advisory_xact_lock(hashtext('abo:' || p_user::text));
  select * into d from public.abo_devis_duree(p_user, p_code, p_formule, p_duree);
  if not found then return query select null::uuid, null::text, null::int, null::text, 'refuse'; return; end if;
  select a.id, a.lien into e from abo_paiements a
   where a.user_id = p_user and a.code = p_code and a.formule = d.formule and a.montant = d.montant and a.duree = d.duree
     and a.statut = 'attente' and a.lien is not null and a.cree_le > now() - interval '30 minutes'
   order by a.cree_le desc limit 1;
  if found then return query select e.id, d.formule, d.montant, e.lien, null::text; return; end if;
  select count(*) into n from abo_paiements a where a.user_id = p_user and a.cree_le > now() - interval '1 day';
  if n >= 10 then return query select null::uuid, null::text, null::int, null::text, 'trop'; return; end if;
  insert into abo_paiements(user_id, code, formule, montant, boutiques, duree)
  values (p_user, p_code, d.formule, d.montant, d.boutiques, d.duree) returning abo_paiements.id into v;
  return query select v, d.formule, d.montant, null::text, null::text;
end $$;

-- La confirmation : une semaine donne 7 jours, un mois un mois. Le reste est
-- identique à la version du 25/12.
create or replace function public.abo_confirmer(p_id uuid, p_statut text, p_montant numeric, p_sable boolean, p_moyen text)
returns table(statut text, formule text, montant int, jusqu date, bac_a_sable boolean, nouveau boolean)
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare p abo_paiements%rowtype; j date; neuf boolean := false; auj date := (now() at time zone 'Africa/Douala')::date;
        pas interval;
begin
  select * into p from abo_paiements a where a.id = p_id for update;
  if not found then return; end if;
  pas := case when p.duree = 'semaine' then interval '7 days' else interval '1 month' end;
  if p_statut = 'completed' and p.statut in ('attente','echec') then
    if coalesce(p_montant, 0) < p.montant or p_sable is null then
      return query select 'attente'::text, p.formule, p.montant, null::date, p.bac_a_sable, false; return;
    end if;
    if not p_sable and p.formule <> 'essai' then
      update boutiques b
         set plan = p.formule,
             abonne_jusqu = (greatest(auj, b.abonne_jusqu, public._abo_dernier_jour_offert(b.created_at, b.plan)) + pas)::date
       where b.owner_id = p.user_id and coalesce(b.actif, true)
         and (b.code = p.code or p.formule = 'grossiste');
      select b.abonne_jusqu into j from boutiques b where b.code = p.code and b.owner_id = p.user_id limit 1;
    end if;
    update abo_paiements a set statut = 'paye', paye_le = now(), bac_a_sable = p_sable, moyen = left(p_moyen, 30), jusqu = j where a.id = p.id;
    neuf := true;
  elsif p_statut in ('failed','cancelled') and p.statut = 'attente' then
    update abo_paiements a set statut = 'echec', bac_a_sable = p_sable, moyen = left(p_moyen, 30) where a.id = p.id;
  elsif p_statut = 'refunded' and p.statut <> 'rembourse' then
    update abo_paiements a set statut = 'rembourse' where a.id = p.id;
  end if;
  return query select a.statut, a.formule, a.montant, a.jusqu, a.bac_a_sable, neuf from abo_paiements a where a.id = p.id;
end $$;

revoke execute on function public.abo_devis_duree(uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.abo_ouvrir_duree(uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.abo_confirmer(uuid, text, numeric, boolean, text) from public, anon, authenticated;
grant execute on function public.abo_devis_duree(uuid, text, text, text) to service_role;
grant execute on function public.abo_ouvrir_duree(uuid, text, text, text) to service_role;
grant execute on function public.abo_confirmer(uuid, text, numeric, boolean, text) to service_role;
