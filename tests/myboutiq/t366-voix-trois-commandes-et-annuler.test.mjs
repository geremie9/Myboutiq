// t366 — TROIS COMMANDES DICTÉES AVANT DE VALIDER, ET « ANNULER CE QUE J'AI DIT » (24.49).
// Le patron, le 28/11/2026 : « est-ce une bonne idée que l'app mette ou
// retire instantanément les articles dans le panier pour attendre la
// validation ? », puis « go fais les trois, et si je dicte trois commandes
// avant de venir valider ? ». Le panier n'est pas la vente : il se remplit
// tout de suite, les lignes posées par la voix s'allument, et chaque phrase
// se défait d'un geste — la dernière d'abord — sans toucher à ce qu'il a
// tapé lui-même. Rien n'est vendu avant « Encaisser ».
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t366');
const { s, port } = await serveur();
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const URL_VOIX = 'https://bbncilovxzkcvlxvoqtg.supabase.co/functions/v1/voix';
const A = (id, nm, px, x) => Object.assign({ id, nm, e: '', cat: 'Divers', px, pa: 0, stk0: 100, al: 0, vd: 0, vr: [], rt: true }, x || {});
const d = nouvelleBoutique();
d.articles = [
  A(1, 'Sucrerie', 0, { vr: [{ id: 1, nm: 'Coca', px: 600, stk0: 50, qBase: 1 }, { id: 2, nm: 'Fanta', px: 600, stk0: 50, qBase: 1 }, { id: 3, nm: 'Sprite', px: 600, stk0: 50, qBase: 1 }] }),
  A(2, '33 Export', 700, { umSac: 12, umCont: 'casier', pxGros: 8000 }),
  A(3, 'Riz', 0, { um: 'kg', vr: [{ id: 1, nm: 'Parfumé', px: 600, stk0: 50, qBase: 1 }, { id: 2, nm: 'Ordinaire', px: 450, stk0: 50, qBase: 1 }] }),
  A(4, 'Huile', 1300, { um: 'L' }),
  A(5, 'Savon', 0, { vr: [{ id: 1, nm: 'Azur', px: 650, stk0: 50, qBase: 1 }, { id: 2, nm: 'Mont Claire', px: 600, stk0: 50, qBase: 1 }] }),
  A(6, 'Sardine', 350), A(7, 'Pain', 150), A(8, 'Œuf', 100), A(9, 'Pain chargé', 300, { stk0: 0, rec: [{ pid: 7, q: 1 }, { pid: 8, q: 2 }] }),
  A(10, 'Lait Nido', 3200), A(11, 'Cube Maggi', 25), A(12, 'Sucre', 700, { um: 'kg' }), A(13, 'Omo', 150, { umSac: 10, umCont: 'paquet' }), A(14, 'Piment', 100), A(15, 'Spaghetti', 650),
];
const { p, errs } = await ouvrirCaisse(b, port, d);
const dicte = q => p.evaluate(q => { window.__dit = []; _voixTraiterTexte(q); }, q);
const etat = () => p.evaluate(() => {
  const b = document.getElementById('pan-annul');
  return { panier: JSON.parse(JSON.stringify(panier)), total: calcTotal(), pile: _voixPile.length,
    bouton: !!b && !b.hidden && document.getElementById('ov-pan').classList.contains('show'), btxt: b ? b.textContent : '',
    voix: Array.from(document.querySelectorAll('#pan-lst .pit-voix .pinm')).map(x => x.textContent), dit: _derniereRelecture || '' };
});
await p.evaluate(() => { window.__dit = []; window.speechSynthesis.speak = u => window.__dit.push(u.text); window.speechSynthesis.cancel = () => {}; viderPanier(); });

// ── Trois commandes de suite : elles s'ajoutent au même panier ──
await dicte('un pain et un kilo de sucre');
let r = await etat();
t(r.panier['7-0'] === 1 && r.panier['12-0'] === 1 && r.bouton && /Annuler ce que j.ai dit/.test(r.btxt), `1re commande : au panier tout de suite, le bouton « Annuler ce que j'ai dit » est là (${JSON.stringify(r.panier)})`);
t(r.voix.length === 2, `les lignes posées par la voix s'allument (${r.voix.join(', ')})`);
await dicte('deux coca et trois sardines');
r = await etat();
t(r.panier['7-0'] === 1 && r.panier['12-0'] === 1 && r.panier['1-1'] === 2 && r.panier['6-0'] === 3, `2e commande : ajoutée, la 1re est toujours là (${JSON.stringify(r.panier)})`);
t(r.voix.length === 2 && r.voix.every(x => /Coca|Sardine/.test(x)), `seules les lignes de la 2e phrase s'allument (${r.voix.join(', ')})`);
t(/total/i.test(r.dit), `la relecture dit le total de tout le panier : « ${r.dit} »`);
// La 3e commande corrige la fin de la 2e : « oh pardon, deux sardines ».
await dicte('oh pardon deux sardines et un lait nido');
r = await etat();
t(r.panier['6-0'] === 2 && r.panier['10-0'] === 1 && r.panier['1-1'] === 2, `3e commande : « oh pardon, deux sardines » corrige la phrase d'avant (3 → 2), + 1 Nido (${JSON.stringify(r.panier)})`);
t(r.pile === 3 && /3/.test(r.btxt), `trois phrases à défaire, le bouton le montre (« ${r.btxt} »)`);

// ── Annuler : la dernière phrase d'abord ──
await p.click('#pan-annul');
r = await etat();
t(r.panier['6-0'] === 3 && !r.panier['10-0'] && r.panier['1-1'] === 2 && r.panier['7-0'] === 1, `1 appui : la 3e phrase est défaite (sardines 3 de nouveau, plus de Nido) → ${JSON.stringify(r.panier)}`);
t(/Annulé/.test(r.dit), `il l'entend : « ${r.dit} »`);
// Un « + » touché à la main reste, même sur une ligne dite.
await p.evaluate(() => chgQLot('7-0', 1));
await p.click('#pan-annul');
r = await etat();
t(!r.panier['1-1'] && !r.panier['6-0'] && r.panier['7-0'] === 2 && r.panier['12-0'] === 1, `2e appui : la 2e phrase est défaite ; le pain ajouté à la main reste (2) → ${JSON.stringify(r.panier)}`);
await p.click('#pan-annul');
r = await etat();
t(r.panier['7-0'] === 1 && !r.panier['12-0'] && r.pile === 0, `3e appui : la 1re phrase défaite, il ne reste que le pain tapé à la main → ${JSON.stringify(r.panier)}`);
t(!r.bouton, 'plus rien à défaire : le bouton disparaît');

// ── Trois commandes, puis Encaisser : une seule vente, le bon stock ──
await p.evaluate(() => viderPanier());
const stk0 = await p.evaluate(() => ({ pain: getStk(DB.articles.find(a => a.id === 7)), sucre: getStk(DB.articles.find(a => a.id === 12)), sard: getStk(DB.articles.find(a => a.id === 6)) }));
await dicte('un pain et un kilo de sucre oh pardon deux kilos');
await dicte('trois sardines');
await dicte('un casier de 33 export');
r = await etat();
t(r.panier['7-0'] === 1 && r.panier['12-0'] === 2 && r.panier['6-0'] === 3 && r.panier['2-0'] === 12 && r.total === 150 + 1400 + 1050 + 8000, `trois commandes au panier : 1 pain + 2 kg sucre + 3 sardines + 1 casier = ${r.total} F`);
const v = await p.evaluate(async () => {
  document.querySelectorAll('.ov').forEach(x => x.classList.remove('show'));
  procederPmt(); selPmntVente('especes');
  document.getElementById('calc-recu').value = Math.ceil(calcAPayer() / 1000) * 1000; calcMonnaie(true);
  const n = DB.ventes.length; await encaisser();
  return DB.ventes.length > n ? JSON.parse(JSON.stringify(DB.ventes[DB.ventes.length - 1])) : null;
});
t(v && v.total === 10600 && v.lignes.length === 4, `une seule vente encaissée, 4 lignes, ${v && v.total} F`);
const stk1 = await p.evaluate(() => ({ pain: getStk(DB.articles.find(a => a.id === 7)), sucre: getStk(DB.articles.find(a => a.id === 12)), sard: getStk(DB.articles.find(a => a.id === 6)) }));
t(stk0.pain - stk1.pain === 1 && Math.abs(stk0.sucre - stk1.sucre - 2) < 1e-9 && stk0.sard - stk1.sard === 3, `le stock baisse de ce qui a été vendu (pain −1, sucre −2 kg, sardines −3)`);
const apres = await p.evaluate(() => ({ pile: _voixPile.length, der: _voixDernierLigne }));
t(apres.pile === 0 && !apres.der, 'après la vente, plus rien à défaire : « Annuler » ne touchera jamais le client suivant');
// Le client suivant : « oh pardon » ne corrige pas la vente d'avant.
await dicte('oh pardon deux coca');
r = await etat();
t(r.panier['1-1'] === 2 && Object.keys(r.panier).length === 1, `client suivant : « oh pardon, deux coca » = 2 Coca, rien de la vente d'avant (${JSON.stringify(r.panier)})`);
t(!errs.length, `aucune erreur JavaScript (${errs.slice(0, 2).join(' / ')})`);
await b.close(); s.close();
fin();
