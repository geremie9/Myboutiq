// t367 — METTRE DE CÔTÉ (24.50).
// Le patron, le 28/11/2026 : « et si je dicte trois commandes avant de venir
// valider ? » — trois clients au comptoir ; puis « go fais mettre de côté ».
// Un panier se range sous un numéro et une couleur (il ne lit pas : « le
// bleu, le 1 »), la caisse est libre ; une pastille le reprend d'un geste et
// échange avec celui en cours. Rien n'est vendu, aucun stock n'est réservé.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t367');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();
const { p, errs } = await ouvrirCaisse(b, port, d);
const art = id => `DB.articles.find(a => a.id === ${id})`;
const etat = () => p.evaluate(() => {
  const bar = document.getElementById('cote-bar');
  return { panier: JSON.parse(JSON.stringify(panier)), total: calcTotal(), cote: coteListe().map(o => ({ num: o.num, tot: o.tot, cli: o.cli })),
    bar: !!bar && !bar.hidden && getComputedStyle(bar).display !== 'none', pastilles: bar ? Array.from(bar.querySelectorAll('.cote-pa')).map(x => x.textContent.replace(/\s/g, '')) : [],
    client: clientVente ? clientVente.nm : null, dit: _derniereRelecture || '' };
});
const ajoute = (id, n) => p.evaluate(([id, n]) => { const a = DB.articles.find(x => x.id === id); for (let i = 0; i < n; i++) addPanier(a, 0); }, [id, n]);
await p.evaluate(() => { viderPanier(); try { localStorage.removeItem('myboutiq_cote'); } catch (e) {} });

// ── Client 1 : 2 Riz, mis de côté par le bouton du panier ──
await ajoute(2, 2);
await p.evaluate(() => ouvrirPanier());
await p.click('#btn-cote');
let r = await etat();
t(!Object.keys(r.panier).length && r.cote.length === 1 && r.cote[0].num === 1 && r.cote[0].tot === 1200, `« Mettre de côté » : la caisse est libre, client 1 rangé avec son total (${JSON.stringify(r.cote)})`);
t(r.bar && r.pastilles.length === 1 && /^1/.test(r.pastilles[0]) && r.pastilles[0].includes('1') , `la caisse montre la pastille du client 1 (« ${r.pastilles.join(' | ')} »)`);
t(/Client 1 mis de côté/.test(r.dit), `il l'entend : « ${r.dit} »`);
// Rien n'est vendu, aucun stock n'est pris.
const stkRiz = await p.evaluate(() => getStk(DB.articles.find(a => a.id === 2)));
t(stkRiz === 40, `aucun stock réservé : le riz reste à ${stkRiz}`);

// ── Client 2 : 1 Nido, avec Awa comme cliente ──
await ajoute(5, 1);
await p.evaluate(() => { clientVente = DB.clients.find(c => c.id === 1); mettreDeCote(); });
r = await etat();
t(r.cote.length === 2 && r.cote[1].num === 2 && r.cote[1].cli === 1 && r.client === null, `client 2 rangé avec sa cliente (Awa), la caisse repart sans client (${JSON.stringify(r.cote)})`);

// ── Client 3 en cours : 3 Piment ; il reprend le client 1 → échange ──
await ajoute(7, 3);
await p.evaluate(() => ouvrirPanier());
await p.click('#pan-cote .cote-pa >> nth=0');
r = await etat();
t(r.panier['2-0'] === 2 && Object.keys(r.panier).length === 1 && r.total === 1200, `la pastille 1 reprend le client 1 : 2 Riz (${JSON.stringify(r.panier)})`);
t(r.cote.map(o => o.num).join(',') === '2,3' && r.cote.find(o => o.num === 3).tot === 300, `le panier en cours (3 Piment) part de côté sous le n°3, pas le 1 (${JSON.stringify(r.cote)})`);
t(/Client 1\. Total mille deux cents francs|Client 1\. Total 1\s?200/i.test(r.dit), `il entend le client et son total : « ${r.dit} »`);

// ── Encaisser le client 1 : une vente, le reste attend ──
const v = await p.evaluate(async () => {
  document.querySelectorAll('.ov').forEach(x => x.classList.remove('show'));
  procederPmt(); selPmntVente('especes'); document.getElementById('calc-recu').value = 2000; calcMonnaie(true);
  const n = DB.ventes.length; await encaisser(); return DB.ventes.length > n ? JSON.parse(JSON.stringify(DB.ventes[DB.ventes.length - 1])) : null;
});
await p.waitForTimeout(100);
r = await etat();
t(v && v.total === 1200 && v.lignes.length === 1, `le client 1 est encaissé seul (${v && v.total} F)`);
t(r.bar && r.pastilles.length === 2, `après la vente, la caisse montre les deux clients qui attendent (${r.pastilles.join(' | ')})`);

// ── La voix : « reprends le client deux », « mets ça de côté » ──
await p.evaluate(() => _voixTraiterTexte('reprends le client deux'));
r = await etat();
t(r.panier['5-0'] === 1 && r.client === 'Awa' && r.cote.map(o => o.num).join(',') === '3', `« reprends le client deux » : le Nido revient, avec Awa (${JSON.stringify(r.panier)}, ${r.client})`);
await p.evaluate(() => _voixTraiterTexte('mets ça de côté'));
r = await etat();
t(!Object.keys(r.panier).length && r.cote.map(o => o.num).join(',') === '2,3', `« mets ça de côté » : rangé de nouveau sous le n°2 (${JSON.stringify(r.cote)})`);

// ── Le téléphone redémarre : les clients attendent toujours ──
await p.reload(); await p.waitForTimeout(1500);
// (au banc, la porte du PIN est passée comme le fait ouvrirCaisse)
await p.evaluate(() => { supa = null; _suppressSync = true; role = 'patron'; lancerApp(); });
await p.waitForTimeout(600);
r = await etat();
t(r.cote.length === 2 && r.bar, `après un redémarrage, les deux paniers sont toujours de côté (${r.pastilles.join(' | ')})`);

// ── Garde-fous : un autre vendeur ne voit pas ces paniers ; douze heures au plus ──
const g = await p.evaluate(() => { const av = [role, nomVendeur]; role = 'vendeur'; nomVendeur = 'Junior'; const n = coteListe().length; role = av[0]; nomVendeur = av[1]; return n; });
t(g === 0, 'un vendeur ne voit pas les paniers de côté du patron');
const vieux = await p.evaluate(() => { const l = JSON.parse(localStorage.getItem('myboutiq_cote')); l[0].t = Date.now() - 13 * 3600e3; localStorage.setItem('myboutiq_cote', JSON.stringify(l)); return coteListe().length; });
t(vieux === 1, 'un panier de côté depuis plus de 12 heures est oublié (un oubli d\'hier, pas une vente)');
// Un article supprimé entre-temps ne ressuscite pas.
await p.evaluate(() => { localStorage.removeItem('myboutiq_cote'); viderPanier(); addPanier(DB.articles.find(a => a.id === 3), 0); addPanier(DB.articles.find(a => a.id === 4), 0); mettreDeCote(true); DB.articles = DB.articles.filter(a => a.id !== 3); });
await p.evaluate(() => reprendreCote(coteListe()[0].id));
r = await etat();
t(r.panier['4-0'] === 1 && !r.panier['3-0'], `un article supprimé entre-temps ne revient pas (${JSON.stringify(r.panier)})`);
// Six au plus.
const six = await p.evaluate(() => { viderPanier(); localStorage.removeItem('myboutiq_cote'); const a = DB.articles.find(x => x.id === 7); for (let i = 0; i < 7; i++) { addPanier(a, 0); mettreDeCote(true); } return { n: coteListe().length, reste: Object.keys(panier).length }; });
t(six.n === 6 && six.reste === 1, `six paniers de côté au plus ; le septième reste en caisse, rien n'est perdu (${JSON.stringify(six)})`);
// Un identifiant piégé ne passe pas dans la page.
const piege = await p.evaluate(() => { localStorage.setItem('myboutiq_cote', JSON.stringify([{ id: "x');alert(1);('", num: '<b>9</b>', c: String(DB.cfg.code), r: role, t: Date.now(), p: {}, tot: 'abc' }])); viderPanier(); majCote(); return document.getElementById('cote-bar').innerHTML; });
t(!/['"()<]b?>?|alert\(/.test(piege.replace(/<[^>]+>/g, m => /^<(\/?)(span|button|svg|path|circle|rect)\b/.test(m) ? '' : m)) && !/NaN/.test(piege), `une donnée piégée dans le téléphone ne s'injecte pas dans la page, et rien n'affiche « NaN »`);
t(!errs.length, `aucune erreur JavaScript (${errs.slice(0, 2).join(' / ')})`);
await b.close(); s.close();
fin();
