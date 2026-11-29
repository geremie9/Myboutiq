// t376 — LA DICTÉE CONTINUE, « QUELLE HUILE ? » À LA VOIX, ET RÉIMPRIMER UN REÇU (24.60).
// Le patron, le 29/11/2026 :
//  · « Écoute continue pour la dictée est très importante » — mesuré : la
//    dictée s'arrêtait à 0,9 s de silence ; « un pain… deux Mützig » dit avec
//    une pause s'arrêtait après le pain. Une tape sur « Parle » ouvre
//    maintenant une dictée qui reste ouverte tant qu'il parle.
//  · « Et même discuter, si je dis huile ? Quelles huiles ? Moi encore huile
//    locale 2 litres » — la caisse demande, se tait le temps de parler, puis
//    écoute SA réponse.
//  · « Une possibilité de réimprimer les reçus » — « 🧾 Reçu » sur chaque vente.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre, nombre } from './caisse.mjs';
const { t, fin } = compteur('t376');
const { s, port } = await serveur();
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream'] });
const URL_VOIX = 'https://bbncilovxzkcvlxvoqtg.supabase.co/functions/v1/voix';
const d = nouvelleBoutique();
d.articles.push({ id: 31, nm: 'Pain', e: '🥖', cat: 'Alimentation', px: 250, pa: 150, stk0: 50, al: 0, vd: 0 });
d.articles.push({ id: 40, nm: 'Mützig 65 cl', e: '', cat: 'Boissons', px: 750, pa: 620, stk0: 24, al: 0, vd: 0 });
// Sa boutique : UNE famille « Huile » à trois sortes (l'huile simple de l'exemple est retirée).
d.articles = d.articles.filter(a => a.id !== 4);
d.articles.push({ id: 60, nm: 'Huile', e: '', cat: 'Alimentation', px: 0, pa: 0, stk0: 0, al: 0, vd: 0,
  vr: [{ id: 601, nm: 'Mayor 1 L', px: 1500, pa: 1200, stk0: 20 }, { id: 602, nm: 'Locale 2 L', px: 2200, pa: 1800, stk0: 20 }, { id: 603, nm: 'Diamaor 1 L', px: 1600, pa: 1300, stk0: 20 }] });
const { ctx, p, errs } = await ouvrirCaisse(b, port, d);

// Le faux service : une file de réponses [texte, délai], et l'heure de chaque envoi.
let textes = [], envois = [];
await p.route(URL_VOIX, async r => {
  const ct = r.request().headers()['content-type'] || '';
  if (ct.includes('application/json')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, reste: 36000, lignes: [], inconnus: [] }) });
  const [txt, ms] = textes.shift() || ['', 10];
  envois.push({ t: Date.now(), txt });
  await new Promise(x => setTimeout(x, ms));
  return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, texte: txt }) });
});
await p.evaluate(() => {
  window._shopPin = '123456';
  // Le faux micro : chaque ouverture prend son « son » dans la file :
  // 'voix' (on parle de 0,2 à 0,9 s, puis silence), 'muet', 'bruit' (sans fin).
  window.__sons = []; window.__micros = [];
  navigator.mediaDevices.getUserMedia = async () => {
    const mode = window.__sons.shift() || 'muet'; window.__micros.push({ t: Date.now(), mode });
    const ac = new AudioContext(); await ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), dst = ac.createMediaStreamDestination();
    o.frequency.value = 300; g.gain.value = mode === 'bruit' ? 0.6 : 0; o.connect(g); g.connect(dst); o.start();
    if (mode === 'voix') { setTimeout(() => { g.gain.value = 0.6; }, 200); setTimeout(() => { g.gain.value = 0; }, 900); }
    return dst.stream;
  };
  // La voix du téléphone en parallèle (« voir instantanément ») : muette ici.
  window.SpeechRecognition = window.webkitSpeechRecognition = function () { this.start = () => {}; this.stop = () => {}; this.abort = () => {}; };
  // Ce que la caisse traite, dans l'ordre.
  window.__traite = []; const vrai = _voixTraiterTexte; window._voixTraiterTexte = function (q, o) { if (q) window.__traite.push(q); return vrai(q, o); };
  // Ce que la caisse dit à voix haute : une fausse synthèse qui « finit » vite.
  window.__dit = [];
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speaking: false, cancel() {}, getVoices: () => [], speak(u) { window.__dit.push(u.text); setTimeout(() => u.onend && u.onend(), 60); } } });
});
await p.evaluate(async () => { await voixProEtat(true); });
const preparer = (sons, tx) => { textes = tx.slice(); envois = []; return p.evaluate(sons => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); viderPanier(); window.__toasts = []; window.__sons = sons; window.__micros = []; window.__traite = []; window.__dit = []; }, sons); };
const finie = (ms = 25000) => p.waitForFunction(() => !_dicteeSuite.actif && !_vproRec && !document.getElementById('mic-pouce').classList.contains('ecoute'), null, { timeout: ms }).catch(() => {});
const etat = () => p.evaluate(() => ({ panier: JSON.parse(JSON.stringify(panier)), traite: window.__traite.slice(), micros: window.__micros.map(m => m.mode), tMicros: window.__micros.map(m => m.t), dit: window.__dit.slice(), toasts: window.__toasts.slice(), bouton: (document.getElementById('mic-pouce-t') || {}).textContent }));

// ── 1. Une tape, deux bouts de phrase avec une pause : les deux au panier ──
// Le premier bout répond LENTEMENT (3 s) : le second arrive avant lui au serveur.
await preparer(['voix', 'voix', 'muet'], [['un pain', 3000], ['deux Mützig', 50]]);
await p.evaluate(() => micPouce());
await p.waitForTimeout(300);
await finie();
let e = await etat();
t(e.panier['31-0'] === 1 && e.panier['40-0'] === 2, `« un pain… (pause) … deux Mützig » en une tape : les deux au panier (${JSON.stringify(e.panier)})`);
t(e.micros.join(',') === 'voix,voix,muet' && envois.length === 2, `le micro s'est rouvert seul après chaque bout (${e.micros.length} écoutes), le bout sans voix n'est pas envoyé (${envois.length} envois payants)`);
t(envois.length === 2 && e.tMicros[1] < envois[0].t + 3000, 'le micro écoutait déjà la suite pendant que le premier bout attendait le serveur (rien de perdu)');
t(e.traite.join(' | ') === 'un pain | deux Mützig', `traités dans l'ordre où il a parlé, même si le serveur répond dans le désordre (${e.traite.join(' | ')})`);
t(/Parle/.test(e.bouton), `le silence a fermé la dictée : le bouton redit « ${e.bouton} »`);

// ── 2. Il touche « Stop » : le dernier bout part, la dictée s'arrête ──
await preparer(['bruit', 'voix'], [['trois pains', 50]]);
await p.evaluate(() => micPouce());
await p.waitForTimeout(1200);
await p.evaluate(() => micPouce());   // Stop
await finie();
await p.waitForTimeout(400);
e = await etat();
t(e.panier['31-0'] === 3 && e.micros.length === 1 && envois.length === 1, `une tape sur Stop : « trois pains » part quand même, et le micro ne se rouvre pas (${e.micros.length} écoute)`);

// ── 3. Du bruit sans un mot : la dictée ne tourne pas 3 minutes ──
await preparer(['voix', 'voix', 'voix', 'voix'], [['un pain', 50], ['', 50]]);
await p.evaluate(() => micPouce());
await finie();
await p.waitForTimeout(300);
e = await etat();
t(e.panier['31-0'] === 1 && envois.length === 2 && e.micros.length <= 3, `un bout que le service rend vide ferme la dictée (${envois.length} envois, ${e.micros.length} écoutes)`);

// ── 4. « Deux huiles » → « Quelle sorte de Huile ? … » → « huile locale 2 litres » ──
await preparer(['voix', 'voix', 'voix', 'muet'], [['deux huiles', 50], ['huile locale 2 litres', 50]]);
await p.evaluate(() => micPouce());
await p.waitForFunction(() => window.__dit.some(x => /Quelle sorte/.test(x)), null, { timeout: 15000 }).catch(() => {});
const q4 = await p.evaluate(() => ({ dit: window.__dit.slice(), q: !!_voixQuestion, ouvert: !!document.querySelector('.vinline, .var-ouvert, #ov-var.show') || document.body.classList.contains('var-ouvert') }));
t(q4.dit.some(x => /Quelle sorte de Huile \? Mayor 1 litre, Locale 2 litres, ou Diamaor 1 litre \?/.test(x)), `la caisse demande à voix haute, avec les sortes : « ${q4.dit.filter(x => /Quelle/.test(x))[0]} »`);
// La dictée se tait le temps de la question (un instant « fermée ») : on attend la réponse.
await p.waitForFunction(() => window.__traite.length >= 2, null, { timeout: 15000 }).catch(() => {});
await finie(20000);
await p.waitForTimeout(500);
e = await etat();
t(e.panier['60-602'] === 2 && !e.panier['60-601'] && !e.panier['60-603'], `il répond « huile locale 2 litres » : les DEUX huiles locales vont au panier (${JSON.stringify(e.panier)})`);
t(envois.length === 2 && e.traite.join(' | ') === 'deux huiles | huile locale 2 litres', `le micro s'est tu pendant la question (rien envoyé de ce qu'elle disait), puis rouvert pour sa réponse (${e.traite.join(' | ')})`);
t(e.toasts.some(x => /🛒 2 Huile Locale 2 L/.test(x)), `la caisse montre ce qu'elle a mis (« ${e.toasts.filter(x => /🛒/.test(x))[0]} ») et le relit`);

// ── 5. « La troisième », « laisse », et la sorte touchée du doigt ──
const r5 = await p.evaluate(() => { viderPanier(); const h = DB.articles.find(a => a.id === 60);
  _dicteeSuite.parle = true; _voixPoserQuestion(h, 1); _voixTraiterTexte('la troisième'); const a = JSON.parse(JSON.stringify(panier));
  viderPanier(); _voixPoserQuestion(h, 1); _voixTraiterTexte('laisse'); const b2 = { q: _voixQuestion, n: Object.keys(panier).length };
  _voixPoserQuestion(h, 1); addPanier(h, h.vr[0]); const c = _voixQuestionOuverte();
  viderPanier(); _voixPoserQuestion(h, 3); _voixTraiterTexte('deux top et une sardine'); const d2 = { q: !!_voixQuestion, huile: Object.keys(panier).filter(k => k.startsWith('60-')).length };
  return { a, b2, c, d2 }; });
t(r5.a['60-603'] === 1, `« la troisième » : la Diamaor (${JSON.stringify(r5.a)})`);
t(r5.b2.q === null && r5.b2.n === 0, '« laisse » retire la question, rien n\'est ajouté');
t(r5.c === false, 'il a touché la sorte du doigt : la question est close, la caisse n\'écoute plus pour elle');
t(r5.d2.huile === 0, 'une autre commande (« deux top et une sardine ») n\'est pas prise pour la réponse');

// ── 6. La dictée du téléphone (sans voix payante) : bout après bout aussi ──
const r6 = await p.evaluate(async () => {
  document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); viderPanier(); window.__toasts = []; window.__traite = [];
  _vpro.ok = false; window.voixProEtat = () => Promise.resolve(false);
  const plan = ['un pain', 'deux Mützig', null]; let n = 0;
  window.SpeechRecognition = window.webkitSpeechRecognition = function () {
    const r = this, txt = plan[n++];
    this.start = () => setTimeout(() => {
      if (txt) { r.onresult && r.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: txt }, length: 1 }] }); setTimeout(() => r.onend && r.onend(), 20); }
      else { r.onerror && r.onerror({ error: 'no-speech' }); setTimeout(() => r.onend && r.onend(), 20); }
    }, 100);
    this.stop = () => {}; this.abort = () => {};
  };
  micPouce();
  for (let i = 0; i < 60 && (_dicteeSuite.actif || _srEnCours); i++) await new Promise(x => setTimeout(x, 100));
  await new Promise(x => setTimeout(x, 300));
  return { panier: JSON.parse(JSON.stringify(panier)), n, toasts: window.__toasts.slice(), bouton: document.getElementById('mic-pouce-t').textContent };
});
t(r6.panier['31-0'] === 1 && r6.panier['40-0'] === 2 && r6.n === 3, `sans voix payante, la dictée du téléphone enchaîne aussi (${r6.n} écoutes, ${JSON.stringify(r6.panier)})`);
t(!r6.toasts.some(x => x === '🎤') && /Parle/.test(r6.bouton), 'le silence de la fin n\'affiche pas d\'erreur, le bouton redevient « Parle »');

// ── 7. Réimprimer le reçu d'une vente passée ──
const v1 = (await vendre(p, { lignes: [[31, 2]], recu: 1000 })).v;
const v2 = (await vendre(p, { lignes: [[40, 1]] })).v;
const r7 = await p.evaluate((id1) => { ouvrirMesVentes(); const bt = [...document.querySelectorAll('#mv-lst button')].filter(x => /Reçu/.test(x.textContent));
  const le = bt.find(x => (x.getAttribute('onclick') || '').includes(id1)); if (le) le.click();
  const c = document.getElementById('recu-cont');
  return { n: bt.length, ouvert: document.getElementById('ov-recu').classList.contains('show'), meta: (c.querySelector('.recu-meta') || {}).innerText || '', det: (c.querySelector('.recu-det') || {}).textContent || '', tot: (c.querySelector('.recu-tt') || {}).innerText || '' }; }, v1.id);
t(r7.n >= 2 && r7.ouvert, `« Mes ventes » : un bouton « 🧾 Reçu » sur chaque vente (${r7.n}), il ouvre le reçu`);
t(r7.meta.includes(v1.num) && /COPIE/.test(r7.meta) && /2 × 250/.test(r7.det.replace(/\s/g, ' ')) && nombre(r7.tot) === v1.total, `c'est le reçu de CETTE vente (${r7.meta.replace(/\s+/g, ' ')}), marqué COPIE`);
const r7b = await p.evaluate(() => { let html = ''; const o = window.open; window.open = (u) => { if (typeof u === 'string' && u) { html = decodeURIComponent(u); return null; } return { document: { write: h => { html += h; }, close() {} }, print() {}, close() {}, closed: false }; };
  imprimerRecu(); const imp = html; html = ''; const c0 = navigator.canShare; navigator.canShare = undefined; partagerRecu(); navigator.canShare = c0; window.open = o; return { imp, wa: html }; });
t(/COPIE/.test(r7b.imp) && /\(copie\)/.test(r7b.wa), 'la copie s\'imprime « COPIE » et part sur WhatsApp « (copie) »');
const r7c = await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); ouvrirHistory(); return { n: [...document.querySelectorAll('#hist-list button')].filter(x => /Reçu/.test(x.textContent)).length, annulee: _boutonRecu({ id: 'x', annulee: true, lignes: [] }) }; });
t(r7c.n >= 2 && r7c.annulee === '', `l'Historique a aussi « 🧾 Reçu » (${r7c.n}) ; une vente annulée n'en a pas`);

// ── 8. Rien de trouvé : rien n'est écrit (sa capture du 29/11, 16:19 : la recherche
// pleine de « dei dei sisi fortunis semi semi semi c mn ») ──
const r8 = await p.evaluate(() => {
  [['Agrafeuse', 40], ['Reaktor', 300], ['Diamaor', 1350], ['Lait concentré', 400], ['Bière locale', 600], ['Sucre', 700], ['Sardines Delmonaco', 500], ['Bougie', 100], ['Allumettes', 25]]
    .forEach(([nm, px], i) => DB.articles.push({ id: 900 + i, nm, e: '', cat: 'Alimentation', px, pa: px - 10, stk0: 10, al: 0, vd: 0 }));
  const res = {};
  for (const [k, ph] of [['bruit', 'dei dei sisi fortunis semi semi semi c mn'], ['absent', 'deux tomates'], ['proche', 'un savon']]) {
    document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); viderPanier(); window.__toasts = [];
    const c = document.getElementById('src-c'); c.value = ''; _vpro.ok = false; _voixTraiterTexte(ph);
    res[k] = { q: c.value, toasts: window.__toasts.slice(), creer: /Créer/.test((document.getElementById('pgrid') || {}).innerText || ''), panier: Object.keys(panier).length };
  }
  return res; });
t(r8.bruit.q === '' && !r8.bruit.panier && r8.bruit.toasts.some(x => /Pas trouvé/.test(x)), `« dei dei sisi fortunis semi semi semi c mn » : rien n'est écrit, rien au panier, « ${r8.bruit.toasts.filter(x => /Pas trouvé/.test(x))[0]} »`);
t(r8.absent.q === '' && !r8.absent.creer && r8.absent.toasts.some(x => /Pas trouvé : .*tomate/.test(x)), 'un article qu\'il n\'a pas (« deux tomates ») : « Pas trouvé », jamais « Créer « tomates » »');
t(r8.proche.q === 'savon', `des articles lui ressemblent (« un savon », il en a deux) : la recherche les montre, il touche (« ${r8.proche.q} »)`);

t(errs.length === 0, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
