// t433 — L'INSCRIPTION PAR WHATSAPP (25.04, le patron : « faciliter les
// inscriptions à travers l'agent WhatsApp… en quelques clics, directement à
// partir de WhatsApp où il a reçu le lien » ; puis, après la critique :
// « je veux avancer » — la version minimale).
// 1. La vraie porte WhatsApp (whatsapp.js + inscription.js), de faux services :
//    un numéro SANS boutique écrit au numéro de MyBoutiQ → le nom, les prix
//    (tapés par le code, photo lue par offres.js), ✅ → un lien. Écrit par le
//    code : aucun appel à l'IA sauf la photo. Les plafonds, l'anti-doublon,
//    le filet, et un patron connu qui n'y entre JAMAIS.
// 2. La vraie caisse ouvre le lien : nom posé, numéro vérifié et verrouillé,
//    il choisit ses chiffres, ses prix arrivent (« vérifie les prix »), le
//    lien est brûlé, et la boutique porte d'où elle vient.
import { chromium, serveur, compteur, couperInternet } from './lib.mjs';
import { lireWebhook, traiterSur, MSG_FILET } from '../../supabase/functions/agent/whatsapp.js';
import { prixTapes, fusionner, MSG_INS, LECTURES_JOUR, LIENS_JOUR, CODE_INSCRIPTION } from '../../supabase/functions/agent/inscription.js';
import { politique } from '../../supabase/functions/agent/recharge.js';
const { t, fin } = compteur('t433');
const J = (x) => JSON.stringify(x);

// ── 0. Les petites pièces ──
const L = prixTapes('riz 600, savon à 250\nhuile 1 200; <b>pain</b> 150f, n\'importe quoi');
t(L.length === 4 && J(L.slice(0, 3).map(a => a.nom + ':' + a.prix)) === J(['Riz:600', 'Savon:250', 'Huile:1200']) && L[3].prix === 150 && !/[<>]/.test(L[3].nom),
  'les prix tapés lus par le code : « à » enlevé, « 1 200 » compris, balises neutralisées, le reste ignoré ' + J(L.map(a => a.nom + ':' + a.prix)));
// ⚠️ Dit en vocal, sans virgule : avant, UN article « Le riz 600 et le savon » à 250 F.
const V = prixTapes('le riz 600 et le savon c\'est 250');
t(J(V.map(a => a.nom + ':' + a.prix)) === J(['Riz:600', 'Savon:250']), '« le riz 600 et le savon c\'est 250 » (vocal) : DEUX articles, sans « le » ni « c\'est » ' + J(V.map(a => a.nom + ':' + a.prix)));
t(prixTapes('riz 600 savon 250').length === 0, 'deux prix collés sans séparateur : le code ne devine pas (la phrase part à l\'IA)');
const fu = fusionner([{ nom: 'Riz', prix: 600, sortes: [] }], [{ nom: 'riz', prix: 650 }, { nom: 'Lait "Nido"', prix: 1500 }]);
t(fu.length === 2 && fu[0].prix === 650 && fu[1].nom === 'Lait ″Nido″', 'une 2e page s\'AJOUTE, « riz 650 » CORRIGE le riz déjà lu (sans accent ni majuscule), les guillemets neutralisés');

// ── 1. La porte WhatsApp ──
const NUM_MB = '109876543210000';
const NOUVEAU = '237677123456', PATRON = '237699887766';
let nId = 0;
const evTexte = (de, body, id) => lireWebhook({ object: 'whatsapp_business_account', entry: [{ id: 'W', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: NUM_MB }, contacts: [{ profile: { name: 'Marie' }, wa_id: de }], messages: [{ from: de, id: id || 'wamid.' + (++nId), timestamp: '1', type: 'text', text: { body } }] } }] }] })[0];
const evMedia = (de, type) => lireWebhook({ object: 'whatsapp_business_account', entry: [{ id: 'W', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: NUM_MB }, contacts: [{ profile: { name: 'Marie' }, wa_id: de }], messages: [{ from: de, id: 'wamid.' + (++nId), timestamp: '1', type, [type]: { id: 'MEDIA' + nId, mime_type: type === 'image' ? 'image/jpeg' : 'audio/ogg' } }] } }] }] })[0];
function monde(o = {}) {
  const W = { envois: [], convs: {}, inscriptions: [], lectures: [], ia: 0, maint: 1796380000000, patrons: o.patrons || {} };
  W.S = {
    numero: async (id) => id === NUM_MB ? { role: 'myboutiq', code: null, jeton: 'JM' } : null,
    boutique: async () => null,
    boutiquesDuPatron: async (tel) => W.patrons[tel] || [],
    lireConv: async (c, tel, canal) => { if (o.casse) throw new Error('base injoignable'); return W.convs[c + '|' + tel + '|' + canal] ? JSON.parse(W.convs[c + '|' + tel + '|' + canal]) : null; },
    ecrireConv: async (c, tel, canal, cv) => { W.convs[c + '|' + tel + '|' + canal] = J(cv); },
    politique: async () => politique({}, { actif: true }, {}),
    compter: async () => {}, proposer: async () => {}, alerter: async () => {},
    envoyer: async (nid, j, m) => { W.envois.push(m); },
    telecharger: async (id) => ({ mime: 'image/jpeg', base64: 'AAAA', octets: 3, id }),
    transcrire: async () => o.transcription || '',
    repondre: async () => { W.ia++; return { texte: 'ok', actions: [], recus: [] }; },
    repondrePatron: async () => { W.ia++; return { texte: 'Tes ventes du jour : 12 000 F' }; },
    commandesEnAttente: async () => [], reservations: async () => ({}),
    cout: () => 0, maintenant: () => W.maint,
  };
  if (!o.sansInscription) {
    W.S.lirePrix = async (x) => { W.lectures.push(x); if (o.ferme) return { ferme: true }; return { articles: o.lus || [{ nom: 'riz', prix: 650, sortes: [] }, { nom: 'Lait Nido', prix: 1500, sortes: [] }] }; };
    W.S.creerInscription = async (x) => { W.inscriptions.push(x); return true; };
    W.S.baseSite = 'https://myboutiq.online';
  }
  return W;
}
const corps = (m) => m ? (m.text ? m.text.body : m.interactive ? m.interactive.body.text : '') : '';
const boutonsDe = (m) => m && m.interactive ? m.interactive.action.buttons.map(b => b.reply.title) : [];

let W = monde();
let r = await traiterSur(evTexte(NOUVEAU, 'Créer ma boutique'), W.S);
t(r.fait === 'ins-bienvenue' && /Je crée ta boutique en 1 minute/.test(corps(W.envois[0])) && /Comment s'appelle ta boutique/.test(corps(W.envois[0])) && W.ia === 0,
  'un numéro sans boutique écrit « Créer ma boutique » : « Je crée ta boutique en 1 minute… Comment s\'appelle ta boutique ? », sans IA');
r = await traiterSur(evTexte(NOUVEAU, 'Créer ma boutique'), W.S);
t(r.fait === 'ins-nom-redemande', 'la phrase du lien (ou un salut) n\'est jamais prise pour un nom');
r = await traiterSur(evTexte(NOUVEAU, 'Ets Marie <script>x</script>'), W.S);
let m = W.envois.at(-1);
t(r.fait === 'ins-nom' && /\*Ets Marie script x \/script\*|\*Ets Marie/.test(corps(m)) && !/[<>]/.test(corps(m)) && /photo de ton cahier de prix/.test(corps(m)) && /plus tard/.test(corps(m)),
  'le nom (balises neutralisées), puis « Envoie la photo de ton cahier de prix… ou écris… ou « plus tard » »');
const nRapide = W.lectures.length;
r = await traiterSur(evTexte(NOUVEAU, 'riz 600, savon 250, huile 1 200'), W.S);
m = W.envois.at(-1);
t(r.fait === 'ins-liste' && W.lectures.length === nRapide && /j'ai lu 3 articles/.test(corps(m)) && /Huile — 1 200 F/.test(corps(m)) && J(boutonsDe(m)) === J(['✅ C\'est bon', '✏️ Corriger']),
  'des prix tapés : lus par le CODE (aucun appel payant), la liste avec « ✅ C\'est bon / ✏️ Corriger »');
r = await traiterSur(evMedia(NOUVEAU, 'image'), W.S);
m = W.envois.at(-1);
t(r.fait === 'ins-liste' && W.lectures.length === 1 && W.lectures[0].image && W.lectures[0].image.type === 'image/jpeg' && /j'ai lu 4 articles/.test(corps(m)) && /Riz — 650 F/.test(corps(m)) && /Lait Nido — 1 500 F/.test(corps(m)),
  'une photo (2e page) : lue par l\'IA, AJOUTÉE à la liste, et « riz 650 » corrige le riz (4 articles)');
r = await traiterSur(evTexte(NOUVEAU, '✏️ Corriger'), W.S);
t(r.fait === 'ins-corriger' && /Écris le bon prix/.test(corps(W.envois.at(-1))), '« ✏️ Corriger » : « Écris le bon prix (riz 650), ou envoie une autre photo »');
r = await traiterSur(evTexte(NOUVEAU, 'savon 300'), W.S);
t(r.fait === 'ins-liste' && /Savon — 300 F/.test(corps(W.envois.at(-1))) && /4 articles/.test(corps(W.envois.at(-1))), '« savon 300 » corrige, la liste reste à 4');
r = await traiterSur(evTexte(NOUVEAU, '✅ C\'est bon'), W.S);
m = W.envois.at(-1);
const ins = W.inscriptions[0];
const jeton = (corps(m).match(/[?&]i=([0-9a-f]{32})\b/) || [])[1];
t(r.fait === 'ins-lien' && ins && ins.tel === NOUVEAU && ins.nom.startsWith('Ets Marie') && ins.articles.length === 4 && jeton && ins.jeton === jeton,
  '✅ : l\'inscription est gardée (son numéro WhatsApp, son nom, 4 articles) et le jeton du lien est le sien');
t(/https:\/\/myboutiq\.online\/index\.html\?entrer=nouveau&src=inscriptionwa&i=[0-9a-f]{32}/.test(corps(m)) && /choisis tes 6 chiffres secrets/.test(corps(m)) && /Rien à installer/.test(corps(m)) && /avec tes 4 articles/.test(corps(m)),
  'le lien : « Touche ce lien et choisis tes 6 chiffres secrets… avec tes 4 articles. Rien à installer »');
t(!/\b\d{4,6}\b/.test(corps(m).replace(/https:\S+/, '')), '⚠️ aucun code secret ne passe par WhatsApp');
r = await traiterSur(evTexte(NOUVEAU, 'bonjour ?'), W.S);
t(r.fait === 'ins-rappel-lien' && corps(W.envois.at(-1)).includes(jeton) && W.inscriptions.length === 1, 'il réécrit avant d\'avoir touché le lien : le MÊME lien lui est redonné (pas un nouveau)');
const nEnv = W.envois.length;
const ev1 = evTexte(NOUVEAU, 'riz 700', 'wamid.MEME');
await traiterSur(ev1, W.S); r = await traiterSur(ev1, W.S);
t(r.fait === 'doublon' && W.envois.length === nEnv + 1, 'Meta réessaie le même message : traité une seule fois');
t(W.ia === 0 && Object.keys(W.convs).every(k => k.startsWith(CODE_INSCRIPTION + '|')), 'tout le parcours : 0 appel au modèle de conversation, une seule conversation rangée sous « inscription »');

// « plus tard » : une boutique sans articles, tout de suite.
W = monde();
for (const x of ['Salut', 'Quincaillerie Bobo', 'plus tard']) r = await traiterSur(evTexte(NOUVEAU, x), W.S);
t(r.fait === 'ins-lien' && W.inscriptions[0].articles.length === 0 && /s'ouvre\./.test(corps(W.envois.at(-1))), '« plus tard » : le lien tout de suite, une boutique sans articles (il les mettra dans sa caisse)');

// Le vocal, pour qui n'écrit pas.
W = monde({ transcription: 'le riz 600 et le savon 250' });
for (const x of ['bonjour', 'Chez Tonton']) await traiterSur(evTexte(NOUVEAU, x), W.S);
r = await traiterSur(evMedia(NOUVEAU, 'audio'), W.S);
t(r.fait === 'ins-liste' && /j'ai lu 2 articles/.test(corps(W.envois.at(-1))) && /Riz — 600 F/.test(corps(W.envois.at(-1))) && W.lectures.length === 0, 'les prix dits en VOCAL : transcrits, puis lus par le code (Riz 600, Savon 250), sans IA');
W = monde();
for (const x of ['bonjour', 'Chez Tonton']) await traiterSur(evTexte(NOUVEAU, x), W.S);
r = await traiterSur(evTexte(NOUVEAU, 'riz 600 savon 250'), W.S);
t(r.fait === 'ins-liste' && W.lectures.length === 1 && W.lectures[0].texte === 'riz 600 savon 250' && !W.lectures[0].image, 'une phrase que le code ne sait pas découper part à l\'IA (texte seul)');
W = monde();
for (const x of ['bonjour', 'Chez Tonton']) await traiterSur(evTexte(NOUVEAU, x), W.S);
r = await traiterSur(evMedia(NOUVEAU, 'audio'), W.S);
t(r.fait === 'ins-vocal-illisible' && corps(W.envois.at(-1)) === MSG_INS.vocal, 'un vocal illisible : « Écris-le, s\'il te plaît », rien d\'autre');

// Les plafonds.
W = monde();
for (const x of ['bonjour', 'Ets Awa']) await traiterSur(evTexte(NOUVEAU, x), W.S);
for (let i = 0; i < LECTURES_JOUR + 1; i++) r = await traiterSur(evMedia(NOUVEAU, 'image'), W.S);
t(r.fait === 'ins-lectures-finies' && W.lectures.length === LECTURES_JOUR, LECTURES_JOUR + ' photos lues par jour et par numéro, pas une de plus (la ' + (LECTURES_JOUR + 1) + 'e : « écris tes prix »)');
W.maint += 25 * 3600e3;
r = await traiterSur(evMedia(NOUVEAU, 'image'), W.S);
t(r.fait === 'ins-liste' && W.lectures.length === LECTURES_JOUR + 1, 'le lendemain, le compteur repart');
W = monde({ ferme: true });
for (const x of ['bonjour', 'Ets Awa']) await traiterSur(evTexte(NOUVEAU, x), W.S);
r = await traiterSur(evMedia(NOUVEAU, 'image'), W.S);
t(r.fait === 'ins-ferme' && /Écris tes prix/.test(corps(W.envois.at(-1))), 'le plafond de TOUT LE MONDE atteint (ou pas de clé) : « écris tes prix » — jamais un silence');
W = monde();
for (let i = 0; i < LIENS_JOUR + 1; i++) for (const x of ['recommencer', 'Boutique ' + 'ABCD'[i], 'plus tard']) r = await traiterSur(evTexte(NOUVEAU, x), W.S);
t(r.fait === 'ins-liens-finis' && W.inscriptions.length === LIENS_JOUR, LIENS_JOUR + ' liens par jour et par numéro (le 4e : « utilise le dernier »)');

// Abandonnée plus de 48 h : on repart de zéro.
W = monde();
for (const x of ['bonjour', 'Ets Awa']) await traiterSur(evTexte(NOUVEAU, x), W.S);
W.maint += 49 * 3600e3;
r = await traiterSur(evTexte(NOUVEAU, 'Ets Awa'), W.S);
t(r.fait === 'ins-bienvenue', 'une inscription abandonnée plus de 48 h repart du début');

// Le patron CONNU n'y entre jamais : son assistant répond.
W = monde({ patrons: { [PATRON]: [{ code: 'CHIC0001', nom: 'Chic Akwa', db: { cfg: { nom: 'Chic Akwa', tel: PATRON }, articles: [] } }] } });
r = await traiterSur(evTexte(PATRON, 'Créer ma boutique'), W.S);
t(r.fait === 'patron' && W.inscriptions.length === 0 && /12 000 F/.test(corps(W.envois.at(-1))), 'un numéro qui a déjà une boutique : son assistant répond, aucune inscription');
// Sans les services d'inscription (ancien serveur) : l'ancien message.
W = monde({ sansInscription: true });
r = await traiterSur(evTexte(NOUVEAU, 'bonjour'), W.S);
t(r.fait === 'pas-de-boutique', 'sans les services d\'inscription : l\'ancien « ce numéro n\'est lié à aucune boutique »');
// Le filet : la base injoignable → jamais un silence.
W = monde({ casse: true });
r = await traiterSur(evTexte(NOUVEAU, 'bonjour'), W.S);
t(r.fait === 'filet' && corps(W.envois.at(-1)) === MSG_FILET.inscription, 'base injoignable : « Bien reçu… renvoie ton message dans une minute », jamais un silence');

// ── 2. La caisse ouvre le lien ──
const { s, port } = await serveur();
const b = await chromium.launch();
async function ouvrirLien(rep, jt = '0123456789abcdef0123456789abcdef') {
  const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, locale: 'fr-FR', timezoneId: 'Africa/Douala' });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
  const rpc = [];
  await couperInternet(p, port);
  await p.route('**/rest/v1/rpc/inscription_*', async (rt) => {
    const nom = rt.request().url().split('/').pop(); const c = JSON.parse(rt.request().postData() || '{}'); rpc.push({ nom, c, h: rt.request().headers() });
    await rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: J(nom === 'inscription_lire' ? rep : true) });
  });
  await p.goto(`http://127.0.0.1:${port}/index.html?entrer=nouveau&src=inscriptionwa&i=${jt}`); await p.waitForTimeout(2400);
  return { ctx, p, errs, rpc };
}
const ARTS = [{ nom: 'Riz', prix: 650, sortes: [] }, { nom: 'Savon <img src=x onerror=window.__x=1>', prix: 300, sortes: [] }];
let o = await ouvrirLien({ tel: NOUVEAU, nom: 'Ets Marie', articles: ARTS });
let e = await o.p.evaluate(() => ({ s5: document.getElementById('obs5').classList.contains('on'), nom: document.getElementById('ob-nom').value, tel: document.getElementById('ob-tel').value,
  ro: document.getElementById('ob-tel').readOnly, ap: document.getElementById('ob-tel-apercu').textContent, pays: (obPays && obPays.cc) || '', url: location.search }));
t(e.s5 && e.nom === 'Ets Marie' && e.tel === '+237677123456' && e.ro && /Numéro WhatsApp vérifié/.test(e.ap) && e.pays === '237',
  'le lien ouvre « Ta boutique » : son nom posé, son numéro WhatsApp VÉRIFIÉ et verrouillé, le Cameroun lu dans l\'indicatif');
t(o.rpc[0] && o.rpc[0].nom === 'inscription_lire' && o.rpc[0].c.p_jeton === '0123456789abcdef0123456789abcdef' && o.rpc[0].h.apikey && !/[?&]i=/.test(e.url),
  'le jeton est lu par inscription_lire (clé publique seulement), puis retiré de la barre d\'adresse');
await o.p.fill('#ob-pin', '135791'); await o.p.click('#ob5-btn');
for (let i = 0; i < 24; i++) { await o.p.waitForTimeout(250); if (await o.p.evaluate(() => document.getElementById('ov-express').classList.contains('show'))) break; }
e = await o.p.evaluate(() => ({ code: !!(DB && DB.cfg && DB.cfg.code), tel: DB.cfg.tel, nom: DB.cfg.nom, ori: DB.cfg.origine, exp: document.getElementById('ov-express').classList.contains('show'),
  liste: (_expListe || []).map(a => a.nm + ':' + a.px), x: window.__x, boutiques: (DB.boutiques || []).length }));
t(e.code && /677123456$/.test(String(e.tel).replace(/\D/g, '')) && e.nom === 'Ets Marie' && e.boutiques === 1, 'il tape ses 6 chiffres : la boutique naît, à SON numéro, avec SON nom (une seule boutique)');
t(e.exp && e.liste.length === 2 && e.liste[0] === 'Riz:650' && !/[<>]/.test(e.liste[1]) && e.x === undefined, '« vérifie les prix » s\'ouvre avec ses 2 articles (le nom piégé neutralisé, rien ne s\'exécute)');
t(e.ori && e.ori.s === 'inscriptionwa' && e.ori.wa === 1, 'la boutique porte d\'où elle vient : cfg.origine.s = « inscriptionwa », wa = 1');
await o.p.waitForTimeout(300);
t(o.rpc.some(x => x.nom === 'inscription_utiliser' && x.c.p_jeton === '0123456789abcdef0123456789abcdef'), 'le lien est BRÛLÉ après la création (inscription_utiliser) : un 2e téléphone ne recrée pas la boutique');
t(!o.errs.length, 'aucune erreur dans la page' + (o.errs.length ? ' : ' + o.errs[0] : ''));
await o.ctx.close();

o = await ouvrirLien(null);
e = await o.p.evaluate(() => ({ s5: document.getElementById('obs5').classList.contains('on'), ro: document.getElementById('ob-tel').readOnly, tel: document.getElementById('ob-tel').value, toast: (document.getElementById('toast') || {}).textContent || document.body.innerText }));
t(e.s5 && !e.ro && e.tel === '' && /déjà servi ou il a expiré/.test(e.toast), 'un lien expiré ou déjà servi : « écris recommencer », et l\'inscription normale reste ouverte');
await o.ctx.close();
o = await ouvrirLien({ tel: NOUVEAU, nom: 'X' }, 'PAS-UN-JETON');
t(o.rpc.length === 0, 'un faux jeton n\'est même pas envoyé au serveur');
await o.ctx.close();

await b.close(); s.close();
fin();
