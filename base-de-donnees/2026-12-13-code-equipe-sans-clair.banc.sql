-- Banc SQL de 2026-12-13-code-equipe-sans-clair.sql — base d'essai SEULEMENT.
-- Boutique d'essai inventée « Banc PIN » (99999 00013), compte owner-deux@essai.app.
-- Codes inventés : patron 123456, équipe 482913 puis 135790.
-- Tout se joue dans une transaction annulée : la base d'essai n'en garde rien.
-- Chaque ligne du résultat doit dire ok = true.
begin;
create temp table banc(n int, essai text, ok boolean) on commit drop;
grant all on banc to anon, authenticated;

-- Le vendeur, sans compte, comme join.html : code + code équipe.
set local role anon;
insert into banc select 1, 'vendeur : bon code équipe → ouvre en vendeur',
  (public.boutique_lire('99999 00013','482913')->'cfg'->>'_pinRole') = 'vendeur';
insert into banc select 2, 'patron : bon PIN → ouvre en patron',
  (public.boutique_lire('99999 00013','123456')->'cfg'->>'_pinRole') = 'patron';
insert into banc select 3, 'mauvais code → refusé',
  public.boutique_lire('99999 00013','000000') is null;
insert into banc select 4, 'le blob rendu ne contient aucun code',
  not ((public.boutique_lire('99999 00013','482913')->'cfg') ?| array['pin','pinVendeur']);
reset role;

-- Le patron connecté, comme loadOwnerBoutiqueFromSupa.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","is_anonymous":false}', true);
insert into banc select 5, 'select code,data,pin_vendeur_clair marche toujours, clair vide',
  (select count(*) = 1 and bool_and(pin_vendeur_clair is null)
     from public.boutiques where code = '99999 00013');
reset role;

-- Les colonnes interdites : un refus attendu, pas une erreur du banc.
do $$
declare v text;
begin
  perform set_config('request.jwt.claims',
    '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","is_anonymous":false}', true);
  set local role authenticated;
  begin execute 'select pin_hash from public.boutiques limit 1';
        insert into banc values (6, 'pin_hash illisible', false);
  exception when insufficient_privilege then insert into banc values (6, 'pin_hash illisible', true); end;
  begin execute 'select pin_vendeur_hash from public.boutiques limit 1';
        insert into banc values (7, 'pin_vendeur_hash illisible', false);
  exception when insufficient_privilege then insert into banc values (7, 'pin_vendeur_hash illisible', true); end;
  begin execute 'select pin from public.boutiques limit 1';
        insert into banc values (8, 'pin illisible', false);
  exception when insufficient_privilege then insert into banc values (8, 'pin illisible', true); end;

  -- Le patron pose un NOUVEAU code équipe (syncToSupa : update payload).
  update public.boutiques
     set data = jsonb_set(data, '{cfg,pinVendeur}', '"135790"')
   where code = '99999 00013';
  -- Et tente d'écrire la colonne en clair lui-même : le déclencheur la vide.
  update public.boutiques set pin_vendeur_clair = '135790' where code = '99999 00013';
  -- L'écriture avec verrou de révision et retour d'id (24.x) passe toujours.
  execute $q$update public.boutiques set objectif = 1 where code = '99999 00013' returning id$q$ into v;
  insert into banc values (9, 'update … returning id marche', v is not null);
  reset role;
end $$;

insert into banc select 10, 'nouveau code équipe : empreinte posée, rien en clair',
  (select pin_vendeur_clair is null and pin_vendeur_hash like '$2%'
          and not ((data->'cfg') ? 'pinVendeur')
     from public.boutiques where code = '99999 00013');
set local role anon;
insert into banc select 11, 'le nouveau code équipe ouvre',
  (public.boutique_lire('99999 00013','135790')->'cfg'->>'_pinRole') = 'vendeur';
insert into banc select 12, 'l''ancien code équipe est refusé',
  public.boutique_lire('99999 00013','482913') is null;
insert into banc select 13, 'le vendeur écrit (boutique_ecrire2)',
  (public.boutique_ecrire2('99999 00013','135790',
     public.boutique_lire('99999 00013','135790') - 'x', null)->>'ok')::boolean;
reset role;

-- Le patron change son PIN (_propagerPinAuxBoutiques : update {pin, data}).
set local role authenticated;
update public.boutiques set pin = '246810' where code = '99999 00013';
reset role;
insert into banc select 14, 'nouveau PIN patron : empreinte, plus de clair',
  (select pin is null and pin_hash like '$2%' and extensions.crypt('246810', pin_hash) = pin_hash
     from public.boutiques where code = '99999 00013');

-- Le patron retire l'accès vendeur (chaîne vide).
set local role authenticated;
update public.boutiques set data = jsonb_set(data, '{cfg,pinVendeur}', '""') where code = '99999 00013';
reset role;
insert into banc select 15, 'chaîne vide : accès vendeur retiré',
  (select pin_vendeur_hash is null from public.boutiques where code = '99999 00013');

-- Une boutique neuve, créée par le patron avec son code équipe.
set local role authenticated;
insert into public.boutiques (nom, code, owner_id, pin, data)
values ('Banc neuve', '99999 00014', '33333333-3333-3333-3333-333333333333', '112233',
        '{"cfg":{"pin":"112233","pinVendeur":"445566"}}');
reset role;
insert into banc select 16, 'boutique neuve : deux empreintes, aucun clair',
  (select pin is null and pin_vendeur_clair is null and pin_hash like '$2%' and pin_vendeur_hash like '$2%'
          and not ((data->'cfg') ?| array['pin','pinVendeur'])
     from public.boutiques where code = '99999 00014');

-- Partout : plus aucun PIN lisible.
insert into banc select 17, 'aucun clair nulle part (boutiques, copies supprimées)',
  (select count(*) from public.boutiques
    where pin is not null or pin_vendeur_clair is not null
       or (data->'cfg') ?| array['pin','pinVendeur']) = 0
  and (select count(*) from public._sauvegarde_boutiques_supprimees
    where boutique ?| array['pin','pin_vendeur_clair']
       or (boutique->'data'->'cfg') ?| array['pin','pinVendeur']) = 0;

select n, essai, ok from banc order by n;
rollback;
