import { BASE } from './faux-supa.mjs';
let handler; const ENV = { SUPABASE_URL: 'https://x', SUPABASE_SERVICE_ROLE_KEY: 'srv', VOIX_CLE_GROQ: 'CLE-GROQ-SECRETE', VOIX_CLE_OPENAI: 'CLE-OPENAI-SECRETE' };
globalThis.Deno = { env: { get: k => ENV[k] }, serve: h => { handler = h; } };
const reseau = []; let panne = {};
// 23.91 — la réponse du modèle de langue (comprendre), et les modèles « retirés ».
let chat = { lignes: [] }, retires = [];
globalThis.fetch = async (u, i) => {
  const url = String(u); reseau.push({ url, i });
  const hote = new URL(url).host;
  if (panne[hote]) return new Response('{}', { status: panne[hote] });
  if (url.includes('/chat/completions')) {
    const m = JSON.parse(i.body).model;
    if (retires.includes(m)) return new Response('{"error":{"code":"model_decommissioned"}}', { status: 400 });
    return new Response(JSON.stringify({ choices: [{ message: { content: typeof chat === 'string' ? chat : JSON.stringify(chat) } }] }), { status: 200 });
  }
  if (hote === 'api.groq.com') return new Response(JSON.stringify({ text: ' deux Mützig et un Tangui ', duration: 2.4 }), { status: 200 });
  if (hote === 'api.openai.com') return new Response(JSON.stringify({ text: 'mille cinq cents' }), { status: 200 });
  return new Response('{}', { status: 404 });
};
await import('./index.ts');
let ok = 0, ko = 0; const t = (c, m) => { if (c) { ok++; console.log('✅', m); } else { ko++; console.log('❌', m); } };
const etat = async (corps, h = {}) => { const r = await handler(new Request('https://x/voix', { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify({ action: 'etat', ...corps }) })); return { s: r.status, j: await r.json() }; };
const dire = async (champs, h = {}, taille = 8000) => {
  const fd = new FormData(); for (const [k, v] of Object.entries(champs)) fd.append(k, v);
  fd.append('son', new Blob([new Uint8Array(taille)], { type: 'audio/webm' }), 'phrase.webm');
  const r = await handler(new Request('https://x/voix', { method: 'POST', headers: h, body: fd })); return { s: r.status, j: await r.json() };
};

// ── Qui a le droit ──
let r = await etat({ code: 'MARI0001', pin: '0000' });
t(r.s === 403 && r.j.motif === 'acces', 'un mauvais PIN : refusé');
r = await etat({ code: 'MARI0001', pin: '4321' });
t(r.s === 200 && r.j.ok && r.j.reste === 36000, `le PIN de l'équipe (un vendeur) : oui, 600 min ce mois (${r.j.reste} s)`);
r = await etat({ code: 'MARI0001' }, { authorization: 'Bearer aaa.bbb.ccc' });
t(r.j.ok, 'le patron connecté, sans PIN : oui (son compte possède la boutique)');
r = await etat({ code: 'SANS0001', pin: '9999' });
t(r.s === 200 && !r.j.ok && r.j.motif === 'abonnement', 'une boutique sans abonnement : « abonnement », pas une erreur');
r = await etat({ code: '64972 08757', pin: '1212' });
t(r.j.ok, 'un vrai code, avec son espace (« 64972 08757 ») : accepté');
r = await etat({ code: 'MARI0001<script>', pin: '4321' });
t(r.s === 403, 'un code bizarre ne va même pas jusqu\'à la base');
for (let i = 0; i < 8; i++) await etat({ code: 'MARI0001' });
t(!BASE.echecs.MARI0001, 'un téléphone sans PIN qui redemande ne bloque pas la boutique (aucun essai compté)');
for (let i = 0; i < 5; i++) await etat({ code: 'MARI0001', pin: '0' + i });
r = await etat({ code: 'MARI0001', pin: '4321' });
t(r.j.motif === 'bloque', 'cinq PIN faux de suite : la boutique est freinée, même avec le bon ensuite');
BASE.echecs.MARI0001 = 0;

// ── Transcrire ──
reseau.length = 0;
r = await dire({ code: 'MARI0001', pin: '4321', mots: JSON.stringify(['Mützig 65 cl', 'Eau Tangui', 'Tasty Tom']), duree: '3' });
const g = reseau.find(x => x.url.includes('api.groq.com'));
t(r.s === 200 && r.j.texte === 'deux Mützig et un Tangui' && r.j.fournisseur === 'groq', `la phrase revient en texte (« ${r.j.texte} », ${r.j.fournisseur})`);
t(!!g && g.i.headers.Authorization === 'Bearer CLE-GROQ-SECRETE', 'la clé part chez le fournisseur, depuis le serveur');
const fd = g && g.i.body; const prompt = fd && fd.get('prompt');
t(/Mützig 65 cl/.test(prompt) && /Tasty Tom/.test(prompt) && fd.get('language') === 'fr', `les articles de la boutique accompagnent la phrase (« ${String(prompt).slice(0, 70)}… »)`);
t(!JSON.stringify(r.j).includes('SECRETE'), 'la clé n\'est jamais renvoyée au téléphone');
t(BASE.usage.MARI0001 === 2.4, `la durée donnée par le fournisseur est comptée (${BASE.usage.MARI0001} s)`);

// Un mot de la liste ne peut pas casser l'invite.
r = await dire({ code: 'MARI0001', pin: '4321', mots: JSON.stringify(['a\u0000b<script>', ...Array.from({ length: 400 }, (_, i) => 'art' + i)]) });
const p2 = reseau.filter(x => x.url.includes('groq')).pop().i.body.get('prompt');
t(p2.length <= 800 && !/<script>|\u0000/.test(p2), `liste bornée et nettoyée (${p2.length} caractères)`);

// ── Secours, quota, limites ──
panne['api.groq.com'] = 500;
const avant = BASE.usage.MARI0001;
r = await dire({ code: 'MARI0001', pin: '4321', duree: '2' });
t(r.s === 200 && r.j.fournisseur === 'openai' && r.j.texte === 'mille cinq cents', 'Groq en panne : OpenAI prend le relais, la phrase passe quand même');
t(BASE.usage.MARI0001 - avant === 2, `sans durée du fournisseur : celle dite par le téléphone, bornée par la taille du son (${BASE.usage.MARI0001 - avant} s)`);
panne['api.openai.com'] = 503;
r = await dire({ code: 'MARI0001', pin: '4321' });
t(r.s === 502 && r.j.motif === 'service', 'tous les fournisseurs en panne : « service », le téléphone repassera au tactile');
panne = {};
r = await dire({ code: 'MARI0001', pin: '4321' }, {}, 600 * 1024);
t(r.s === 413, 'un son trop gros est refusé avant tout appel payant');
r = await dire({ code: 'SANS0001', pin: '9999' });
t(r.s === 402 && r.j.motif === 'abonnement', 'sans abonnement : rien n\'est envoyé chez le fournisseur (402)');
BASE.usage.MARI0001 = 36000;
r = await dire({ code: 'MARI0001', pin: '4321' });
t(r.s === 402 && r.j.motif === 'quota', 'les 600 minutes du mois sont passées : « quota »');
BASE.usage.MARI0001 = 0;

// ── Pas de clé : la voix payante n'est pas ouverte ──
delete ENV.VOIX_CLE_GROQ; delete ENV.VOIX_CLE_OPENAI;
r = await etat({ code: 'MARI0001', pin: '4321' });
t(!r.j.ok && r.j.motif === 'ferme', 'aucune clé configurée : « fermé », le téléphone garde la dictée gratuite');
ENV.VOIX_CLE_OPENAI = 'CLE-OPENAI-SECRETE'; ENV.VOIX_FOURNISSEUR = 'openai';
reseau.length = 0;
r = await dire({ code: 'MARI0001', pin: '4321' });
t(r.j.fournisseur === 'openai' && reseau.every(x => !x.url.includes('groq')), 'le fournisseur se change par un réglage serveur, sans toucher au code');
// ── La clé rangée en base (le patron ne pouvait pas poser un Secret) ──
delete ENV.VOIX_CLE_OPENAI; delete ENV.VOIX_FOURNISSEUR;
BASE.cles.push({ fournisseur: 'groq', cle: 'CLE-GROQ-EN-BASE' });
const _vrai = Date.now; Date.now = () => _vrai() + 6 * 60e3;   // la relecture des 5 minutes
reseau.length = 0;
r = await dire({ code: 'MARI0001', pin: '4321' });
const g2 = reseau.find(x => x.url.includes('api.groq.com'));
t(r.j.fournisseur === 'groq' && g2 && g2.i.headers.Authorization === 'Bearer CLE-GROQ-EN-BASE' && !JSON.stringify(r.j).includes('EN-BASE'), 'sans Secret, la clé rangée dans la table fermée sert, et ne revient jamais au téléphone');
Date.now = _vrai;

// ── 23.91 — comprendre : un morceau de phrase en lignes de panier ──
const CAT = [{ id: '40', nm: 'Mützig 65 cl' }, { id: '2', nm: 'Riz', m: 1 }, { id: '50', nm: 'Top', s: [{ id: '501', nm: 'Ananas' }, { id: '502', nm: 'Pamplemousse' }] }];
const comp = async (corps, h = {}) => { const r = await handler(new Request('https://x/voix', { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify({ action: 'comprendre', ...corps }) })); return { s: r.status, j: await r.json() }; };
r = await comp({ code: 'MARI0001', pin: '0000', texte: 'trois mutzig', articles: CAT });
t(r.s === 403, 'comprendre : un mauvais PIN est refusé, comme la transcription');
chat = { lignes: [{ id: '40', sorte: null, qte: 3 }, { id: '2', montant: 200 }, { id: '999', qte: 1 }, { id: '50', sorte: '777', qte: 2 }, { id: '50', sorte: '502', qte: 1e9 }], inconnus: ['sardine'] };
reseau.length = 0;
r = await comp({ code: 'MARI0001', pin: '4321', texte: 'mets-moi trois grosses mutzig et pour 200 de riz', articles: CAT });
const L = r.j.lignes || [];
t(r.s === 200 && L.length === 4 && L[0].id === '40' && L[0].qte === 3 && L[1].id === '2' && L[1].montant === 200, `« trois grosses mutzig et pour 200 de riz » : 3 Mützig, riz pour 200 (${JSON.stringify(L.slice(0, 2))})`);
t(!L.some(x => x.id === '999') && L[2].sorte === null && L[3].qte === null, 'un numéro hors catalogue est jeté, une sorte inconnue devient « à choisir », une quantité folle est effacée');
const ch = reseau.find(x => x.url.includes('/chat/completions')), envoi = ch ? JSON.parse(ch.i.body) : {};
t(ch && ch.i.headers.Authorization === 'Bearer CLE-GROQ-EN-BASE' && /40 \| Mützig 65 cl/.test(envoi.messages[1].content) && /502 Pamplemousse/.test(envoi.messages[1].content) && envoi.response_format.type === 'json_object', 'le modèle reçoit le catalogue de LA boutique (numéros et sortes), en réponse JSON obligatoire');
t(JSON.stringify(r.j.inconnus) === '["sardine"]' && !JSON.stringify(r.j).includes('EN-BASE'), 'ce qui n\'est pas au catalogue revient en « inconnus » ; la clé ne revient jamais');
// 24.58 — les modèles actuels : gpt-oss, réflexion courte (elle compte dans max_tokens).
t(envoi.model === 'openai/gpt-oss-120b' && envoi.reasoning_effort === 'low' && envoi.max_tokens >= 1500, `le modèle actuel de Groq (les Llama sont retirés), réflexion « low », place pour les lignes (${envoi.model}, ${envoi.reasoning_effort}, ${envoi.max_tokens})`);
retires = ['openai/gpt-oss-120b']; reseau.length = 0;
r = await comp({ code: 'MARI0001', pin: '4321', texte: 'deux mutzig', articles: CAT });
const mods = reseau.filter(x => x.url.includes('/chat/completions')).map(x => JSON.parse(x.i.body).model);
t(r.j.ok && mods.join(',') === 'openai/gpt-oss-120b,openai/gpt-oss-20b', `un modèle retiré par le fournisseur : le suivant prend le relais (${mods.join(' → ')})`);
retires = []; chat = 'pas du json {';
r = await comp({ code: 'MARI0001', pin: '4321', texte: 'deux mutzig', articles: CAT });
t(r.j.ok && r.j.lignes.length === 0, 'une réponse illisible du modèle : aucune ligne, jamais une erreur au comptoir');
r = await comp({ code: 'MARI0001', pin: '4321', texte: '', articles: CAT });
t(r.s === 400, 'une phrase vide ne part pas chez le fournisseur');
// ── 24.47 — la phrase entière : ajouter / enlever / remplacer, unités, contenants ──
const CAT2 = [{ id: '2', nm: '33 Export', c: { mot: 'casier', n: 12 } }, { id: '12', nm: 'Sucre', m: 1 }, { id: '7', nm: 'Pain' }, { id: '9', nm: 'Coca', c: { mot: 'casier<script>', n: 99999 } }];
chat = { lignes: [
  { id: '2', action: 'ajouter', qte: 1, contenant: true },
  { id: '12', action: 'ajouter', qte: 250, unite: 'g' },
  { id: '7', action: 'enlever', qte: 1 },
  { id: '9', action: 'remplacer', qte: 4, contenant: true },
  { id: '7', action: 'detruire', unite: 'tonne', qte: 2 },
] };
reseau.length = 0;
r = await comp({ code: 'MARI0001', pin: '4321', texte: 'un casier de 33, 250 grammes de sucre, enlève un pain, non pas trois coca quatre', articles: CAT2 });
const L2 = r.j.lignes || [];
t(L2[0] && L2[0].contenant === true && L2[0].qte === 1 && L2[0].action === 'ajouter', '« un casier de 33 » : contenant, 1 casier');
t(L2[1] && L2[1].unite === 'g' && L2[1].qte === 250, '« 250 grammes de sucre » : 250, unité g (le téléphone convertit en kg)');
t(L2[2] && L2[2].action === 'enlever' && L2[3] && L2[3].action === 'remplacer', '« enlève » → enlever ; « non pas trois, quatre » → remplacer');
t(L2[3] && L2[3].contenant === false, 'un contenant piégé (« casier<script> » de 99 999) n\'est pas cru : pas de contenant');
t(L2[4] && L2[4].action === 'ajouter' && L2[4].unite === null, 'une action ou une unité inventée retombe sur « ajouter », sans unité');
const env2 = JSON.parse(reseau.find(x => x.url.includes('/chat/completions')).i.body);
t(/2 \| 33 Export \(se vend aussi par casier de 12\)/.test(env2.messages[1].content) && !/<script>/.test(env2.messages[1].content), 'le modèle sait que la 33 se vend par casier de 12');
t(/remplacer/.test(env2.messages[0].content) && /enlever/.test(env2.messages[0].content), 'la consigne explique enlever et remplacer');
t(/oh pardon, deux kilos/.test(env2.messages[0].content) && /pin/.test(env2.messages[0].content), 'la consigne explique « oh pardon, deux kilos » et la voix basse (« pin » pour « pain »)');
// ── 24.51 — Claude Haiku comprend d'abord, Llama en secours ──
const CL = globalThis.__claude = { appels: [], clients: [], reponse: null, panne: null };
const repClaude = (o, stop = 'end_turn') => ({ id: 'msg_x', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: stop, content: [{ type: 'text', text: JSON.stringify(o) }] });
ENV.VOIX_CLE_ANTHROPIC = 'CLE-ANTHROPIC-SECRETE';
CL.reponse = repClaude({ lignes: [
  { id: '12', sorte: null, action: 'remplacer', qte: 2, unite: 'kg', contenant: false, montant: null },
  { id: '999', sorte: null, action: 'ajouter', qte: 1, unite: null, contenant: false, montant: null },
  { id: '2', sorte: null, action: 'ajouter', qte: 1, unite: null, contenant: true, montant: null },
], inconnus: ['mutzig'] });
reseau.length = 0;
r = await comp({ code: 'MARI0001', pin: '4321', texte: 'un kilo de sucre oh pardon deux kilos, un casier de 33 et une mutzig', articles: CAT2 });
const ap = CL.appels[0] || {}, cb = ap.corps || {};
t(r.s === 200 && r.j.modele === 'claude-haiku-5-5' && !reseau.some(x => x.url.includes('/chat/completions')), `avec sa clé, Claude Haiku comprend d'abord ; Llama n'est pas appelé (${r.j.modele})`);
t(cb.model === 'claude-haiku-5-5' && cb.output_config && cb.output_config.effort === 'low' && cb.output_config.format && cb.output_config.format.type === 'json_schema' && /lignes/.test(JSON.stringify(cb.output_config.format.schema)),
  'la requête : Claude Haiku 5.5, effort « low », réponse JSON imposée par un schéma');
t(/caisse d'une boutique/.test(cb.system) && /oh pardon, deux kilos/.test(cb.system) && /12 \| Sucre/.test(cb.messages[0].content) && /2 \| 33 Export \(se vend aussi par casier de 12\)/.test(cb.messages[0].content), 'la même consigne et le catalogue de LA boutique (avec ses contenants)');
t(ap.opts && ap.opts.timeout === 3500 && ap.opts.maxRetries === 0 && CL.clients.some(c => c.apiKey === 'CLE-ANTHROPIC-SECRETE' && c.maxRetries === 0), '3,5 s au plus, sans nouvel essai : le secours a encore le temps dans les 6 s du téléphone');
const L3 = r.j.lignes || [];
t(L3.length === 2 && L3[0].action === 'remplacer' && L3[0].qte === 2 && L3[0].unite === 'kg' && L3[1].contenant === true && !L3.some(x => x.id === '999'), `ses lignes sont revérifiées comme celles de Llama : un numéro hors catalogue est jeté (${JSON.stringify(L3)})`);
t(JSON.stringify(r.j.inconnus) === '["mutzig"]' && !JSON.stringify(r.j).includes('SECRETE'), 'ce qui n\'est pas au catalogue revient en « inconnus » ; la clé ne revient jamais au téléphone');
// Claude en panne, ou qui refuse, ou coupé : Llama prend le relais.
chat = { lignes: [{ id: '7', qte: 1 }], inconnus: [] };
for (const [lib, prep] of [['en panne (529)', () => { CL.panne = 529; }], ['qui refuse', () => { CL.panne = null; CL.reponse = repClaude({ lignes: [], inconnus: [] }, 'refusal'); }], ['coupé (max_tokens)', () => { CL.reponse = repClaude({ lignes: [], inconnus: [] }, 'max_tokens'); }]]) {
  prep(); reseau.length = 0;
  r = await comp({ code: 'MARI0001', pin: '4321', texte: 'un pain', articles: CAT2 });
  const ch2 = reseau.find(x => x.url.includes('/chat/completions'));
  t(r.s === 200 && r.j.lignes.length === 1 && r.j.lignes[0].id === '7' && ch2 && JSON.parse(ch2.i.body).model === 'openai/gpt-oss-120b', `Claude ${lib} : Groq prend le relais, la commande passe (${r.j.modele})`);
}
// Claude répond sans rien trouver : c'est une réponse, pas une panne.
CL.panne = null; CL.reponse = repClaude({ lignes: [], inconnus: ['truc'] }); reseau.length = 0;
r = await comp({ code: 'MARI0001', pin: '4321', texte: 'le truc', articles: CAT2 });
t(r.s === 200 && r.j.lignes.length === 0 && JSON.stringify(r.j.inconnus) === '["truc"]' && !reseau.some(x => x.url.includes('/chat/completions')), 'Claude répond « pas trouvé » : on le croit, Llama n\'est pas payé en plus');
// Claude seul (sans clé Groq) en panne : « service », le téléphone garde ce qu'il a compris.
const gq = ENV.VOIX_CLE_GROQ; delete ENV.VOIX_CLE_GROQ; BASE.cles.length = 0; Date.now = () => _vrai() + 20 * 60e3;
CL.panne = 500;
r = await comp({ code: 'MARI0001', pin: '4321', texte: 'un pain', articles: CAT2 });
t(r.s === 502 && r.j.motif === 'service', 'Claude seul, en panne : « service » (502), le téléphone garde ce qu\'il a compris');
// Aucune clé : fermé.
delete ENV.VOIX_CLE_ANTHROPIC; CL.panne = null;
r = await comp({ code: 'MARI0001', pin: '4321', texte: 'un pain', articles: CAT2 });
t(r.s === 503 && r.j.motif === 'ferme', 'ni clé Anthropic ni clé Groq : « fermé »');
Date.now = _vrai; if (gq) ENV.VOIX_CLE_GROQ = gq;
console.log(`voix : ${ok} ✅ · ${ko} ❌`);
process.exit(ko ? 1 : 0);
