-- ═══════════════════════════════════════════════════════════════════
--  25.04 — L'INSCRIPTION PAR WHATSAPP (07/12/2026).
--  Le patron : « faciliter les inscriptions à travers l'agent WhatsApp…
--  en quelques clics, directement à partir de WhatsApp ».
--
--  Un numéro sans boutique écrit au numéro de MyBoutiQ : le nom, la photo
--  du cahier de prix, « ✅ C'est bon » → un LIEN (inscription.js). La
--  caisse lit ce lien (inscription_lire), pose le nom, le numéro vérifié
--  par Meta et les articles, et la boutique naît sur le téléphone par les
--  vraies fonctions de création. Le serveur n'écrit toujours rien dans
--  les données d'une boutique.
--
--  ⚠️ Le jeton (128 bits, tiré au hasard par le serveur) EST la clé :
--  32 caractères hexadécimaux, 48 h, une seule fois. Il ne donne que ce
--  que le commerçant a lui-même envoyé (son nom, ses prix, son numéro).
--  ⚠️ D'abord sur MyBoutiQ-essai (kjjfmkobvuqwnfmhsbrq) avec le banc SQL
--  en bas, puis en production avec l'accord du patron.
-- ═══════════════════════════════════════════════════════════════════

create table if not exists public.agent_inscriptions (
  jeton      text primary key check (jeton ~ '^[0-9a-f]{32}$'),
  tel        text not null check (tel ~ '^[0-9]{8,15}$'),
  nom        text not null default '' check (length(nom) <= 40),
  articles   jsonb not null default '[]'::jsonb check (jsonb_typeof(articles) = 'array'),
  cree_le    timestamptz not null default now(),
  utilise_le timestamptz
);
create index if not exists agent_inscriptions_tel on public.agent_inscriptions (tel, cree_le);
alter table public.agent_inscriptions enable row level security;
-- Aucune politique : personne ne lit la table, sauf le serveur (service_role)
-- et les deux fonctions ci-dessous.
revoke all on table public.agent_inscriptions from anon, authenticated;

-- La caisse lit le lien : nom, numéro, articles. Rien d'autre, et seulement
-- un lien neuf (48 h) et pas encore servi.
create or replace function public.inscription_lire(p_jeton text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('tel', i.tel, 'nom', i.nom, 'articles', i.articles)
    from public.agent_inscriptions i
   where p_jeton ~ '^[0-9a-f]{32}$'
     and i.jeton = p_jeton
     and i.utilise_le is null
     and i.cree_le > now() - interval '48 hours';
$$;

-- La boutique est créée : le lien ne sert plus (un deuxième téléphone qui
-- l'ouvrirait ne recrée pas une deuxième boutique).
create or replace function public.inscription_utiliser(p_jeton text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_jeton is null or p_jeton !~ '^[0-9a-f]{32}$' then return false; end if;
  update public.agent_inscriptions set utilise_le = now()
   where jeton = p_jeton and utilise_le is null;
  return found;
end;
$$;

revoke execute on function public.inscription_lire(text) from public, anon, authenticated;
revoke execute on function public.inscription_utiliser(text) from public, anon, authenticated;
grant execute on function public.inscription_lire(text) to anon, authenticated;
grant execute on function public.inscription_utiliser(text) to anon, authenticated;

-- La purge de nuit : les liens après 7 jours ; les conversations
-- d'inscription (code 'inscription', aucune boutique) après 3 jours — et
-- surtout PAS à 01:43 en plein milieu d'une inscription (la règle « code
-- sans boutique = supprimé » les aurait effacées chaque nuit).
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
  delete from public.agent_conversations c
   where c.code <> 'inscription' and not exists (select 1 from public.boutiques b where b.code = c.code);
  get diagnostics n3 = row_count;
  delete from public.agent_conversations where code = 'inscription' and maj_le < now() - interval '3 days';
  delete from public.agent_propositions p where not exists (select 1 from public.boutiques b where b.code = p.code);
  get diagnostics n4 = row_count;
  delete from public.agent_numeros a where a.role = 'boutique' and not exists (select 1 from public.boutiques b where b.code = a.code);
  delete from public.agent_boutiques a where not exists (select 1 from public.boutiques b where b.code = a.code);
  delete from public.agent_codes_wa a where not exists (select 1 from public.boutiques b where b.code = a.code);
  delete from public.agent_usage where jour < current_date - 400
      or not exists (select 1 from public.boutiques b where b.code = agent_usage.code);
  get diagnostics n5 = row_count;
  delete from public.agent_demo where jour < current_date - 2;
  delete from public.agent_inscriptions where cree_le < now() - interval '7 days';
  return jsonb_build_object('conversations', n1 + n3, 'propositions', n2 + n4, 'usage', n5);
end;
$$;
revoke execute on function public.agent_purger() from public, anon, authenticated;

-- ── Banc SQL (MyBoutiQ-essai) ──
-- insert into agent_inscriptions (jeton, tel, nom, articles) values ('0123456789abcdef0123456789abcdef', '237677123456', 'Ets Marie', '[{"nom":"Riz","prix":600}]');
-- set role anon;
-- select inscription_lire('0123456789abcdef0123456789abcdef');        -- → {tel, nom, articles}
-- select inscription_lire('x'' or 1=1 --');                            -- → null
-- select * from agent_inscriptions;                                     -- → refusé
-- select inscription_utiliser('0123456789abcdef0123456789abcdef');    -- → true
-- select inscription_utiliser('0123456789abcdef0123456789abcdef');    -- → false (une seule fois)
-- select inscription_lire('0123456789abcdef0123456789abcdef');        -- → null (servi)
-- reset role;
