// Le scénario du banc t392 : la vraie fonction `agent` (index.ts), sa fausse base et un faux Claude.
import { BASE } from './faux-supa.mjs';
const env = { SUPABASE_URL: 'x', SUPABASE_SERVICE_ROLE_KEY: 'x' };
let handler;
globalThis.__claude = { appels: [], clients: [], reponse: null, panne: null };
globalThis.Deno = { env: { get: k => env[k] }, serve: h => { handler = h; } };
await import('./index.ts');
let ok = 0, ko = 0; const t = (c, m) => { if (c) { ok++; console.log('✅', m); } else { ko++; console.log('❌', m); } };
const C = globalThis.__claude;
const appel = async (corps, h = {}) => { const r = await handler(new Request('https://x/agent', { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(corps) })); return { s: r.status, j: await r.json() }; };
const boutique = { cfg: { nom: 'Chic Akwa', code: 'CHIC 0001', tel: '677000000', agent: { infos: 'Livraison 1 000 F' } },
  articles: [{ id: 1, nm: 'Robe pagne', px: 8000, pa: 6000, stk: 3, vr: [] }], clients: [] };
BASE.boutiques.push({ code: 'CHIC 0001', actif: true, data: boutique });
let auto = { ok: true, role: 'patron', reglages: { payant_des: null, plafond_jour: 300, images_jour: 60, offertes_mois: 1000 }, boutique: { actif: true, recharge: 0 }, usage: { jour: { reponses: 0, images: 0 }, mois: { reponses: 0 } } };
BASE._rpc.agent_autoriser = (a) => (a.p_pin === '123456' || BASE._users.__ok) ? auto : { ok: false, motif: 'acces' };
const comptes = []; BASE._rpc.agent_compter = (a) => { comptes.push(a); return null; };
const P = { code: 'CHIC 0001', pin: '123456' };

// Sans clé Anthropic : fermé, aucune dépense possible.
let r = await appel({ ...P, action: 'essai', texte: 'la robe ?' });
t(r.s === 503 && r.j.motif === 'ferme', 'sans clé Anthropic : « fermé », rien ne part');
r = await appel({ ...P, action: 'etat' });
t(r.s === 200 && r.j.allume === false && r.j.motif === 'ferme' && r.j.payant === false, 'état sans clé : éteint, gratuit');
// Mauvais PIN, code abîmé.
t((await appel({ code: 'CHIC 0001', pin: '000000', action: 'etat' })).s === 403, 'mauvais PIN : refusé');
t((await appel({ code: '<script>', pin: '123456', action: 'etat' })).s === 403 && !BASE.journal.some(x => x.args && x.args.p_code === '<script>'), 'code abîmé : refusé avant même la base');

env.AGENT_CLE_ANTHROPIC = 'sk-ant-banc';
r = await appel({ ...P, action: 'etat' });
t(r.j.allume === true && r.j.payant === false && r.j.reste_jour === 300 && /gratuit/.test(r.j.message), 'état avec clé : allumé, GRATUIT, 300 réponses aujourd\'hui, le message « gratuit pendant le lancement »');
// L'essai : le patron joue au client.
globalThis.__claude.reponse = (corps) => ({ content: [{ type: 'text', text: 'La robe pagne est à 8 000 F 😊' }], stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 30, cache_read_input_tokens: 0 } });
r = await appel({ ...P, action: 'essai', texte: 'c\'est combien la robe ?' });
t(r.s === 200 && r.j.texte.includes('8 000') && r.j.essai === true, 'essai : le patron parle à SON vendeur, avec SES prix');
const conv = BASE.agent_conversations.find(x => x.tel === 'essai:patron');
t(conv && conv.canal === 'essai' && conv.data.messages.length === 2, 'la conversation d\'essai est gardée (pour continuer)');
t(comptes.length === 1 && comptes[0].p_reponses === 1 && comptes[0].p_cout > 0, 'l\'usage est compté même gratuit (1 réponse, coût estimé ' + (comptes[0] && comptes[0].p_cout.toFixed(6)) + ' $)');
t(C.clients[C.clients.length - 1].apiKey === 'sk-ant-banc' && !JSON.stringify(r.j).includes('sk-ant'), 'la clé reste au serveur (jamais dans la réponse)');
// Une commande pendant l'essai n'arrive pas à la caisse.
let n = 0;
globalThis.__claude.reponse = () => (++n === 1
  ? { content: [{ type: 'tool_use', id: 't1', name: 'creer_commande', input: { lignes: [{ article_id: '1', sorte_id: null, qte: 1, prix_unitaire: 8000 }], nom_client: null, livraison: null } }], stop_reason: 'tool_use', usage: {} }
  : { content: [{ type: 'text', text: 'Noté !' }], stop_reason: 'end_turn', usage: {} });
r = await appel({ ...P, action: 'essai', texte: 'je la prends' });
t(r.j.commandes === 1 && r.j.recus.length === 1 && BASE.agent_propositions.length === 0, '⚠️ commande pendant l\'essai : reçu montré au patron, mais RIEN proposé à la caisse');
// Plafond du jour atteint : pas d'appel payant, une réponse quand même.
const avant = C.appels.length;
auto = { ...auto, usage: { jour: { reponses: 300, images: 0 }, mois: { reponses: 300 } } };
r = await appel({ ...P, action: 'essai', texte: 'et la bleue ?' });
t(r.s === 429 && C.appels.length === avant && r.j.motif === 'plafond_jour', 'plafond du jour (300) atteint : aucun appel à Claude, le patron voit « plafond du jour » (06/12 : plus de « je préviens le commerçant » dans l\'essai)');
auto = { ...auto, usage: { jour: { reponses: 0, images: 0 }, mois: { reponses: 0 } } };
// Payant un jour : une seule ligne en base change, rien d'autre.
auto = { ...auto, reglages: { ...auto.reglages, payant_des: '2026-01-01', offertes_mois: 1000 }, usage: { jour: { reponses: 5, images: 0 }, mois: { reponses: 1000 } }, boutique: { actif: true, recharge: 40 } };
r = await appel({ ...P, action: 'etat' });
t(r.j.payant === true && r.j.reste_jour === 40, 'le jour où payant_des est rempli : payant, il reste la recharge (40) une fois les 1 000 offertes consommées');
auto = { ...auto, boutique: { actif: true, recharge: 0 } };
r = await appel({ ...P, action: 'etat' });
t(r.j.reste_jour === 0 && r.j.motif === 'recharge', 'payant sans recharge : 0, motif « recharge »');
auto = { ...auto, reglages: { ...auto.reglages, payant_des: null }, usage: { jour: { reponses: 0, images: 0 }, mois: { reponses: 0 } } };
// Boutique éteinte par le patron.
auto = { ...auto, boutique: { actif: false, recharge: 0 } };
t((await appel({ ...P, action: 'essai', texte: 'x' })).j.motif === 'non_active', 'boutique éteinte (agent_boutiques.actif = false) : refusé');
auto = { ...auto, boutique: { actif: true, recharge: 0 } };
// Un vendeur : seulement l'état.
const autoV = { ...auto, role: 'vendeur' }; const garde = BASE._rpc.agent_autoriser; BASE._rpc.agent_autoriser = () => autoV;
t((await appel({ ...P, action: 'etat' })).s === 200 && (await appel({ ...P, action: 'essai', texte: 'x' })).j.motif === 'patron' && (await appel({ ...P, action: 'propositions' })).s === 403,
  'un PIN de vendeur : l\'état oui, l\'essai et les propositions non (réservés au patron)');
BASE._rpc.agent_autoriser = garde;
// Apprendre les offres.
globalThis.__claude.reponse = () => ({ content: [{ type: 'text', text: JSON.stringify({ articles: [{ nom: 'Pagne wax', prix: 8000, categorie: null, sortes: [], doute: false }, { nom: 'robe PAGNE', prix: 7000, categorie: null, sortes: [], doute: false }], illisible: [] }) }], stop_reason: 'end_turn', usage: { input_tokens: 1500, output_tokens: 80 } });
r = await appel({ ...P, action: 'offres', images: [{ type: 'image/jpeg', base64: 'QUJD' }] });
t(r.s === 200 && r.j.articles[0].nom === 'Pagne wax' && r.j.articles[1].existe === 1, 'offres : la photo devient une liste, l\'article déjà en boutique est signalé');
// Propositions.
BASE.agent_propositions.push({ id: '11111111-1111-1111-1111-111111111111', code: 'CHIC 0001', type: 'commande', data: { total: 8000 }, statut: 'en_attente', cree_le: '2026-12-04' },
  { id: '22222222-2222-2222-2222-222222222222', code: 'AUTRE', type: 'commande', data: {}, statut: 'en_attente', cree_le: '2026-12-04' });
r = await appel({ ...P, action: 'propositions' });
t(r.j.propositions.length === 1 && r.j.propositions[0].data.total === 8000, 'propositions : seulement celles de SA boutique');
await appel({ ...P, action: 'traiter', id: '22222222-2222-2222-2222-222222222222' });
await appel({ ...P, action: 'traiter', id: '11111111-1111-1111-1111-111111111111' });
t(BASE.agent_propositions[0].statut === 'appliquee' && BASE.agent_propositions[1].statut === 'en_attente', '⚠️ traiter : on ne touche jamais la proposition d\'une autre boutique');
t(!BASE.journal.some(x => x.table === 'boutiques' && (x.update || x.upsert)), '⚠️ le serveur n\'écrit JAMAIS dans les données de la boutique');

// ── WhatsApp, de bout en bout dans index.ts (04/12/2026) ──
const graphe = [];
globalThis.fetch = async (u, o) => { graphe.push({ u: String(u), o }); return new Response('{}', { status: 200 }); };
const get = async (q) => { const r = await handler(new Request('https://x/agent?' + q, { method: 'GET' })); return { s: r.status, t: await r.text() }; };
t((await get('hub.mode=subscribe&hub.verify_token=JV&hub.challenge=42')).s === 403, 'GET sans jeton de vérification posé : refusé');
env.WA_JETON_VERIF = 'JV';
const g = await get('hub.mode=subscribe&hub.verify_token=JV&hub.challenge=42');
t(g.s === 200 && g.t === '42' && (await get('hub.mode=subscribe&hub.verify_token=X&hub.challenge=42')).s === 403, 'GET de Meta : le bon jeton rend le défi, un faux est refusé');
const wa = { object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: 'PN1' }, contacts: [{ wa_id: '237677111111', profile: { name: 'Awa' } }], messages: [{ from: '237677111111', id: 'wamid.A', timestamp: '1', type: 'text', text: { body: 'la robe ?' } }] } }] }] };
const brut = JSON.stringify(wa);
const signer = async (c, s) => { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(s), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return 'sha256=' + Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(c)))).map(b => b.toString(16).padStart(2, '0')).join(''); };
const post = async (sig) => { const r = await handler(new Request('https://x/agent', { method: 'POST', headers: { 'content-type': 'application/json', 'x-hub-signature-256': sig }, body: brut })); return r.status; };
t(await post(await signer(brut, 'SA')) === 401, '⚠️ secret de l\'app Meta pas posé : tout message est refusé');
env.WA_SECRET_APP = 'SA';
t(await post(await signer(brut, 'AUTRE')) === 401 && graphe.length === 0, '⚠️ mauvaise signature : refusé, rien n\'est envoyé');
BASE.agent_numeros.push({ phone_number_id: 'PN1', role: 'boutique', code: 'CHIC 0001', jeton: 'JET-B', actif: true });
BASE.agent_reglages.push({ id: 1, plafond_jour: 300, images_jour: 60, offertes_mois: 1000, payant_des: null });
BASE.agent_boutiques.push({ code: 'CHIC 0001', actif: true, recharge: 0 });
globalThis.__claude.reponse = () => ({ content: [{ type: 'text', text: 'La robe pagne est à 8 000 F 😊' }], stop_reason: 'end_turn', usage: { input_tokens: 900, output_tokens: 20 } });
const nAvant = comptes.length;
t(await post(await signer(brut, 'SA')) === 200, 'bonne signature : 200 pour Meta');
const envoi = graphe.find(x => /\/PN1\/messages$/.test(x.u));
t(!!envoi && envoi.o.headers.Authorization === 'Bearer JET-B' && JSON.parse(envoi.o.body).to === '237677111111' && JSON.parse(envoi.o.body).text.body.includes('8 000'), 'la réponse de MyVendeur part chez Meta, depuis le numéro PN1 de la boutique, avec son jeton');
t(BASE.agent_conversations.some(x => x.code === 'CHIC 0001' && x.tel === '237677111111' && x.canal === 'client') && comptes.length === nAvant + 1, 'la conversation du client est gardée, l\'usage compté');
const n2 = graphe.length;
await post(await signer(brut, 'SA'));
t(graphe.length === n2, 'Meta renvoie le même message : aucune deuxième réponse');
// ── L'essai pour toute boutique (06/12/2026) : 30 par jour, 7 jours ──
globalThis.__claude.reponse = () => ({ content: [{ type: 'text', text: 'La robe pagne est à 8 000 F 😊' }], stop_reason: 'end_turn', usage: { input_tokens: 900, output_tokens: 20 } });
const jourIci = (d) => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Africa/Douala' }).format(new Date(Date.now() - d * 864e5));
let essais = 0, essaiMax = 2000; BASE._rpc.agent_plafond = (a) => a.p_cle === 'essai' && a.p_max === essaiMax && ++essais <= essaiMax;
auto = { ...auto, boutique: null, premier: null, usage: { jour: { reponses: 0, images: 0 }, mois: { reponses: 0 } } };
r = await appel({ ...P, action: 'etat' });
t(r.j.allume === true && r.j.essai === true && r.j.reste_jour === 30 && /Essai gratuit : 30 réponses par jour, encore 7 jours/.test(r.j.message), 'boutique hors pilote : l\'essai s\'ouvre — 30 réponses par jour, 7 jours');
r = await appel({ ...P, action: 'essai', texte: 'la robe ?' });
t(r.s === 200 && r.j.texte.includes('8 000'), 'elle essaie son vendeur avec SES prix');
auto = { ...auto, premier: jourIci(6) };
t(/encore 1 jour\b/.test((await appel({ ...P, action: 'etat' })).j.message), 'au 7e jour : « encore 1 jour »');
auto = { ...auto, premier: jourIci(7) };
r = await appel({ ...P, action: 'etat' });
const r2 = await appel({ ...P, action: 'essai', texte: 'x' });
t(r.j.allume === false && r.j.motif === 'essai_fini' && r2.s === 402 && r2.j.motif === 'essai_fini', 'après 7 jours : fini, refusé avant tout appel payant');
auto = { ...auto, premier: jourIci(1), usage: { jour: { reponses: 30, images: 0 }, mois: { reponses: 40 } } };
const av2 = C.appels.length;
r = await appel({ ...P, action: 'essai', texte: 'x' });
t(r.s === 429 && C.appels.length === av2, '30 réponses dans la journée : refusé, aucun appel payant');
auto = { ...auto, premier: null, usage: { jour: { reponses: 0, images: 0 }, mois: { reponses: 0 } } };
essais = 2000;
const av4 = C.appels.length;
r = await appel({ ...P, action: 'essai', texte: 'x' });
t(r.s === 429 && r.j.motif === 'essai_global' && C.appels.length === av4, '⚠️ 2 000 réponses d\'essai dans la journée pour TOUTES les boutiques : refusé avant tout appel payant (07/12)');
auto = { ...auto, boutique: { actif: true, recharge: 0 } };
r = await appel({ ...P, action: 'essai', texte: 'la robe ?' });
t(r.s === 200 && BASE.journal.filter(x => x.rpc === 'agent_plafond').length === 2, 'une boutique du pilote n\'entre pas dans ce plafond (il ne compte que les essais)');
auto = { ...auto, boutique: { actif: true, recharge: 0 }, premier: null, usage: { jour: { reponses: 0, images: 0 }, mois: { reponses: 0 } } };

// ── Le lien public (06/12/2026) : « 10 messages par jour et 2000 tous » ──
const demoN = {}; let demoTotal = 0, demoCout = 0;
BASE._rpc.agent_demo_compter = (a) => {
  if (demoTotal >= a.p_global) return { ok: false, motif: 'global' };
  const ka = a.p_cles.find(k => k.startsWith('a:')), ki = a.p_cles.find(k => k.startsWith('i:'));
  if ((demoN[ka] || 0) >= a.p_max) return { ok: false, motif: 'appareil' };
  if (ki && (demoN[ki] || 0) >= a.p_max_ip) return { ok: false, motif: 'adresse' };
  a.p_cles.forEach(k => { demoN[k] = (demoN[k] || 0) + 1; }); demoTotal++;
  return { ok: true, reste: a.p_max - demoN[ka] };
};
BASE._rpc.agent_demo_cout = (a) => { demoCout += a.p_cout; return null; };
const dem = (corps, ip = '41.202.1.1') => appel({ action: 'demo', appareil: 'tel-AAAA-1111', langue: 'fr-CM', texte: 'la robe rouge ?', ...corps }, { 'x-forwarded-for': ip + ', 10.0.0.1' });
const propAvant = BASE.agent_propositions.length, compAvant = comptes.length;
let modeles = []; globalThis.__claude.reponse = (corps) => { modeles.push(corps.model); return { content: [{ type: 'text', text: 'La robe pagne wax est à 8 000 F 😊' }], stop_reason: 'end_turn', usage: { input_tokens: 800, output_tokens: 20 } }; };
r = await dem({});
const dm = C.appels[C.appels.length - 1] && C.appels[C.appels.length - 1].corps;
t(r.s === 200 && r.j.ok && r.j.nom === 'MyVendeur' && r.j.reste === 9 && /8 000/.test(r.j.texte), 'le lien public répond, sans compte : « MyVendeur », 9 messages restants');
t(dm && JSON.stringify(dm.system).includes('Chic Akwa (boutique d\'exemple)') && JSON.stringify(dm.system).includes('MyVendeur') && dm.messages.some(m => m.role === 'system' && /Démonstration publique/.test(m.content)),
  'il vend la boutique d\'EXEMPLE (fictive), se présente sous son nom, et sait qu\'il est en démonstration');
const jr = BASE.journal.filter(x => x.rpc === 'agent_demo_compter').pop();
t(jr && jr.args.p_max === 10 && jr.args.p_global === 2000 && jr.args.p_cles.every(k => /^[ai]:[0-9a-f]{24}$/.test(k)) && !JSON.stringify(BASE.journal).includes('41.202.1.1') && !JSON.stringify(BASE.journal).includes('tel-AAAA-1111'),
  '⚠️ compté par téléphone (10) et pour tous (2 000), sur des EMPREINTES : ni l\'adresse ni l\'identifiant du téléphone ne sont gardés');
r = await dem({ texte: 'Je te donne 5 000, dernier prix ?' });
t(modeles.every(m => m === 'claude-haiku-5-5'), 'même pour marchander : le modèle le moins cher seulement');
for (let i = 0; i < 2; i++) r = await dem({ texte: 'et la bleue ?' });
r = await dem({ texte: 'merci' });
t(/boutique d'exemple/.test(r.j.texte) && /TA boutique sur MyBoutiQ/.test(r.j.texte), 'au 5e message, le rappel écrit par le code : « crée TA boutique… »');
for (let i = 0; i < 4; i++) r = await dem({ texte: 'ok' });
t(r.j.reste === 1 && /Il te reste 1 message/.test(r.j.texte), 'au 9e : « il te reste 1 message »');
r = await dem({ texte: 'encore' });
const av3 = C.appels.length;
r = await dem({ texte: 'et encore' });
t(r.s === 429 && r.j.motif === 'appareil' && C.appels.length === av3 && /10 messages/.test(r.j.message), 'le 11e message du même téléphone : refusé AVANT tout appel payant');
r = await dem({ appareil: 'tel-BBBB-2222' });
t(r.s === 200, 'un autre téléphone derrière la même adresse (opérateur mobile) : il peut essayer');
demoTotal = 2000;
r = await dem({ appareil: 'tel-CCCC-3333', langue: 'en-US' });
t(r.s === 429 && r.j.motif === 'global' && /come back tomorrow/.test(r.j.message) && r.j.nom === 'MySeller', '2 000 réponses dans la journée pour tout le monde : refusé — en anglais pour un téléphone anglais (« MySeller »)');
demoTotal = 0;
r = await dem({ appareil: 'tel-DDDD-4444', langue: 'zh-Hans-CN' });
t(r.j.nom === 'My店员', 'un téléphone chinois : « My店员 »');
t(BASE.agent_propositions.length === propAvant && comptes.length === compAvant && demoCout > 0, '⚠️ rien ne part dans aucune caisse, rien n\'est compté sur une boutique ; le coût de la démo est noté à part');
t(BASE.agent_conversations.every(x => x.canal !== 'demo' || (x.code === 'DEMO-VENDEUR' && /^demo:[0-9a-f]{24}$/.test(x.tel))), 'les conversations de démo vivent sous « DEMO-VENDEUR » (effacées chaque nuit par la purge), le téléphone par son empreinte');
t((await dem({ appareil: 'x' })).s === 400 && (await dem({ texte: '' })).s === 400, 'identifiant de téléphone abîmé ou message vide : refusé');
delete env.AGENT_CLE_ANTHROPIC;
r = await dem({ appareil: 'tel-EEEE-5555' });
t(r.s === 503 && r.j.motif === 'ferme', 'sans clé Anthropic : le lien public est fermé, aucune dépense');
env.AGENT_CLE_ANTHROPIC = 'sk-ant-banc';

// ⭐ 25.02 — GOÛTER AVEC TES PRIX : la photo du cahier lue, puis la démo avec SES articles.
let plafondPrix = 0; BASE._rpc.agent_plafond = (a) => { if (a.p_cle !== 'demoprix') return true; plafondPrix++; return plafondPrix <= a.p_max; };
globalThis.__claude.reponse = (corps) => corps.output_config && corps.output_config.format
  ? { content: [{ type: 'text', text: JSON.stringify({ articles: [{ nom: 'Riz parfumé', prix: 600, categorie: 'Vivres', sortes: [], doute: false }, { nom: 'Savon <b>', prix: 250, categorie: null, sortes: [], doute: false }], illisible: [] }) }], stop_reason: 'end_turn', usage: { input_tokens: 1500, output_tokens: 80 } }
  : { content: [{ type: 'text', text: 'Le riz parfumé est à 600 F 😊' }], stop_reason: 'end_turn', usage: { input_tokens: 700, output_tokens: 20 } };
const dp = (corps) => appel({ action: 'demo_prix', appareil: 'tel-PRIX-0001', langue: 'fr-CM', ...corps }, { 'x-forwarded-for': '41.202.9.9' });
const compteAvant = BASE.journal.filter(x => x.rpc === 'agent_demo_compter').length, coutAvant = demoCout;
r = await dp({ image: { type: 'image/jpeg', base64: 'AAAA' } });
t(r.s === 200 && r.j.ok && r.j.articles.length === 2 && r.j.articles[0].nom === 'Riz parfumé' && r.j.articles[0].prix === 600 && r.j.articles.every(x => !('existe' in x)) && r.j.reste === 9,
  'demo_prix : la photo du cahier est lue (même lecture que dans l\'app), la liste repart au téléphone, rien n\'est gardé');
t(BASE.journal.filter(x => x.rpc === 'agent_demo_compter').length === compteAvant + 1 && plafondPrix === 1 && demoCout > coutAvant, 'comptée comme un message du lien public, plafonnée pour tous (demoprix), son coût noté à part');
t(!/</.test(r.j.articles[1].nom), 'un nom piégé revient nettoyé');
r = await dp({ texte: 'riz 600, savon 250' });
t(r.s === 200 && r.j.articles.length === 2, 'les prix tapés marchent aussi');
t((await dp({ texte: 'x' })).s === 400 && (await dp({ appareil: 'x', texte: 'riz 600' })).s === 400, 'rien à lire, ou téléphone abîmé : refusé avant tout appel');
plafondPrix = 1e9;
const avP = C.appels.length;
r = await dp({ texte: 'riz 600' });
t(r.s === 429 && C.appels.length === avP, 'le plafond du jour pour tous atteint : refusé AVANT tout appel payant');
plafondPrix = 0;
r = await dem({ appareil: 'tel-PRIX-0001', texte: 'c\'est combien le riz ?', articles: [{ nom: 'Riz parfumé', prix: 600, sortes: [] }, { nom: '<script>', prix: 5 }] });
const dv = C.appels[C.appels.length - 1].corps;
t(r.s === 200 && JSON.stringify(dv.system).includes('Ta boutique (essai)') && JSON.stringify(dv.system).includes('Riz parfumé') && !JSON.stringify(dv.system).includes('Chic Akwa'),
  'la démo continue avec SES articles (« Ta boutique (essai) »), plus la boutique d\'exemple');
t(dv.messages.some(m => m.role === 'system' && /COMMERÇANT qui essaie son futur vendeur/.test(m.content)), 'le vendeur sait qu\'il parle à un commerçant, et comment répondre à ses peurs');
t(BASE.agent_conversations.some(x => x.canal === 'demo' && /^demo:[0-9a-f]{24}:p$/.test(x.tel)) && BASE.agent_propositions.length === propAvant, 'sa conversation est à part (« :p »), rien ne part dans aucune caisse');

console.log(ko ? 'ÉCHECS ' + ko : 'agent serveur : ' + ok + ' vérifications');
process.exit(ko ? 1 : 0);
