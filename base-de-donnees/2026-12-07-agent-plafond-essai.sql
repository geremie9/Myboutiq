-- ═══════════════════════════════════════════════════════════════════
--  MyVendeur — un plafond pour TOUS les essais de boutiques (07/12/2026).
--  L'auto-évaluation de l'agent : « l'essai pour toutes les boutiques n'a
--  pas de plafond global : 1 000 boutiques × 30 réponses = 30 000 par jour ».
--  Le lien public en avait un (2 000) ; l'essai des boutiques hors pilote,
--  non. agent_plafond(cle, max) compte une réponse sous une clé du jour
--  (dans agent_demo, purgée après 2 jours) et refuse au-delà, d'un seul
--  coup (deux appels en même temps ne passent pas tous les deux).
--  Joué d'abord sur MyBoutiQ-essai, puis en production.
-- ═══════════════════════════════════════════════════════════════════
create or replace function public.agent_plafond(p_cle text, p_max int)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_jour date := (now() at time zone 'Africa/Douala')::date;
  v_n int;
begin
  if p_cle is null or p_cle !~ '^[a-z]{2,16}$' then return false; end if;
  insert into public.agent_demo (cle, jour) values ('plafond:' || p_cle, v_jour) on conflict do nothing;
  update public.agent_demo set n = n + 1
   where cle = 'plafond:' || p_cle and jour = v_jour and n < p_max
  returning n into v_n;
  return v_n is not null;
end;
$$;
revoke execute on function public.agent_plafond(text, int) from public, anon, authenticated;
