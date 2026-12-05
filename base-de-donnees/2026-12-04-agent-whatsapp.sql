-- ═══════════════════════════════════════════════════════════════════
--  MyVendeur — la porte WhatsApp (04/12/2026, « go pour tout »).
--  Joué d'abord sur la base d'essai (MyBoutiQ-essai), puis en production.
--
--  · agent_numeros : quel numéro WhatsApp Business (phone_number_id de
--    Meta) appartient à quelle boutique — ou au numéro de MyBoutiQ lui-même
--    (role 'myboutiq', où les PATRONS parlent à leur caisse). Le numéro de
--    la boutique vient TOUJOURS de cette table, jamais du message.
--    `jeton` : le jeton d'accès de ce compte WhatsApp (obtenu au
--    branchement Embedded Signup) ; vide = le jeton système de MyBoutiQ
--    (Secret WA_JETON). Table fermée.
--  · agent_boutique_du_patron(tel) : la boutique dont cfg.tel est ce
--    numéro (9 derniers chiffres), pour le numéro de MyBoutiQ.
--  · agent_propositions : nouveaux types — 'main' (un client veut le
--    patron), 'arrivage', 'depense', 'prix' (le patron écrit par WhatsApp,
--    étape 2 ; le téléphone applique avec les vraies fonctions).
--  ⚠️ Fermé comme le reste : RLS sans politique, revoke, revoke execute.
-- ═══════════════════════════════════════════════════════════════════

create table if not exists public.agent_numeros (
  phone_number_id text primary key,
  role            text not null check (role in ('boutique', 'myboutiq')),
  code            text,                          -- la boutique (null pour 'myboutiq')
  waba_id         text,
  affichage       text,                          -- le numéro lisible, pour l'admin
  jeton           text,                          -- vide = Secret WA_JETON
  actif           boolean not null default true,
  cree_le         timestamptz not null default now(),
  check (role = 'myboutiq' or code is not null)
);
alter table public.agent_numeros enable row level security;
revoke all on public.agent_numeros from anon, authenticated;

alter table public.agent_propositions drop constraint if exists agent_propositions_type_check;
alter table public.agent_propositions add constraint agent_propositions_type_check
  check (type in ('commande', 'articles', 'main', 'arrivage', 'depense', 'prix'));

-- La boutique d'un patron, d'après son numéro WhatsApp. La plus récemment
-- modifiée s'il en a plusieurs (le choix explicite viendra plus tard).
create or replace function public.agent_boutique_du_patron(p_tel text)
returns table (code text, data jsonb)
language sql
stable
security definer
set search_path to 'public'
as $$
  select b.code, b.data
    from public.boutiques b
   where b.actif = true
     and length(regexp_replace(coalesce(p_tel, ''), '\D', '', 'g')) >= 8
     and right(regexp_replace(coalesce(b.data #>> '{cfg,tel}', ''), '\D', '', 'g'), 9)
       = right(regexp_replace(coalesce(p_tel, ''), '\D', '', 'g'), 9)
   order by b.updated_at desc nulls last
   limit 1;
$$;
revoke execute on function public.agent_boutique_du_patron(text) from public, anon, authenticated;

-- Pour brancher le numéro de MyBoutiQ (à la main, quand Meta l'a donné) :
--   insert into public.agent_numeros (phone_number_id, role, affichage) values ('…', 'myboutiq', '+237 …');
-- Pour brancher le numéro d'une boutique du pilote :
--   insert into public.agent_numeros (phone_number_id, role, code, waba_id, affichage) values ('…', 'boutique', 'CODE1234', '…', '+237 …');
