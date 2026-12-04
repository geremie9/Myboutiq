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
t(r.s === 200 && C.appels.length === avant && /commerçant/.test(r.j.texte) && r.j.arret === 'recharge', 'plafond du jour (300) atteint : aucun appel à Claude, le client a une réponse');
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
console.log(ko ? 'ÉCHECS ' + ko : 'agent serveur : ' + ok + ' vérifications');
process.exit(ko ? 1 : 0);
