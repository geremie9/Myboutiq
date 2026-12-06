// ═══════════════════════════════════════════════════════════════════
//  agent — la fonction serveur de MyVendeur (04/12/2026).
//
//  Le patron : « oui » à la production, « gratuit mais susceptible de
//  changer ». Cette première version sert l'APP, pas encore WhatsApp
//  (l'accès Meta n'existe pas encore) :
//
//    etat         : MyVendeur est-il allumé pour cette boutique ? gratuit ?
//                   combien reste-t-il aujourd'hui ?
//    essai        : le patron joue au client et parle à SON vendeur, avec
//                   SES prix — le « waouh » en 2 minutes.
//    offres       : une photo du cahier de prix ou une dictée → la liste
//                   d'articles, que l'app montre et range elle-même.
//    propositions : ce que MyVendeur propose à la caisse (commandes à
//                   livrer, articles) ; `traiter` les marque faites.
//
//  ⚠️ verify_jwt est coupé (comme `voix`) : un téléphone de vendeur n'a pas
//  de compte. Chaque appel prouve qu'il appartient à la boutique : le compte
//  du patron (jeton) ou un PIN, avec le frein aux essais (agent_autoriser).
//  ⚠️ La clé Anthropic ne quitte jamais ce serveur. Sans clé, tout répond
//  « fermé » : aucune dépense possible.
//  ⚠️ Le serveur n'écrit JAMAIS dans les données de la boutique : il propose
//  (agent_propositions), le téléphone applique avec les vraies fonctions.
//
//  WHATSAPP (04/12/2026, prêt pour l'accès Meta) : GET = vérification de
//  l'abonnement (Secret WA_JETON_VERIF) ; POST avec X-Hub-Signature-256 =
//  les messages, vérifiés avec le secret de l'app Meta (WA_SECRET_APP),
//  acquittés tout de suite (Meta veut un 200 rapide) puis traités en
//  arrière-plan par whatsapp.js. Sans ces secrets, la porte reste fermée.
// ═══════════════════════════════════════════════════════════════════
import { createClient } from 'jsr:@supabase/supabase-js@2';
// Version fixée, la même que `voix` : une mise à jour du SDK ne doit pas
// changer MyVendeur sans passer par le banc.
import Anthropic from 'npm:@anthropic-ai/sdk@1.8.0';
import { repondre } from './cerveau.js';
import { apprendreOffres } from './offres.js';
import { politique, politiqueEssai, lireReglages, coutUSD } from './recharge.js';
import { signatureValide, verifierAbonnement, lireWebhook, traiterSur } from './whatsapp.js';
import { repondrePatron } from './patron.js';
import { transcrireGroq } from './transcrire.js';
import { DEMO_CODE, boutiqueDemo, nomVendeur, CONSIGNE_DEMO, rappel, messageRefus } from './demo.js';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } });
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const rep = (corps: unknown, statut = 200) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...CORS, 'Content-Type': 'application/json' } });
// ⚠️ Les vrais codes ont un ESPACE (« 64972 08757 ») : même règle que `voix`.
const CODE_OK = /^[A-Za-z0-9 _-]{4,40}$/;
const CORPS_MAX = 7 * 1024 * 1024;   // une photo en base64 + le reste

// La clé : Secret AGENT_CLE_ANTHROPIC, puis celui de la voix, puis la ligne
// « anthropic » de voix_cles (relue toutes les 5 minutes).
let _cleTable = '', _cleLue = 0;
async function cleAnthropic(): Promise<string> {
  const s = Deno.env.get('AGENT_CLE_ANTHROPIC') || Deno.env.get('VOIX_CLE_ANTHROPIC') || '';
  if (s) return s;
  if (Date.now() - _cleLue > 5 * 60e3) {
    _cleLue = Date.now();
    try {
      const { data } = await db.from('voix_cles').select('cle').eq('fournisseur', 'anthropic').maybeSingle();
      _cleTable = data && data.cle ? String(data.cle) : '';
    } catch { _cleTable = ''; }
  }
  return _cleTable;
}
let _claude: Anthropic | null = null, _claudeCle = '';
function clientClaude(k: string) {
  if (!_claude || _claudeCle !== k) { _claude = new Anthropic({ apiKey: k, maxRetries: 1 }); _claudeCle = k; }
  return _claude;
}

async function compteDe(req: Request) {
  const jeton = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jeton || jeton.split('.').length !== 3) return null;
  try { const { data } = await db.auth.getUser(jeton); return data && data.user ? data.user : null; } catch { return null; }
}

type Autorisation = { ok: boolean; motif?: string; role?: string; reglages?: unknown; boutique?: { actif: boolean; recharge: number } | null; usage?: unknown; attente?: number };
async function autoriser(req: Request, code: string, pin: string): Promise<Autorisation> {
  if (!CODE_OK.test(code)) return { ok: false, motif: 'acces' };
  const u = await compteDe(req);
  const { data, error } = await db.rpc('agent_autoriser', { p_code: code, p_pin: pin || '', p_user: u ? u.id : null });
  if (error || !data) return { ok: false, motif: 'serveur' };
  return data as Autorisation;
}

async function compter(code: string, reponses: number, images: number, appels: number, cout: number) {
  // En arrière-plan quand c'est possible : la réponse n'attend pas le compteur.
  const p = Promise.resolve(db.rpc('agent_compter', { p_code: code, p_reponses: reponses, p_images: images, p_appels: appels, p_cout: cout }));
  const ER = (globalThis as unknown as { EdgeRuntime?: { waitUntil?: (p: unknown) => void } }).EdgeRuntime;
  if (ER && typeof ER.waitUntil === 'function') ER.waitUntil(p); else await p;
}

// ── WhatsApp : ce dont whatsapp.js a besoin pour parler au monde ──
const GRAPH = 'https://graph.facebook.com/' + (Deno.env.get('WA_GRAPH_VERSION') || 'v22.0');
const jetonDe = (j: string | null | undefined) => j || Deno.env.get('WA_JETON') || '';
let _cleGroq = '', _cleGroqLue = 0;
async function cleGroq(): Promise<string> {
  const s = Deno.env.get('VOIX_CLE_GROQ') || '';
  if (s) return s;
  if (Date.now() - _cleGroqLue > 5 * 60e3) {
    _cleGroqLue = Date.now();
    try { const { data } = await db.from('voix_cles').select('cle').eq('fournisseur', 'groq').maybeSingle(); _cleGroq = data && data.cle ? String(data.cle) : ''; } catch { _cleGroq = ''; }
  }
  return _cleGroq;
}
function enBase64(octets: Uint8Array): string {
  let s = '';
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(s);
}
async function politiqueServeur(code: string) {
  const jour = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Africa/Douala', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const [{ data: reg }, { data: ab }, { data: us }] = await Promise.all([
    db.from('agent_reglages').select('*').eq('id', 1).maybeSingle(),
    db.from('agent_boutiques').select('actif, recharge').eq('code', code).maybeSingle(),
    db.from('agent_usage').select('jour, reponses, images').eq('code', code).gte('jour', jour.slice(0, 8) + '01'),
  ]);
  const l = (us || []) as { jour: string; reponses: number; images: number }[];
  const j = l.find(x => x.jour === jour) || { reponses: 0, images: 0 };
  return politique(reg, ab, { jour: { reponses: j.reponses, images: j.images }, mois: { reponses: l.reduce((k, x) => k + (x.reponses || 0), 0) } });
}
const servicesWhatsApp = (cleA: string) => ({
  numero: async (id: string) => {
    const { data } = await db.from('agent_numeros').select('role, code, jeton').eq('phone_number_id', id).eq('actif', true).maybeSingle();
    return data ? { role: data.role, code: data.code, jeton: jetonDe(data.jeton) } : null;
  },
  boutique: async (code: string) => {
    const { data } = await db.from('boutiques').select('data').eq('code', code).eq('actif', true).maybeSingle();
    return data && data.data ? data.data : null;
  },
  boutiquesDuPatron: async (tel: string) => {
    const { data } = await db.rpc('agent_boutiques_du_patron', { p_tel: tel });
    return Array.isArray(data) ? data.map((b: { code: string; nom: string; data: unknown }) => ({ code: b.code, nom: b.nom, db: b.data })) : [];
  },
  boutiqueDuPatron: async (tel: string) => {
    const { data } = await db.rpc('agent_boutique_du_patron', { p_tel: tel });
    const b = Array.isArray(data) ? data[0] : null;
    return b ? { code: b.code, db: b.data } : null;
  },
  lireConv: async (code: string, tel: string, canal: string) => {
    const { data } = await db.from('agent_conversations').select('data').eq('code', code).eq('tel', tel).eq('canal', canal).maybeSingle();
    return data && data.data && typeof data.data === 'object' ? data.data : null;
  },
  ecrireConv: async (code: string, tel: string, canal: string, conv: unknown) => {
    await db.from('agent_conversations').upsert({ code, tel, canal, data: conv, maj_le: new Date().toISOString() });
  },
  politique: politiqueServeur,
  compter: (code: string, r: number, i: number, a: number, c: number) => compter(code, r, i, a, c),
  proposer: async (code: string, type: string, data: unknown) => { await db.from('agent_propositions').insert({ code, type, data }); },
  // Le patron est prévenu sur son téléphone (Web Push) par la fonction
  // `notifier`, avec le secret de tournée qu'elle partage avec ce serveur.
  alerter: async (code: string, a: Record<string, unknown>) => {
    const { data: k } = await db.from('notif_cles').select('secret_tournee').eq('id', 1).maybeSingle();
    if (!k || !k.secret_tournee) return;
    await fetch(Deno.env.get('SUPABASE_URL') + '/functions/v1/notifier', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-tournee': k.secret_tournee },
      body: JSON.stringify({ action: 'alerte', code, ...a }),
    });
  },
  telecharger: async (id: string, jeton: string) => {
    if (!jeton || !/^[0-9A-Za-z_-]{1,80}$/.test(id)) return null;
    const m = await fetch(GRAPH + '/' + id, { headers: { Authorization: 'Bearer ' + jeton } });
    if (!m.ok) return null;
    const meta = await m.json();
    // ⚠️ On ne suit que les adresses de Meta (lookaside.fbsbx.com…), jamais une autre.
    if (!meta || !/^https:\/\/[a-z0-9.-]+\.(fbsbx|facebook|whatsapp)\.(com|net)\//.test(String(meta.url || ''))) return null;
    if (Number(meta.file_size) > 16 * 1024 * 1024) return null;
    const f = await fetch(String(meta.url), { headers: { Authorization: 'Bearer ' + jeton } });
    if (!f.ok) return null;
    const o = new Uint8Array(await f.arrayBuffer());
    if (o.length > 16 * 1024 * 1024) return null;
    return { mime: String(meta.mime_type || '').split(';')[0], base64: enBase64(o), octets: o.length };
  },
  transcrire: async (b64: string, mime: string, mots: string[], lieu: { pays?: string; devise?: string } = {}) => transcrireGroq(await cleGroq(), b64, mime, mots, { pays: lieu.pays || '', devise: lieu.devise || '' }),
  envoyer: async (numeroId: string, jeton: string, message: unknown) => {
    if (!jeton) return;
    await fetch(GRAPH + '/' + numeroId + '/messages', { method: 'POST', headers: { Authorization: 'Bearer ' + jeton, 'Content-Type': 'application/json' }, body: JSON.stringify(message) });
  },
  repondre: (a: Record<string, unknown>) => repondre({ client: clientClaude(cleA), ...a }),
  repondrePatron: (a: Record<string, unknown>) => repondrePatron({ client: clientClaude(cleA), ...a }),
  cout: coutUSD,
  maintenant: () => Date.now(),
});
async function porteWhatsApp(req: Request): Promise<Response> {
  const secret = Deno.env.get('WA_SECRET_APP') || '';
  const brut = await req.text();
  if (brut.length > 1024 * 1024) return new Response('trop gros', { status: 413 });
  if (!(await signatureValide(brut, req.headers.get('x-hub-signature-256') || '', secret))) return new Response('signature', { status: 401 });
  let j: unknown = null;
  try { j = JSON.parse(brut); } catch { return new Response('ok', { status: 200 }); }
  const evs = lireWebhook(j);
  const cleA = await cleAnthropic();
  const tache = (async () => {
    // Sans clé Anthropic, on lit mais on ne répond pas (aucune dépense).
    if (!cleA) return;
    const S = servicesWhatsApp(cleA);
    for (const ev of evs) { try { await traiterSur(ev, S); } catch (_e) { /* un message raté ne bloque pas les suivants */ } }
  })();
  const ER = (globalThis as unknown as { EdgeRuntime?: { waitUntil?: (p: unknown) => void } }).EdgeRuntime;
  if (ER && typeof ER.waitUntil === 'function') ER.waitUntil(tache); else await tache;
  return new Response('ok', { status: 200 });
}

// ═══════════════════════════════════════════════════════════════════
//  LE LIEN PUBLIC (06/12/2026, le patron : « à travers juste un lien,
//  n'importe qui arrive à tester » ; « 10 messages par jour et 2000 tous »).
//  Sans compte : la boutique d'exemple de demo.js, Haiku seulement, rien
//  n'arrive à aucune caisse. Compté AVANT l'appel payant (agent_demo_compter)
//  par téléphone, par adresse et pour tout le monde. On ne garde jamais
//  l'adresse ni l'identifiant du téléphone : seulement leur empreinte.
// ═══════════════════════════════════════════════════════════════════
async function empreinte(x: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('myvendeur-demo|' + x));
  return Array.from(new Uint8Array(h)).slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
}
async function demo(req: Request, c: Record<string, unknown>): Promise<Response> {
  const langue = String(c.langue || 'fr').slice(0, 12);
  const appareil = String(c.appareil || '');
  const texte = String(c.texte || '').slice(0, 500).trim();
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(appareil) || !texte) return rep({ ok: false, motif: 'requete' }, 400);
  const k = await cleAnthropic();
  if (!k) return rep({ ok: false, motif: 'ferme', nom: nomVendeur(langue) }, 503);
  const { data: reg } = await db.from('agent_reglages').select('*').eq('id', 1).maybeSingle();
  const R = lireReglages(reg);
  const ip = (req.headers.get('x-forwarded-for') || req.headers.get('cf-connecting-ip') || '').split(',')[0].trim();
  const ea = await empreinte('a:' + appareil);
  const cles = ['a:' + ea]; if (ip) cles.push('i:' + await empreinte('i:' + ip));
  const { data: ok, error } = await db.rpc('agent_demo_compter', { p_cles: cles, p_max: R.demo_appareil, p_max_ip: R.demo_adresse, p_global: R.demo_jour });
  if (error || !ok) return rep({ ok: false, motif: 'serveur' }, 500);
  if (!ok.ok) return rep({ ok: false, motif: ok.motif, message: messageRefus(ok.motif, langue), nom: nomVendeur(langue) }, 429);
  const tel = 'demo:' + ea;
  const { data: ligne } = await db.from('agent_conversations').select('data').eq('code', DEMO_CODE).eq('tel', tel).eq('canal', 'demo').maybeSingle();
  const conv = ligne && ligne.data && typeof ligne.data === 'object' ? ligne.data : { messages: [] };
  const premier = !Array.isArray(conv.messages) || !conv.messages.length;
  conv.demoN = (Number(conv.demoN) || 0) + 1;
  const r = await repondre({ client: clientClaude(k), db: boutiqueDemo(langue), conv, tel: 'demo', texte, credit: null, rapideSeulement: true,
    consignes: premier ? [CONSIGNE_DEMO] : [] });
  // Rien n'est proposé à aucune caisse : r.actions est ignoré exprès.
  await db.from('agent_conversations').upsert({ code: DEMO_CODE, tel, canal: 'demo', data: conv, maj_le: new Date().toISOString() });
  const p = Promise.resolve(db.rpc('agent_demo_cout', { p_cout: coutUSD(r.modele || 'claude-haiku-5-5', r.usage) }));
  const ER = (globalThis as unknown as { EdgeRuntime?: { waitUntil?: (p: unknown) => void } }).EdgeRuntime;
  if (ER && typeof ER.waitUntil === 'function') ER.waitUntil(p); else await p;
  const reste = Number(ok.reste);
  return rep({ ok: true, texte: (r.texte || '') + rappel(conv.demoN, reste, langue), recus: r.recus || [], photos: r.photos || [], reste, nom: nomVendeur(langue) });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  // ── WhatsApp : vérification de l'abonnement, puis les messages signés ──
  if (req.method === 'GET') {
    const defi = verifierAbonnement(req.url, Deno.env.get('WA_JETON_VERIF') || '');
    return defi === null ? new Response('interdit', { status: 403 }) : new Response(defi, { status: 200 });
  }
  if (req.method === 'POST' && req.headers.get('x-hub-signature-256')) return porteWhatsApp(req);
  if (req.method !== 'POST') return rep({ ok: false, motif: 'methode' }, 405);
  if (Number(req.headers.get('content-length') || 0) > CORPS_MAX) return rep({ ok: false, motif: 'trop-gros' }, 413);
  try {
    const c = await req.json().catch(() => ({}));
    if (c.action === 'demo') return await demo(req, c);
    const code = String(c.code || ''), pin = String(c.pin || '');
    const a = await autoriser(req, code, pin);
    if (!a.ok) return rep({ ok: false, motif: a.motif, attente: a.attente }, a.motif === 'serveur' ? 500 : 403);
    // ⭐ 06/12/2026 — une boutique hors pilote a son ESSAI dans l'app (30
    // réponses par jour, 7 jours) ; les vrais clients sur WhatsApp restent
    // réservés aux boutiques allumées (politiqueServeur ne change pas).
    const pol = a.boutique ? politique(a.reglages, a.boutique, a.usage) : politiqueEssai(a.reglages, a.usage, (a as { premier?: string }).premier);

    if (c.action === 'etat') {
      const k = await cleAnthropic();
      return rep({ ok: true, allume: !!k && pol.motif !== 'non_active' && pol.motif !== 'essai_fini', essai: !!(pol as { essai?: boolean }).essai,
        payant: pol.payant, reste_jour: pol.credit, motif: k ? pol.motif : 'ferme', message: pol.message });
    }
    // Tout le reste est réservé au patron : jouer au client, apprendre des
    // articles, traiter ce que MyVendeur propose à la caisse.
    if (a.role !== 'patron') return rep({ ok: false, motif: 'patron' }, 403);

    if (c.action === 'propositions') {
      const { data } = await db.from('agent_propositions').select('id, type, data, cree_le')
        .eq('code', code).eq('statut', 'en_attente').order('cree_le', { ascending: true }).limit(50);
      return rep({ ok: true, propositions: data || [] });
    }
    if (c.action === 'traiter') {
      const statut = c.statut === 'refusee' ? 'refusee' : 'appliquee';
      if (!/^[0-9a-f-]{36}$/.test(String(c.id || ''))) return rep({ ok: false, motif: 'id' }, 400);
      await db.from('agent_propositions').update({ statut, traite_le: new Date().toISOString() }).eq('id', String(c.id)).eq('code', code);
      return rep({ ok: true });
    }

    const k = await cleAnthropic();
    if (!k) return rep({ ok: false, motif: 'ferme' }, 503);
    if (pol.motif === 'non_active' || pol.motif === 'essai_fini') return rep({ ok: false, motif: pol.motif, message: pol.message }, 402);
    const images = Array.isArray(c.images) ? c.images.slice(0, 3) : [];
    if (images.length && !pol.imagesOk) return rep({ ok: false, motif: 'images_jour', message: pol.message }, 429);
    // Une boutique en essai (hors pilote) : le plafond de TOUS les essais du
    // jour, compté avant l'appel payant (agent_plafond, 07/12/2026).
    if (!a.boutique && pol.ok && (c.action === 'essai' || c.action === 'offres')) {
      const { data: libre } = await db.rpc('agent_plafond', { p_cle: 'essai', p_max: lireReglages(a.reglages).essai_global });
      if (libre !== true) return rep({ ok: false, motif: 'essai_global', message: 'Beaucoup de boutiques essaient leur vendeur aujourd\'hui : réessaie demain.' }, 429);
    }

    if (c.action === 'offres') {
      if (!pol.ok) return rep({ ok: false, motif: pol.motif, message: pol.message }, 429);
      const { data: b } = await db.from('boutiques').select('data').eq('code', code).eq('actif', true).maybeSingle();
      const existants = b && b.data && Array.isArray(b.data.articles) ? b.data.articles.map((x: { id: unknown; nm: unknown }) => ({ id: x.id, nm: x.nm })) : [];
      const r = await apprendreOffres(clientClaude(k), { image: images[0] || null, texte: String(c.texte || ''), existants });
      await compter(code, 1, images.length ? 1 : 0, 1, coutUSD(r.modele, { entree: r.usage?.input_tokens, sortie: r.usage?.output_tokens }));
      return rep({ ok: true, articles: r.articles, illisible: r.illisible });
    }

    if (c.action === 'essai') {
      // Plafond du jour atteint : on le dit au patron, au lieu de jouer « je préviens le commerçant ».
      if (!pol.ok) return rep({ ok: false, motif: pol.motif, message: pol.message }, 429);
      const { data: b } = await db.from('boutiques').select('data').eq('code', code).eq('actif', true).maybeSingle();
      if (!b || !b.data) return rep({ ok: false, motif: 'boutique' }, 404);
      const tel = 'essai:' + (c.recommencer ? Date.now() : 'patron');
      const { data: ligne } = await db.from('agent_conversations').select('data').eq('code', code).eq('tel', 'essai:patron').eq('canal', 'essai').maybeSingle();
      const conv = !c.recommencer && ligne && ligne.data && typeof ligne.data === 'object' ? ligne.data : { messages: [] };
      const r = await repondre({ client: clientClaude(k), db: b.data, conv, tel, texte: String(c.texte || ''), images, credit: pol.credit });
      // L'essai garde la conversation pour continuer, mais NE propose RIEN à la
      // caisse : une commande de démonstration ne doit pas arriver à livrer.
      await db.from('agent_conversations').upsert({ code, tel: 'essai:patron', canal: 'essai', data: conv, maj_le: new Date().toISOString() });
      if (r.unites) await compter(code, r.unites - (images.length ? Math.min(images.length, 3) : 0), Math.min(images.length, 3), r.usage.appels, coutUSD(r.modele || '', r.usage));
      return rep({ ok: true, texte: r.texte, recus: r.recus, photos: r.photos || [], commandes: r.actions.filter(x => x.type === 'commande').length, arret: r.arret, essai: true });
    }
    return rep({ ok: false, motif: 'action' }, 400);
  } catch (e) {
    return rep({ ok: false, motif: e instanceof Anthropic.APIError ? 'claude-http-' + e.status : 'erreur' }, 500);
  }
});
