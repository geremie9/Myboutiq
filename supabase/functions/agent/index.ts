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
// ═══════════════════════════════════════════════════════════════════
import { createClient } from 'jsr:@supabase/supabase-js@2';
// Version fixée, la même que `voix` : une mise à jour du SDK ne doit pas
// changer MyVendeur sans passer par le banc.
import Anthropic from 'npm:@anthropic-ai/sdk@1.8.0';
import { repondre } from './cerveau.js';
import { apprendreOffres } from './offres.js';
import { politique, coutUSD } from './recharge.js';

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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return rep({ ok: false, motif: 'methode' }, 405);
  if (Number(req.headers.get('content-length') || 0) > CORPS_MAX) return rep({ ok: false, motif: 'trop-gros' }, 413);
  try {
    const c = await req.json().catch(() => ({}));
    const code = String(c.code || ''), pin = String(c.pin || '');
    const a = await autoriser(req, code, pin);
    if (!a.ok) return rep({ ok: false, motif: a.motif, attente: a.attente }, a.motif === 'serveur' ? 500 : 403);
    const pol = politique(a.reglages, a.boutique, a.usage);

    if (c.action === 'etat') {
      const k = await cleAnthropic();
      return rep({ ok: true, allume: !!k && pol.motif !== 'non_active', payant: pol.payant, reste_jour: pol.credit, motif: k ? pol.motif : 'ferme', message: pol.message });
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
    if (pol.motif === 'non_active') return rep({ ok: false, motif: 'non_active', message: pol.message }, 402);
    const images = Array.isArray(c.images) ? c.images.slice(0, 3) : [];
    if (images.length && !pol.imagesOk) return rep({ ok: false, motif: 'images_jour', message: pol.message }, 429);

    if (c.action === 'offres') {
      if (!pol.ok) return rep({ ok: false, motif: pol.motif, message: pol.message }, 429);
      const { data: b } = await db.from('boutiques').select('data').eq('code', code).eq('actif', true).maybeSingle();
      const existants = b && b.data && Array.isArray(b.data.articles) ? b.data.articles.map((x: { id: unknown; nm: unknown }) => ({ id: x.id, nm: x.nm })) : [];
      const r = await apprendreOffres(clientClaude(k), { image: images[0] || null, texte: String(c.texte || ''), existants });
      await compter(code, 1, images.length ? 1 : 0, 1, coutUSD(r.modele, { entree: r.usage?.input_tokens, sortie: r.usage?.output_tokens }));
      return rep({ ok: true, articles: r.articles, illisible: r.illisible });
    }

    if (c.action === 'essai') {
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
      return rep({ ok: true, texte: r.texte, recus: r.recus, commandes: r.actions.filter(x => x.type === 'commande').length, arret: r.arret, essai: true });
    }
    return rep({ ok: false, motif: 'action' }, 400);
  } catch (e) {
    return rep({ ok: false, motif: e instanceof Anthropic.APIError ? 'claude-http-' + e.status : 'erreur' }, 500);
  }
});
