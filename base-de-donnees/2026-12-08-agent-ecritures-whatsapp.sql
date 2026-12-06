-- ═══════════════════════════════════════════════════════════════════
--  MyVendeur — LES ÉCRITURES DEPUIS WHATSAPP, LE CODE WHATSAPP, LA RELANCE,
--  L'ESSAI COMPTÉ À PART (le patron, 06/12/2026 : « tout enregistrer depuis
--  mon WhatsApp, mais avec un mot de passe » — « go pour tout »).
--
--  · agent_codes_wa : le code WhatsApp du patron, À PART du PIN de la caisse.
--    Jamais en clair : PBKDF2 (fonction agent, patron.js) avec un sel par
--    boutique. Les essais faux sont comptés ici (3 = bloqué 1 h). Table
--    fermée : RLS sans politique, seule la fonction serveur (service) y touche.
--  · agent_propositions : le type « op » (une opération confirmée par le
--    code, que l'APP applique avec ses vraies fonctions).
--  · agent_usage : essai_reponses / essai_cout — l'essai dans l'app compté à
--    part, pour fixer le prix sur l'usage des vrais clients.
--  · agent_purger : les codes des boutiques disparues partent aussi.
--  · agent-relances (pg_cron, chaque heure à :17) : une commande WhatsApp pas
--    traitée après 2 h fait sonner le patron UNE fois de plus.
--  Joué d'abord sur MyBoutiQ-essai (kjjfmkobvuqwnfmhsbrq) avec un banc SQL.
-- ═══════════════════════════════════════════════════════════════════

create table if not exists public.agent_codes_wa (
  code          text primary key,
  sel           text not null,
  hash          text not null,
  essais        int  not null default 0,
  bloque_jusqua timestamptz,
  maj_le        timestamptz not null default now()
);
alter table public.agent_codes_wa enable row level security;
revoke all on table public.agent_codes_wa from public, anon, authenticated;

alter table public.agent_propositions drop constraint if exists agent_propositions_type_check;
alter table public.agent_propositions add constraint agent_propositions_type_check
  check (type = any (array['commande','articles','main','arrivage','depense','prix','op']));

alter table public.agent_usage add column if not exists essai_reponses int not null default 0;
alter table public.agent_usage add column if not exists essai_cout numeric not null default 0;

drop function if exists public.agent_compter(text, int, int, int, numeric);
create or replace function public.agent_compter(p_code text, p_reponses int, p_images int, p_appels int, p_cout numeric, p_essai boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_reg  public.agent_reglages%rowtype;
  v_jour date := (now() at time zone 'Africa/Douala')::date;
  v_mois int := 0;
  v_n    int := greatest(coalesce(p_reponses, 0), 0);
  v_c    numeric := greatest(coalesce(p_cout, 0), 0);
begin
  insert into public.agent_usage (code, jour, reponses, images, appels, cout_usd, essai_reponses, essai_cout, maj_le)
  values (p_code, v_jour, v_n, greatest(coalesce(p_images, 0), 0), greatest(coalesce(p_appels, 0), 0), v_c,
          case when p_essai then v_n else 0 end, case when p_essai then v_c else 0 end, now())
  on conflict (code, jour) do update
    set reponses       = public.agent_usage.reponses + excluded.reponses,
        images         = public.agent_usage.images + excluded.images,
        appels         = public.agent_usage.appels + excluded.appels,
        cout_usd       = public.agent_usage.cout_usd + excluded.cout_usd,
        essai_reponses = public.agent_usage.essai_reponses + excluded.essai_reponses,
        essai_cout     = public.agent_usage.essai_cout + excluded.essai_cout,
        maj_le         = now();
  -- La recharge payante ne se consomme que sur les vraies réponses (pas l'essai).
  if p_essai then return; end if;
  select * into v_reg from public.agent_reglages where id = 1;
  if v_reg.payant_des is not null and v_jour >= v_reg.payant_des then
    select coalesce(sum(reponses - essai_reponses), 0) into v_mois from public.agent_usage
     where code = p_code and date_trunc('month', jour) = date_trunc('month', v_jour);
    if v_mois > v_reg.offertes_mois then
      update public.agent_boutiques
         set recharge = greatest(recharge - least(v_n, v_mois - v_reg.offertes_mois), 0)
       where code = p_code;
    end if;
  end if;
end;
$$;
revoke execute on function public.agent_compter(text, int, int, int, numeric, boolean) from public, anon, authenticated;

create or replace function public.agent_purger()
returns jsonb language plpgsql security definer set search_path = public as $$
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
  delete from public.agent_codes_wa a where not exists (select 1 from public.boutiques b where b.code = a.code);
  delete from public.agent_usage where jour < current_date - 400
      or not exists (select 1 from public.boutiques b where b.code = agent_usage.code);
  get diagnostics n5 = row_count;
  delete from public.agent_demo where jour < current_date - 2;
  return jsonb_build_object('conversations', n1 + n3, 'propositions', n2 + n4, 'usage', n5);
end;
$$;
revoke execute on function public.agent_purger() from public, anon, authenticated;

-- La relance unique, chaque heure à :17 (le secret de tournée vit dans notif_cles).
select cron.unschedule('agent-relances') where exists (select 1 from cron.job where jobname = 'agent-relances');
select cron.schedule('agent-relances', '17 * * * *', $c$
  select net.http_post(
    url := 'https://bbncilovxzkcvlxvoqtg.supabase.co/functions/v1/agent',
    headers := jsonb_build_object('Content-Type', 'application/json',
                 'x-tournee', (select secret_tournee from public.notif_cles where id = 1)),
    body := jsonb_build_object('action', 'relances'))
$c$);
