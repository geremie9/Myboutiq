-- ═══════════════════════════════════════════════════════════════════
--  MyVendeur et MyBoutiQ sur WhatsApp — la base (04/12/2026).
--
--  Le patron : « oui » à la mise en production, puis « construire sur la
--  base de gratuit, mais susceptible de changer ».
--
--  · agent_reglages     : UNE ligne. Gratuit tant que payant_des est vide ;
--                         le jour où on la remplit, la recharge compte —
--                         sans republier l'app ni redéployer la fonction.
--  · agent_boutiques    : les boutiques où MyVendeur est allumé (le pilote
--                         d'abord, ouvert à la main) et leur recharge.
--  · agent_usage        : ce qui a été consommé, par boutique et par jour,
--                         payant ou non (pour fixer un prix sur du réel).
--  · agent_conversations: l'historique de chaque conversation (le cerveau
--                         ne fait qu'AJOUTER). Contient des numéros de
--                         clients : table fermée, purge prévue à 90 jours.
--  · agent_propositions : ce que MyVendeur PROPOSE à la caisse (une commande
--                         à livrer, des articles appris d'une photo). C'est
--                         le téléphone qui les applique, avec les vraies
--                         fonctions de l'app : le serveur n'écrit jamais
--                         dans les données de la boutique.
--
--  ⚠️ Tables fermées : RLS sans aucune politique, aucun droit pour
--  anon/authenticated. Seule la fonction serveur `agent` (rôle service) y
--  touche. ⚠️ Toutes les fonctions SQL : revoke execute (Supabase le donne
--  à tout le monde par défaut).
-- ═══════════════════════════════════════════════════════════════════

create table if not exists public.agent_reglages (
  id             int primary key default 1 check (id = 1),
  payant_des     date,                          -- null = gratuit
  offertes_mois  int  not null default 1000,    -- réponses offertes par mois quand c'est payant
  plafond_jour   int  not null default 300,     -- anti-abus, même gratuit
  images_jour    int  not null default 60,
  message        text not null default 'MyVendeur est gratuit pendant le lancement. On te prévient un mois avant tout changement.',
  maj_le         timestamptz not null default now()
);
insert into public.agent_reglages (id) values (1) on conflict (id) do nothing;

create table if not exists public.agent_boutiques (
  code      text primary key,                   -- le code de la boutique
  actif     boolean not null default true,
  recharge  int     not null default 0,         -- réponses achetées (quand ce sera payant)
  note      text,
  cree_le   timestamptz not null default now()
);

create table if not exists public.agent_usage (
  code      text not null,
  jour      date not null,                      -- heure de Douala
  reponses  int  not null default 0,
  images    int  not null default 0,
  appels    int  not null default 0,            -- appels au modèle (une réponse peut en faire plusieurs)
  cout_usd  numeric not null default 0,         -- estimé d'après les jetons
  maj_le    timestamptz not null default now(),
  primary key (code, jour)
);

create table if not exists public.agent_conversations (
  code      text not null,
  tel       text not null,                      -- le numéro WhatsApp (ou 'essai:…' depuis l'app)
  canal     text not null check (canal in ('client', 'patron', 'essai')),
  data      jsonb not null default '{}'::jsonb,
  maj_le    timestamptz not null default now(),
  primary key (code, tel, canal)
);
create index if not exists agent_conversations_maj on public.agent_conversations (maj_le);

create table if not exists public.agent_propositions (
  id        uuid primary key default gen_random_uuid(),
  code      text not null,
  type      text not null check (type in ('commande', 'articles')),
  data      jsonb not null,
  statut    text not null default 'en_attente' check (statut in ('en_attente', 'appliquee', 'refusee')),
  cree_le   timestamptz not null default now(),
  traite_le timestamptz
);
create index if not exists agent_propositions_code on public.agent_propositions (code, statut);

alter table public.agent_reglages      enable row level security;
alter table public.agent_boutiques     enable row level security;
alter table public.agent_usage         enable row level security;
alter table public.agent_conversations enable row level security;
alter table public.agent_propositions  enable row level security;
revoke all on public.agent_reglages      from anon, authenticated;
revoke all on public.agent_boutiques     from anon, authenticated;
revoke all on public.agent_usage         from anon, authenticated;
revoke all on public.agent_conversations from anon, authenticated;
revoke all on public.agent_propositions  from anon, authenticated;

-- Le téléphone (ou l'appel) a-t-il le droit d'utiliser MyVendeur pour cette
-- boutique ? Même porte que la voix : le patron connecté (son compte possède
-- la boutique), ou un PIN de la boutique, avec le MÊME frein aux essais.
-- Rend aussi ce qu'il faut à recharge.js : réglages, boutique, usage.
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
  return jsonb_build_object('ok', true, 'role', v_role,
    'reglages', to_jsonb(v_reg),
    'boutique', case when v_ab.code is null then null else jsonb_build_object('actif', v_ab.actif, 'recharge', v_ab.recharge) end,
    'usage', jsonb_build_object('jour', jsonb_build_object('reponses', coalesce(v_j.reponses, 0), 'images', coalesce(v_j.images, 0)),
                                'mois', jsonb_build_object('reponses', v_mois)));
end;
$$;

-- Ajoute une réponse au compteur du jour. Quand c'est payant et que les
-- réponses offertes du mois sont épuisées, la recharge descend d'autant.
create or replace function public.agent_compter(p_code text, p_reponses int, p_images int, p_appels int, p_cout numeric)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_reg  public.agent_reglages%rowtype;
  v_jour date := (now() at time zone 'Africa/Douala')::date;
  v_mois int := 0;
  v_n    int := greatest(coalesce(p_reponses, 0), 0);
begin
  insert into public.agent_usage (code, jour, reponses, images, appels, cout_usd, maj_le)
  values (p_code, v_jour, v_n, greatest(coalesce(p_images, 0), 0), greatest(coalesce(p_appels, 0), 0), greatest(coalesce(p_cout, 0), 0), now())
  on conflict (code, jour) do update
    set reponses = public.agent_usage.reponses + excluded.reponses,
        images   = public.agent_usage.images + excluded.images,
        appels   = public.agent_usage.appels + excluded.appels,
        cout_usd = public.agent_usage.cout_usd + excluded.cout_usd,
        maj_le   = now();
  select * into v_reg from public.agent_reglages where id = 1;
  if v_reg.payant_des is not null and v_jour >= v_reg.payant_des then
    select coalesce(sum(reponses), 0) into v_mois from public.agent_usage
     where code = p_code and date_trunc('month', jour) = date_trunc('month', v_jour);
    if v_mois > v_reg.offertes_mois then
      update public.agent_boutiques
         set recharge = greatest(recharge - least(v_n, v_mois - v_reg.offertes_mois), 0)
       where code = p_code;
    end if;
  end if;
end;
$$;

revoke execute on function public.agent_autoriser(text, text, uuid)                from public, anon, authenticated;
revoke execute on function public.agent_compter(text, int, int, int, numeric)        from public, anon, authenticated;

-- Pour allumer MyVendeur chez une boutique du pilote (à la main, par le patron) :
--   insert into public.agent_boutiques (code, note) values ('CODE1234', 'pilote février');
-- Pour passer au payant un jour (une ligne, sans redéployer) :
--   update public.agent_reglages set payant_des = '2027-03-01', maj_le = now() where id = 1;
-- La clé Anthropic : Secret AGENT_CLE_ANTHROPIC, sinon la ligne « anthropic »
-- de voix_cles (déjà lue par la fonction voix). Jamais dans ce fichier.
