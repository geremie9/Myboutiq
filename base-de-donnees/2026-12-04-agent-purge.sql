-- ═══════════════════════════════════════════════════════════════════
--  MyVendeur — ce qu'on garde des conversations WhatsApp, et combien de
--  temps (04/12/2026, dossier pour Meta et page de confidentialité).
--  Joué d'abord sur MyBoutiQ-essai, puis en production.
--
--  Chaque nuit (01:43 UTC, après la sauvegarde de 01:13) :
--   · les conversations sans message depuis 90 jours sont effacées ;
--   · les propositions traitées (faites ou refusées) depuis 90 jours aussi,
--     et celles restées en attente depuis 90 jours ;
--   · tout ce qui appartient à une boutique qui n'existe plus (supprimée par
--     son patron) : conversations, propositions, usage, numéro branché.
--  Les compteurs d'usage restent 400 jours (ils servent à fixer les prix,
--  et ne contiennent ni message ni numéro de client).
-- ═══════════════════════════════════════════════════════════════════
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
  return jsonb_build_object('conversations', n1 + n3, 'propositions', n2 + n4, 'usage', n5);
end;
$$;
revoke execute on function public.agent_purger() from public, anon, authenticated;

select cron.unschedule('agent-purge') where exists (select 1 from cron.job where jobname = 'agent-purge');
select cron.schedule('agent-purge', '43 1 * * *', 'select public.agent_purger()');
