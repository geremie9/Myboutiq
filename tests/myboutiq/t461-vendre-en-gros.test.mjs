// t461 — 25.33 : VENDRE EN GROS LES ARTICLES DÉJÀ LÀ.
// Le patron, le 27/12, sa capture : « Ce riz je n'arrive pas à le vendre en
// gros » — la barre ne proposait que « ½ kg · 2 kg · Autre ».
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t461');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();
d.articles.find(a => a.id === 2).um = 'kg';            // « Riz », au kilo, sans sac
const { ctx, p, errs } = await ouvrirCaisse(b, port, d, { tactile: true });
await p.setViewportSize({ width: 360, height: 720 });
// La barre, après la touche du riz
const barre = await p.evaluate(() => {
  viderPanier(); const a = DB.articles.find(x => x.id === 2);
  addPanier(a, 0); _toucheBarre = { pid: 2, vid: null }; _barreMaj(1, calcAPayer());
  const g = document.querySelector('#fbil .qct-gros');
  return { gros: g ? g.textContent : null, q: panier['2-0'], umSac: a.umSac || null };
});
t(!!barre.gros && /sac/.test(barre.gros), `la barre propose le sac (« ${barre.gros} »)`);
t(!barre.umSac, 'rien n\'est écrit sur l\'article avant sa réponse');
// La feuille s'ouvre déjà remplie ; il met le prix du sac et enregistre
const r = await p.evaluate(() => {
  grosBarre();
  const ouvert = document.getElementById('ov-pc').classList.contains('show'), n = _pc && _pc.n;
  _pc.px = 11000; pcEnregistrer();
  const a = DB.articles.find(x => x.id === 2), lots = ((_grosPanier['2-0'] || {}).lots || []).map(l => l.n);
  return { ouvert, n, q: panier['2-0'], lots, umSac: a.umSac, px: a.pxGros, du: calcAPayer() };
});
t(r.ouvert && r.n === 25, `« La pièce et le carton » s'ouvre avec le sac de 25 kg (${r.n})`);
t(r.umSac === 25 && r.px === 11000, `après « Enregistrer » : sac de 25 kg à 11 000 (${r.umSac}, ${r.px})`);
t(r.q === 25 && r.lots.join() === '25' && r.du === 11000, `le kilo posé devient le sac : 25 kg, un sac, ${r.du} à payer`);
// Le Stock : le bandeau, et « Je ne le vends pas en carton » ne le repropose plus
const st = await p.evaluate(() => {
  const avant = _grosListe().length;
  const sav = DB.articles.find(x => x.id === 3);           // Savon Azur : carton d'habitude
  ouvrirPieceCarton(3, null, { suite: 0, apres: () => {} }); pcPasDeCarton();
  return { avant, apres: _grosListe().length, flag: sav.gpGros, umSac: sav.umSac || null };
});
t(st.avant >= 1 && st.apres === st.avant - 1 && st.flag === false && !st.umSac, `« Je ne le vends pas en carton » : plus reproposé, rien d'autre écrit (${st.avant} → ${st.apres})`);
// Un vendeur ne voit pas la puce (c'est au patron de fixer le prix)
t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
