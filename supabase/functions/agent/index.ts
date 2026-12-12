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
import { repondre, reservationsDe, vitrine, reglages, argent, deviseDe } from './cerveau.js';
import { synthAzure, VOIX_DEFAUT } from './voix.js';
import { CAMPAY, jetonCampay, lienCampay, verifierSignatureCampay } from './campay.js';
import { apprendreOffres } from './offres.js';
import { politique, politiqueEssai, lireReglages, coutUSD } from './recharge.js';
import { signatureValide, verifierAbonnement, lireWebhook, traiterSur, messageTexte, messageAudio } from './whatsapp.js';
import { repondrePatron, codeWaValide, hacherCodeWa, bilanAEnvoyer } from './patron.js';
import { transcrireGroq } from './transcrire.js';
import { DEMO_CODE, boutiqueDemo, nomVendeur, CONSIGNE_DEMO, rappel, messageRefus, boutiqueVisiteur, CONSIGNE_VISITEUR, rappelVisiteur } from './demo.js';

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

async function compter(code: string, reponses: number, images: number, appels: number, cout: number, essai = false) {
  // En arrière-plan quand c'est possible : la réponse n'attend pas le compteur.
  // `essai` (06/12/2026) : l'essai dans l'app est compté à part, pour fixer un
  // prix sur l'usage des vrais clients et pas sur celui des testeurs.
  const p = Promise.resolve(db.rpc('agent_compter', { p_code: code, p_reponses: reponses, p_images: images, p_appels: appels, p_cout: cout, p_essai: essai }));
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
// ── Les écritures du patron et les commandes en attente (06/12/2026) ──
async function commandesEnAttente(code: string) {
  const { data } = await db.from('agent_propositions').select('id, data, cree_le').eq('code', code).eq('type', 'commande').eq('statut', 'en_attente').order('cree_le', { ascending: true }).limit(50);
  return data || [];
}
const egalTemps = (a: string, b: string) => { let d = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return d === 0; };
async function verifierCodeWa(code: string, saisi: string) {
  const { data: c } = await db.from('agent_codes_wa').select('sel, hash, essais, bloque_jusqua').eq('code', code).maybeSingle();
  if (!c) return { ok: false, motif: 'absent' };
  if (c.bloque_jusqua && Date.parse(c.bloque_jusqua) > Date.now()) return { ok: false, motif: 'bloque' };
  if (egalTemps(await hacherCodeWa(saisi, c.sel), String(c.hash))) {
    await db.from('agent_codes_wa').update({ essais: 0, bloque_jusqua: null }).eq('code', code);
    return { ok: true };
  }
  const essais = (Number(c.essais) || 0) + 1;
  if (essais >= 3) {
    await db.from('agent_codes_wa').update({ essais: 0, bloque_jusqua: new Date(Date.now() + 3600e3).toISOString() }).eq('code', code);
    return { ok: false, motif: 'bloque', vientDeBloquer: true };
  }
  await db.from('agent_codes_wa').update({ essais }).eq('code', code);
  return { ok: false, motif: 'faux', reste: 3 - essais };
}
// La commande confirmée : marquée, et le client prévenu par le numéro de la
// boutique — seulement s'il a écrit il y a moins de 24 h (au-delà, Meta veut
// un message modèle payant : on le dit au patron au lieu de payer).
async function confirmerCommande(code: string, d: { propId: string; tel: string; total: number }) {
  if (!/^[0-9a-f-]{36}$/.test(String(d.propId || ''))) return { envoye: false, motif: 'id' };
  const { data: p } = await db.from('agent_propositions').select('id, data').eq('id', d.propId).eq('code', code).maybeSingle();
  if (!p) return { envoye: false, motif: 'introuvable' };
  await db.from('agent_propositions').update({ data: { ...(p.data || {}), confirmee: new Date().toISOString() } }).eq('id', p.id);
  const tel = String(p.data && p.data.tel || '').replace(/\D/g, '');
  const [{ data: cv }, { data: num }, { data: b }] = await Promise.all([
    db.from('agent_conversations').select('data').eq('code', code).eq('tel', tel).eq('canal', 'client').maybeSingle(),
    db.from('agent_numeros').select('phone_number_id, jeton').eq('code', code).eq('role', 'boutique').eq('actif', true).maybeSingle(),
    db.from('boutiques').select('data').eq('code', code).maybeSingle(),
  ]);
  const dernier = Number(cv && cv.data && cv.data.dernier) || 0;
  if (!num || !tel || Date.now() - dernier > 23.5 * 3600e3) return { envoye: false, motif: 'hors24h' };
  const nom = String(b && b.data && b.data.cfg && b.data.cfg.nom || 'La boutique').replace(/[<>"\u0000-\u001f]/g, ' ').slice(0, 40);
  const tot = String(Math.round(Number(p.data.total) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  await fetch(GRAPH + '/' + num.phone_number_id + '/messages', { method: 'POST', headers: { Authorization: 'Bearer ' + jetonDe(num.jeton), 'Content-Type': 'application/json' },
    body: JSON.stringify(messageTexte(tel, '✅ ' + nom + ' : ta commande est confirmée (' + tot + '). Merci 🙏')) });
  return { envoye: true };
}
async function annulerOp(code: string, opId: string) {
  const { data } = await db.from('agent_propositions').select('id').eq('code', code).eq('type', 'op').eq('statut', 'en_attente').eq('data->>id', opId).limit(1);
  if (!data || !data.length) return 'deja';
  await db.from('agent_propositions').update({ statut: 'refusee', traite_le: new Date().toISOString() }).eq('id', data[0].id);
  return 'annulee';
}
const servicesWhatsApp = (cleA: string) => ({
  reservations: async (code: string) => reservationsDe(await commandesEnAttente(code)),
  commandesEnAttente,
  verifierCodeWa,
  confirmerCommande,
  annulerOp,
  numero: async (id: string) => {
    const { data } = await db.from('agent_numeros').select('role, code, jeton').eq('phone_number_id', id).eq('actif', true).maybeSingle();
    return data ? { role: data.role, code: data.code, jeton: jetonDe(data.jeton) } : null;
  },
  // ⭐ 25.04 — les planchers appris : la question part au patron par le numéro
  // de MyBoutiQ, sa réponse au client par le numéro de la boutique.
  numeroMyBoutiQ: async () => {
    const { data } = await db.from('agent_numeros').select('phone_number_id, jeton').eq('role', 'myboutiq').eq('actif', true).limit(1).maybeSingle();
    return data ? { numeroId: String(data.phone_number_id), jeton: jetonDe(data.jeton) } : null;
  },
  numeroBoutique: async (code: string) => {
    const { data } = await db.from('agent_numeros').select('phone_number_id, jeton').eq('code', code).eq('role', 'boutique').eq('actif', true).limit(1).maybeSingle();
    return data ? { numeroId: String(data.phone_number_id), jeton: jetonDe(data.jeton) } : null;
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
  proposer: async (code: string, type: string, data: unknown) => {
    const { data: l } = await db.from('agent_propositions').insert({ code, type, data }).select('id').maybeSingle();
    return l && l.id ? String(l.id) : null;
  },
  // ⭐ 25.01 — la réponse vocale (Azure), déposée chez Meta puis envoyée par son identifiant.
  synthese: async (numeroId: string, jeton: string, texte: string) => {
    const cle = Deno.env.get('VOIX_CLE_AZURE') || '', region = Deno.env.get('VOIX_REGION_AZURE') || '';
    if (!cle || !region || !jeton) return null;
    const o = await synthAzure(cle, region, texte, { voix: { fr: Deno.env.get('VOIX_AZURE_FR') || VOIX_DEFAUT.fr, en: Deno.env.get('VOIX_AZURE_EN') || VOIX_DEFAUT.en } });
    if (!o) return null;
    const fd = new FormData();
    fd.append('messaging_product', 'whatsapp'); fd.append('type', 'audio/ogg');
    fd.append('file', new Blob([o], { type: 'audio/ogg' }), 'reponse.ogg');
    const r = await fetch(GRAPH + '/' + numeroId + '/media', { method: 'POST', headers: { Authorization: 'Bearer ' + jeton }, body: fd });
    if (!r.ok) return null;
    const j = await r.json().catch(() => ({}));
    return j && j.id ? String(j.id) : null;
  },
  // ⭐ 25.01 — le lien de paiement (CamPay), FERMÉ tant que PAIEMENT_LIEN_ACTIF ≠ oui.
  paiementActif: async (_code: string, d: { cfg?: { agent?: { paiementLien?: boolean }, pays?: { cc?: string } } }) => paiementOuvert() && !!(d && d.cfg && d.cfg.agent && d.cfg.agent.paiementLien) && String((d.cfg.pays && d.cfg.pays.cc) || '237') === '237',
  creerLienPaiement: async (code: string, propId: string | null, c: { total: number }, d: unknown) => {
    if (!paiementOuvert() || !propId) return null;
    const base = Deno.env.get('CAMPAY_DEMO') === 'oui' ? CAMPAY.demo : CAMPAY.prod;
    const jeton = await jetonCampay(base, Deno.env.get('CAMPAY_UTILISATEUR') || '', Deno.env.get('CAMPAY_MOT_DE_PASSE') || '');
    const nom = String((d as { cfg?: { nom?: string } })?.cfg?.nom || 'Boutique').slice(0, 40);
    return jeton ? await lienCampay(base, jeton, { montant: c.total, reference: propId.replace(/-/g, ''), description: 'Commande ' + nom }) : null;
  },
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
  // ⭐ 25.04 — L'INSCRIPTION PAR WHATSAPP (inscription.js). La photo du cahier
  // est lue par offres.js, plafonnée pour tout le monde AVANT l'appel payant ;
  // le lien garde le nom, le numéro (vérifié par Meta) et les articles 48 h
  // (agent_inscriptions, fermée ; la caisse la lit par inscription_lire).
  lirePrix: async (x: { image: { type: string; base64: string } | null; texte: string }) => {
    const { data: reg } = await db.from('agent_reglages').select('*').eq('id', 1).maybeSingle();
    const { data: libre } = await db.rpc('agent_plafond', { p_cle: 'inscription', p_max: lireReglages(reg).inscription_jour });
    if (libre !== true) return { ferme: true };
    const r = await apprendreOffres(clientClaude(cleA), { image: x.image, texte: x.texte || '', existants: [] });
    await coutDemo(r.modele, { entree: r.usage?.input_tokens, sortie: r.usage?.output_tokens });
    return { articles: r.articles.slice(0, 80).map(a => ({ nom: a.nom, prix: a.prix, sortes: a.sortes })) };
  },
  creerInscription: async (x: { jeton: string; tel: string; nom: string; articles: unknown[] }) => {
    const { error } = await db.from('agent_inscriptions').insert({ jeton: x.jeton, tel: x.tel, nom: x.nom, articles: x.articles });
    if (error) throw new Error('inscription');
    return true;
  },
  baseSite: 'https://myboutiq.online',
  repondre: (a: Record<string, unknown>) => repondre({ client: clientClaude(cleA), ...a }),
  repondrePatron: (a: Record<string, unknown>) => repondrePatron({ client: clientClaude(cleA), ...a }),
  cout: coutUSD,
  maintenant: () => Date.now(),
});
const paiementOuvert = () => Deno.env.get('PAIEMENT_LIEN_ACTIF') === 'oui' && !!Deno.env.get('CAMPAY_UTILISATEUR') && !!Deno.env.get('CAMPAY_CLE_WEBHOOK');
// ⭐ 25.01 — L'OPÉRATEUR PRÉVIENT : le client a payé. La signature (JWT signé
// avec la clé webhook CamPay) est vérifiée avant tout ; la commande est
// marquée payée par l'OPÉRATEUR, le patron est prévenu, le client aussi.
async function porteCampay(req: Request): Promise<Response> {
  if (!paiementOuvert()) return new Response('ferme', { status: 503 });
  const u = new URL(req.url), q = u.searchParams;
  const charge = await verifierSignatureCampay(q.get('signature') || '', Deno.env.get('CAMPAY_CLE_WEBHOOK') || '');
  if (!charge) return new Response('signature', { status: 401 });
  if (String(q.get('status') || '').toUpperCase() !== 'SUCCESSFUL') return new Response('ok', { status: 200 });
  const ref = String(q.get('external_reference') || '').replace(/[^0-9a-f]/g, '');
  if (ref.length !== 32) return new Response('ref', { status: 400 });
  const id = ref.slice(0, 8) + '-' + ref.slice(8, 12) + '-' + ref.slice(12, 16) + '-' + ref.slice(16, 20) + '-' + ref.slice(20);
  const { data: p } = await db.from('agent_propositions').select('id, code, data').eq('id', id).maybeSingle();
  if (!p || (p.data && p.data.paye)) return new Response('ok', { status: 200 });
  const montant = Math.round(Number(q.get('amount')) || 0), op = String(q.get('operator') || '').slice(0, 20);
  if (montant < Math.round(Number(p.data && p.data.total) || 0)) return new Response('montant', { status: 200 });
  await db.from('agent_propositions').update({ data: { ...(p.data || {}), paye: { montant, operateur: op, ref: String(q.get('reference') || '').slice(0, 60), le: new Date().toISOString() } } }).eq('id', p.id);
  const { data: k } = await db.from('notif_cles').select('secret_tournee').eq('id', 1).maybeSingle();
  if (k && k.secret_tournee) {
    const tot = String(montant).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    await fetch(Deno.env.get('SUPABASE_URL') + '/functions/v1/notifier', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-tournee': k.secret_tournee },
      body: JSON.stringify({ action: 'alerte', code: p.code, type: 'agt-commande', ref: String(p.id).slice(0, 36) + '-p', titre: '💰 Payé · ' + tot + ' F', message: String((p.data && (p.data.nom || p.data.nomWhatsApp)) || 'Un client').slice(0, 30) + ' a payé par ' + (op || 'mobile money') + '. Tu peux livrer.' }) }).catch(() => {});
  }
  return new Response('ok', { status: 200 });
}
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
// Le compteur du lien public, pour un message comme pour une photo de prix.
async function demoCompter(req: Request, appareil: string) {
  const { data: reg } = await db.from('agent_reglages').select('*').eq('id', 1).maybeSingle();
  const R = lireReglages(reg);
  const ip = (req.headers.get('x-forwarded-for') || req.headers.get('cf-connecting-ip') || '').split(',')[0].trim();
  const ea = await empreinte('a:' + appareil);
  const cles = ['a:' + ea]; if (ip) cles.push('i:' + await empreinte('i:' + ip));
  const { data: ok, error } = await db.rpc('agent_demo_compter', { p_cles: cles, p_max: R.demo_appareil, p_max_ip: R.demo_adresse, p_global: R.demo_jour });
  return { R, ea, ok, error };
}
const coutDemo = async (modele: string, u: unknown) => {
  const p = Promise.resolve(db.rpc('agent_demo_cout', { p_cout: coutUSD(modele, u) }));
  const ER = (globalThis as unknown as { EdgeRuntime?: { waitUntil?: (p: unknown) => void } }).EdgeRuntime;
  if (ER && typeof ER.waitUntil === 'function') ER.waitUntil(p); else await p;
};
async function demo(req: Request, c: Record<string, unknown>): Promise<Response> {
  const langue = String(c.langue || 'fr').slice(0, 12);
  const appareil = String(c.appareil || '');
  const texte = String(c.texte || '').slice(0, 500).trim();
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(appareil) || !texte) return rep({ ok: false, motif: 'requete' }, 400);
  const k = await cleAnthropic();
  if (!k) return rep({ ok: false, motif: 'ferme', nom: nomVendeur(langue) }, 503);
  const { ea, ok, error } = await demoCompter(req, appareil);
  if (error || !ok) return rep({ ok: false, motif: 'serveur' }, 500);
  if (!ok.ok) return rep({ ok: false, motif: ok.motif, message: messageRefus(ok.motif, langue), nom: nomVendeur(langue) }, 429);
  // ⭐ 25.02 — SES prix (lus sur sa photo, gardés dans SON téléphone), sinon la boutique d'exemple.
  const visiteur = Array.isArray(c.articles) && c.articles.length ? boutiqueVisiteur(c.articles, langue) : null;
  const tel = 'demo:' + ea + (visiteur ? ':p' : '');
  const { data: ligne } = await db.from('agent_conversations').select('data').eq('code', DEMO_CODE).eq('tel', tel).eq('canal', 'demo').maybeSingle();
  const conv = ligne && ligne.data && typeof ligne.data === 'object' ? ligne.data : { messages: [] };
  const premier = !Array.isArray(conv.messages) || !conv.messages.length;
  conv.demoN = (Number(conv.demoN) || 0) + 1;
  const r = await repondre({ client: clientClaude(k), db: visiteur || boutiqueDemo(langue), conv, tel: 'demo', texte, credit: null, rapideSeulement: true,
    consignes: premier ? [visiteur ? CONSIGNE_VISITEUR : CONSIGNE_DEMO] : [] });
  // Rien n'est proposé à aucune caisse : r.actions est ignoré exprès.
  await db.from('agent_conversations').upsert({ code: DEMO_CODE, tel, canal: 'demo', data: conv, maj_le: new Date().toISOString() });
  await coutDemo(r.modele || 'claude-haiku-5-5', r.usage);
  const reste = Number(ok.reste);
  return rep({ ok: true, texte: (r.texte || '') + (visiteur ? rappelVisiteur(reste, langue) : rappel(conv.demoN, reste, langue)), recus: r.recus || [], photos: visiteur ? [] : (r.photos || []), reste, nom: nomVendeur(langue) });
}
// ⭐ 25.02 — LA PHOTO DU CAHIER DE PRIX sur le lien public : lue par la même
// fonction que dans l'app (offres.js), comptée comme un message du lien public,
// et plafonnée pour tout le monde (demo_prix_jour). Rien n'est gardé ici : la
// liste repart dans le téléphone, qui la renvoie à chaque message.
async function demoPrix(req: Request, c: Record<string, unknown>): Promise<Response> {
  const langue = String(c.langue || 'fr').slice(0, 12);
  const appareil = String(c.appareil || '');
  const image = c.image && typeof c.image === 'object' ? c.image as { type: string; base64: string } : null;
  const texte = String(c.texte || '').slice(0, 2000).trim();
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(appareil) || (!image && texte.length < 3)) return rep({ ok: false, motif: 'requete' }, 400);
  const k = await cleAnthropic();
  if (!k) return rep({ ok: false, motif: 'ferme', nom: nomVendeur(langue) }, 503);
  const { R, ok, error } = await demoCompter(req, appareil);
  if (error || !ok) return rep({ ok: false, motif: 'serveur' }, 500);
  if (!ok.ok) return rep({ ok: false, motif: ok.motif, message: messageRefus(ok.motif, langue), nom: nomVendeur(langue) }, 429);
  const { data: libre } = await db.rpc('agent_plafond', { p_cle: 'demoprix', p_max: R.demo_prix_jour });
  if (libre !== true) return rep({ ok: false, motif: 'global', message: messageRefus('global', langue), nom: nomVendeur(langue) }, 429);
  let r;
  try { r = await apprendreOffres(clientClaude(k), { image, texte, existants: [] }); }
  catch (_e) { return rep({ ok: false, motif: 'illisible', reste: Number(ok.reste), nom: nomVendeur(langue) }, 422); }
  await coutDemo(r.modele, { entree: r.usage?.input_tokens, sortie: r.usage?.output_tokens });
  return rep({ ok: true, articles: r.articles.slice(0, 80).map(a => ({ nom: a.nom, prix: a.prix, categorie: a.categorie, sortes: a.sortes })), illisible: r.illisible, reste: Number(ok.reste), nom: nomVendeur(langue) });
}

// ⭐ 25.01 — LA RELANCE DU JOUR (la piste n° 9, corrigée : DANS la fenêtre de
// 24 h, donc gratuite chez Meta). Un client a regardé un article il y a 3 à
// 20 h sans commander, la boutique a coché « Relancer les clients » : UNE
// relance, écrite par le CODE, avec le stock vérifié. Jamais deux.
async function relancesDuJour(maintenant = Date.now()) {
  const { data } = await db.from('agent_conversations').select('code, tel, data').eq('canal', 'client')
    .gte('maj_le', new Date(maintenant - 20 * 3600e3).toISOString()).lte('maj_le', new Date(maintenant - 3 * 3600e3).toISOString()).limit(200);
  let n = 0;
  for (const r of data || []) {
    const c = r.data || {}, it = c.interet;
    if (!it || c.patron || !Array.isArray(it.articles) || !it.articles.length) continue;
    if (!(maintenant - (Number(c.dernier) || 0) < 23 * 3600e3) || (Array.isArray(c.commandes) && c.commandes.length)) continue;
    const { data: b } = await db.from('boutiques').select('data').eq('code', r.code).eq('actif', true).maybeSingle();
    if (!b || !b.data || !reglages(b.data).missions.includes('relances')) continue;
    const { data: ab } = await db.from('agent_boutiques').select('actif').eq('code', r.code).maybeSingle();
    if (!ab || ab.actif === false) continue;
    const v = vitrine(b.data), a = it.articles.map((x: { id: string; vid: string | null }) => { const ar = v.articles.find(y => y.id === x.id); const so = ar && x.vid ? ar.vr.find(y => y.id === x.vid) : null; return ar ? { nm: so ? ar.nm + ' ' + so.nm : ar.nm, stk: so ? so.stk : ar.stk, px: so ? so.px : ar.px } : null; }).filter((x: unknown) => x)[0] as { nm: string; stk: number | null; px: number } | undefined;
    if (!a || (a.stk != null && a.stk <= 0)) continue;
    const { data: num } = await db.from('agent_numeros').select('phone_number_id, jeton').eq('code', r.code).eq('role', 'boutique').eq('actif', true).maybeSingle();
    if (!num) continue;
    const txt = '👋 ' + a.nm + ' (' + argent(a.px, deviseDe(b.data)) + ') est toujours disponible. Je te le mets de côté ?';
    await fetch(GRAPH + '/' + num.phone_number_id + '/messages', { method: 'POST', headers: { Authorization: 'Bearer ' + jetonDe(num.jeton), 'Content-Type': 'application/json' }, body: JSON.stringify(messageTexte(r.tel, txt)) }).catch(() => {});
    c.relanceJour = maintenant; c.interet = null;   // une seule relance par intérêt
    c.messages = Array.isArray(c.messages) ? c.messages : [];
    c.messages.push({ role: 'system', content: 'La boutique a relancé le client : « ' + txt + ' »' });
    await db.from('agent_conversations').update({ data: c }).eq('code', r.code).eq('tel', r.tel).eq('canal', 'client');
    await compter(r.code, 1, 0, 0, 0);
    n++;
  }
  return n;
}

// ⭐ 25.05 — LE BILAN DU SOIR SUR WHATSAPP (patron.js, bilanAEnvoyer : les
// règles). Chaque heure, avec la relance : les patrons qui ont écrit au
// numéro de MyBoutiQ depuis moins de 23 h 30 (gratuit chez Meta) reçoivent,
// une fois par jour après 20 h, le bilan écrit — et en vocal si la voix
// Azure est ouverte. Rien n'est envoyé hors de la fenêtre gratuite.
async function bilansDuSoir(maintenant = Date.now()) {
  const { data: mb } = await db.from('agent_numeros').select('phone_number_id, jeton').eq('role', 'myboutiq').eq('actif', true).limit(1).maybeSingle();
  if (!mb) return 0;
  const jeton = jetonDe(mb.jeton), nid = String(mb.phone_number_id);
  const { data } = await db.from('agent_conversations').select('code, tel, data').eq('canal', 'patron')
    .neq('code', 'inscription').neq('tel', 'planchers').gte('maj_le', new Date(maintenant - 23.5 * 3600e3).toISOString()).limit(300);
  let n = 0;
  for (const c of data || []) {
    const { data: b } = await db.from('boutiques').select('data').eq('code', c.code).eq('actif', true).maybeSingle();
    const x = bilanAEnvoyer({ conv: c.data, db: b && b.data, tel: c.tel, maintenant });
    if (!x) continue;
    await fetch(GRAPH + '/' + nid + '/messages', { method: 'POST', headers: { Authorization: 'Bearer ' + jeton, 'Content-Type': 'application/json' }, body: JSON.stringify(messageTexte(c.tel, x.texte)) }).catch(() => {});
    try { const mid = await servicesWhatsApp('').synthese(nid, jeton, x.parle); if (mid) await fetch(GRAPH + '/' + nid + '/messages', { method: 'POST', headers: { Authorization: 'Bearer ' + jeton, 'Content-Type': 'application/json' }, body: JSON.stringify(messageAudio(c.tel, mid)) }); } catch (_e) { /* voix fermée : le texte est parti */ }
    const conv = c.data && typeof c.data === 'object' ? c.data : {};
    conv.bilanJour = x.jour;
    await db.from('agent_conversations').update({ data: conv }).eq('code', c.code).eq('tel', c.tel).eq('canal', 'patron');
    n++;
  }
  return n;
}

// ⭐ 06/12/2026 — LA RELANCE UNIQUE (« le mode commerçant absent ») : une
// commande WhatsApp pas traitée après 2 h fait sonner le téléphone du patron
// UNE fois de plus. Appelée chaque heure par pg_cron (agent-relances), avec
// le secret de tournée que `notifier` partage.
async function relances(req: Request): Promise<Response> {
  const { data: k } = await db.from('notif_cles').select('secret_tournee').eq('id', 1).maybeSingle();
  if (!k || !k.secret_tournee || !egalTemps(req.headers.get('x-tournee') || '', String(k.secret_tournee))) return rep({ ok: false, motif: 'secret' }, 401);
  const avant = new Date(Date.now() - 2 * 3600e3).toISOString();
  const { data } = await db.from('agent_propositions').select('id, code, data').eq('type', 'commande').eq('statut', 'en_attente').lt('cree_le', avant).is('data->relance', null).limit(100);
  let n = 0;
  for (const p of data || []) {
    const d = p.data || {}, qui = String(d.nom || d.nomWhatsApp || 'Un client').replace(/[<>"\u0000-\u001f]/g, ' ').slice(0, 30);
    const tot = String(Math.round(Number(d.total) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    try {
      await fetch(Deno.env.get('SUPABASE_URL') + '/functions/v1/notifier', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-tournee': k.secret_tournee },
        body: JSON.stringify({ action: 'alerte', code: p.code, type: 'agt-commande', ref: String(p.id).slice(0, 36) + '-r', titre: '⏰ Commande WhatsApp en attente · ' + tot + ' F', message: qui + ' attend depuis plus de 2 h. Ouvre MyBoutiQ pour la confirmer.' }) });
    } catch (_e) { /* push indisponible */ }
    await db.from('agent_propositions').update({ data: { ...d, relance: new Date().toISOString() } }).eq('id', p.id);
    n++;
  }
  return rep({ ok: true, relances: n, clients: await relancesDuJour(), bilans: await bilansDuSoir().catch(() => 0) });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  // ── WhatsApp : vérification de l'abonnement, puis les messages signés ──
  if (new URL(req.url).searchParams.get('campay') === '1') return porteCampay(req);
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
    if (c.action === 'demo_prix') return await demoPrix(req, c);
    if (c.action === 'relances') return await relances(req);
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
    // ⭐ 06/12/2026 — le code WhatsApp (à part du PIN de la caisse), haché ici.
    if (c.action === 'code_wa') {
      if (c.supprimer) { await db.from('agent_codes_wa').delete().eq('code', code); return rep({ ok: true, pose: false }); }
      if (c.nouveau == null) { const { data } = await db.from('agent_codes_wa').select('code').eq('code', code).maybeSingle(); return rep({ ok: true, pose: !!data }); }
      const { data: b } = await db.from('boutiques').select('data').eq('code', code).maybeSingle();
      const err = codeWaValide(String(c.nouveau), b && b.data && b.data.cfg && b.data.cfg.pin);
      if (err) return rep({ ok: false, motif: 'code', message: err }, 400);
      const sel = Array.from(crypto.getRandomValues(new Uint8Array(16))).map(x => x.toString(16).padStart(2, '0')).join('');
      await db.from('agent_codes_wa').upsert({ code, sel, hash: await hacherCodeWa(String(c.nouveau), sel), essais: 0, bloque_jusqua: null, maj_le: new Date().toISOString() });
      return rep({ ok: true, pose: true });
    }
    // Les opérations confirmées par le code WhatsApp, à appliquer par l'app.
    if (c.action === 'ops') {
      const { data } = await db.from('agent_propositions').select('id, data, cree_le').eq('code', code).eq('type', 'op').eq('statut', 'en_attente').order('cree_le', { ascending: true }).limit(50);
      return rep({ ok: true, ops: data || [] });
    }
    // Le journal de MyVendeur : ce qu'il a accordé, refusé, passé (conversations).
    if (c.action === 'journal') {
      const { data } = await db.from('agent_conversations').select('tel, data, maj_le').eq('code', code).eq('canal', 'client').order('maj_le', { ascending: false }).limit(40);
      const L: { ts: number; t: string; txt: string; qui: string }[] = [];
      for (const r of data || []) for (const j of (r.data && Array.isArray(r.data.journal) ? r.data.journal : [])) L.push({ ts: Number(j.ts) || 0, t: String(j.t || ''), txt: String(j.txt || ''), qui: String((r.data && r.data.nom) || r.tel || '').slice(0, 40) });
      L.sort((a, b) => b.ts - a.ts);
      return rep({ ok: true, journal: L.slice(0, 60) });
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
      await compter(code, 1, images.length ? 1 : 0, 1, coutUSD(r.modele, { entree: r.usage?.input_tokens, sortie: r.usage?.output_tokens }), !a.boutique);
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
      if (r.unites) await compter(code, r.unites - (images.length ? Math.min(images.length, 3) : 0), Math.min(images.length, 3), r.usage.appels, coutUSD(r.modele || '', r.usage), true);
      return rep({ ok: true, texte: r.texte, recus: r.recus, photos: r.photos || [], commandes: r.actions.filter(x => x.type === 'commande').length, arret: r.arret, essai: true });
    }
    return rep({ ok: false, motif: 'action' }, 400);
  } catch (e) {
    return rep({ ok: false, motif: e instanceof Anthropic.APIError ? 'claude-http-' + e.status : 'erreur' }, 500);
  }
});
