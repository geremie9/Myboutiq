// t368 — LES MAINS LIBRES : « CAISSE, DEUX COCA ET UN PAIN » (24.51).
// Le patron, le 28/11/2026 : « et si on ne veut pas de temps en temps lancer
// la dictée, écoute continue sans cramer mes tokens ? » — puis « go
// construire ». L'écoute est celle du téléphone (gratuite) ; seule une phrase
// FINIE qui contient le mot d'appel va au panier ; rien ne part au serveur
// payant quand rien n'est compris ; il s'arrête seul.
// Le banc n'a pas de micro : une fausse reconnaissance (window.SpeechRecognition)
// laisse le test « prononcer » des résultats, finis ou provisoires.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t368');
const { s, port } = await serveur();
const b = await chromium.launch();
const URL_VOIX = 'https://bbncilovxzkcvlxvoqtg.supabase.co/functions/v1/voix';
const A = (id, nm, px, x) => Object.assign({ id, nm, e: '', cat: 'Divers', px, pa: 0, stk0: 100, al: 0, vd: 0, vr: [], rt: true }, x || {});
const d = nouvelleBoutique();
d.articles = [A(1, 'Coca', 600), A(7, 'Pain', 150), A(6, 'Sardine', 350), A(12, 'Sucre', 700, { um: 'kg' })];
const { p, errs } = await ouvrirCaisse(b, port, d);
let demandes = [];
await p.route(URL_VOIX, async rt => {
  const c = JSON.parse(rt.request().postData() || '{}');
  if (c.action === 'comprendre') { demandes.push(c); return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, lignes: [], inconnus: [] }) }); }
  return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, reste: 36000 }) });
});
// La fausse reconnaissance : chaque instance est gardée ; __dire(texte, fini) envoie un résultat.
await p.evaluate(async () => {
  window.__rec = [];
  class FauxSR { constructor() { this.continuous = false; this.interimResults = false; this.lance = 0; this.res = []; window.__rec.push(this); }
    start() { this.lance++; this.res = []; this.onstart && this.onstart(); } stop() { this.arrete = true; } abort() { this.arrete = true; } }
  window.SpeechRecognition = window.webkitSpeechRecognition = FauxSR;
  window.__dire = (txt, fini = true) => {
    const r = window.__rec[window.__rec.length - 1];
    const res = { isFinal: fini, 0: { transcript: txt }, length: 1 };
    if (fini) r.res.push(res); const tous = fini ? r.res : r.res.concat([res]);
    r.onresult && r.onresult({ resultIndex: fini ? r.res.length - 1 : r.res.length, results: tous });
  };
  window.__redire = () => { const r = window.__rec[window.__rec.length - 1]; r.onresult && r.onresult({ resultIndex: 0, results: r.res }); };
  window._shopPin = '123456'; await voixProEtat(true);
});
const etat = () => p.evaluate(() => {
  const bp = document.getElementById('mic-pouce');
  return { panier: JSON.parse(JSON.stringify(panier)), on: ecouteContinue, ml: _ec.mainsLibres, vert: bp.classList.contains('mainslibres'), mot: document.getElementById('mic-pouce-t').textContent,
    q: (document.getElementById('src-c') || {}).value || '', rec: window.__rec.length ? { cont: window.__rec[window.__rec.length - 1].continuous, local: window.__rec[window.__rec.length - 1].processLocally === true, lance: window.__rec[window.__rec.length - 1].lance } : null };
});
const attendre = ms => p.waitForTimeout(ms);

// ── Allumer : un appui long sur « Parle » ──
await p.evaluate(() => { viderPanier(); _vLoc = { etat: 'available', ts: Date.now() }; mainsLibres(); });
let r = await etat();
t(r.on && r.ml && r.vert && /Caisse/.test(r.mot) && r.rec.cont && r.rec.lance === 1, `mains libres allumé : le bouton est vert et dit « ${r.mot} », l'écoute continue a démarré`);
t(r.rec.local, 'la voix du téléphone qui sait (hors ligne, gratuite) est utilisée');

// ── Sans le mot d'appel : rien ──
await p.evaluate(() => __dire('deux coca et un pain'));
await attendre(150);
r = await etat();
t(!Object.keys(r.panier).length, 'une conversation sans « Caisse » (« deux coca et un pain ») ne touche pas au panier');

// ── Avec le mot d'appel : au panier ──
await p.evaluate(() => __dire('caisse deux coca et un pain', false));     // résultat provisoire
await attendre(150);
r = await etat();
t(!Object.keys(r.panier).length, 'pendant qu\'il parle encore (résultat provisoire), rien n\'est ajouté');
await p.evaluate(() => __dire('Caisse, deux coca et un pain'));
await attendre(200);
r = await etat();
t(r.panier['1-0'] === 2 && r.panier['7-0'] === 1, `la phrase finie « Caisse, deux coca et un pain » → 2 Coca + 1 Pain (${JSON.stringify(r.panier)})`);
await p.evaluate(() => __redire());
await attendre(150);
r = await etat();
t(r.panier['1-0'] === 2 && r.panier['7-0'] === 1, 'le même résultat relu par le téléphone n\'ajoute pas une deuxième fois');
t(r.on && r.ml && r.vert, 'il écoute toujours après la commande');

// ── « Caisse » seul, puis la commande ──
await p.evaluate(() => __dire('caisse'));
await p.evaluate(() => __dire('trois sardines'));
await attendre(200);
r = await etat();
t(r.panier['6-0'] === 3, `« Caisse » … puis « trois sardines » : la phrase suivante est la commande (${JSON.stringify(r.panier)})`);
await p.evaluate(() => { __dire('caisse'); _ec.arme = Date.now() - 7000; __dire('un kilo de sucre'); });
await attendre(150);
r = await etat();
t(!r.panier['12-0'], 'passé 6 s après « Caisse », une phrase sans mot d\'appel ne compte plus');
// La correction marche aussi : « Caisse, oh pardon deux sardines »
await p.evaluate(() => __dire('caisse oh pardon deux sardines'));
await attendre(200);
r = await etat();
t(r.panier['6-0'] === 2, `« Caisse, oh pardon deux sardines » corrige la commande d'avant (${r.panier['6-0']})`);

// ── Pas de jetons brûlés : rien de compris → rien au serveur, l'écran ne bouge pas ──
demandes = [];
await p.evaluate(() => __dire('elle a dit à la caisse que le machin était cher'));
await attendre(300);
r = await etat();
t(demandes.length === 0 && r.q === '', `« … à la caisse que le machin était cher » : rien de compris, aucun appel payant, la recherche n'est pas remplie (${demandes.length} appel)`);
// Quelque chose de compris + un mot inconnu : le serveur, six fois par minute au plus.
demandes = [];
for (let i = 0; i < 8; i++) { await p.evaluate(() => __dire('caisse un pain et le bidule')); await attendre(120); }
await attendre(300);
t(demandes.length === 6, `un mot inconnu à côté d'un article compris part au serveur, mais 6 fois par minute au plus (${demandes.length} sur 8)`);

// ── Une tape sur « Parle » l'arrête ──
await p.evaluate(() => micPouce());
r = await etat();
t(!r.on && !r.ml && !r.vert && /Parle/.test(r.mot), `une tape sur le bouton l'arrête ; il redit « ${r.mot} »`);
const nbRec = await p.evaluate(() => window.__rec.length);
t(nbRec >= 1 && !(await p.evaluate(() => !!_srEnCours)), 'la tape qui arrête ne lance pas une dictée en plus');

// ── Il s'arrête seul : 2 minutes sans « Caisse » (raccourci ici à 400 ms) ──
await p.evaluate(() => { _ML_SILENCE = 400; mainsLibres(); });
await attendre(700);
r = await etat();
t(!r.on && !r.vert, 'sans « Caisse » pendant le temps prévu, les mains libres s\'éteignent seules');
// … et chaque commande repousse l'arrêt.
await p.evaluate(() => { _ML_SILENCE = 500; mainsLibres(); });
await attendre(300); await p.evaluate(() => __dire('caisse un coca')); await attendre(300);
r = await etat();
t(r.on && r.ml, 'une commande repousse l\'arrêt');
await p.evaluate(() => arreterEcouteContinue(true));

// ── L'app en fond : on n'écoute plus le comptoir ──
await p.evaluate(() => { _ML_SILENCE = 120000; mainsLibres(); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
r = await etat();
t(!r.on && !r.ml, 'l\'app passe en fond (écran éteint, autre appli) : les mains libres s\'éteignent');
await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); });

// ── Sans réseau, la voix du téléphone continue ; l'ancienne écoute fait sa pause ──
await p.evaluate(() => { mainsLibres(); window.dispatchEvent(new Event('offline')); });
r = await p.evaluate(() => ({ on: ecouteContinue, pause: _ec.pause }));
t(r.on && !r.pause, 'hors réseau, les mains libres continuent (la voix est dans le téléphone)');
await p.evaluate(() => arreterEcouteContinue(true));

// ── L'ancienne écoute continue (appui long sur le petit micro) ne prend aucune commande ──
await p.evaluate(() => { viderPanier(); toggleEcouteContinue(); __dire('caisse deux coca'); });
await attendre(200);
r = await etat();
t(r.on && !r.ml && !Object.keys(r.panier).length && !r.vert, 'l\'écoute continue d\'avant (mettre en avant) ne met rien au panier, même avec « Caisse »');
await p.evaluate(() => arreterEcouteContinue(true));
// ── Réservé aux administrateurs tant que la dictée est en test ──
const nonAdmin = await p.evaluate(() => { localStorage.setItem('mb_admin', '0'); mainsLibres(); const on = ecouteContinue; localStorage.setItem('mb_admin', '1'); return on; });
t(!nonAdmin, 'hors administrateur, les mains libres ne s\'allument pas (la dictée est encore en test)');
t(!errs.length, `aucune erreur JavaScript (${errs.slice(0, 2).join(' / ')})`);
await b.close(); s.close();
fin();
