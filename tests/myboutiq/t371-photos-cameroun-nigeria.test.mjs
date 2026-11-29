// t371 — 25 VRAIES PHOTOS DE PLUS, TOUT LE CATALOGUE CAMEROUN ET NIGERIA (24.54),
// puis 8 de plus des pays voisins et des bases sœurs (24.55).
// Le patron, le 29/11 : « Continue à chercher des photos. » Au lieu de deviner
// des noms, on a parcouru tous les produits Cameroun (651) et Nigeria (1127)
// d'Open Food Facts : Matinal, Madiba, Razzl, World Cola, Bullet, Ndawara,
// Broli, Hollandia, Golden Morn, Mamador, Oléo…
// ⚠️ « Matinal chococam » allait au Mambo (même longueur, premier servi).
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t371');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique(); d.cfg.facon = 'detail';
d.articles.push({ id: 62, nm: 'bullet', e: '🥤', cat: 'Boissons', px: 300, pa: 250, stk0: 24, al: 0, vd: 0 });
const { ctx, p, errs } = await ouvrirCaisse(b, port, d);
await p.waitForTimeout(400);
const attendu = { 'Chocolat Matinal': 'chocolat-matinal', 'Matinal chococam': 'chocolat-matinal', 'Mambo': 'mambo-25g', 'Chococam': 'mambo-25g',
  'Eau Madiba 1,5L': 'eau-madiba', 'Razzl': 'razzl-cola', 'World Cola': 'world-cola', 'Coca Cola': 'coca-cola-1l', 'bullet': 'bullet',
  'Thé Ndawara': 'the-ndawara', 'Lait Broli': 'lait-broli', 'Tangui citron': 'tangui-citron', 'Eau Tangui citron': 'tangui-citron',
  'Eau Tangui': 'eau-tangui', 'Van Pur': 'van-pur', 'Kalups': 'the-kalups', 'Fearless': 'fearless', 'Mandavino': 'mandavino',
  'Huile Oléo': 'huile-oleo', 'Lait Lumière': 'lait-lumiere', 'Bambi Gold': 'bambi-gold', 'Extra Fresco': 'extra-fresco',
  'Huile Mamador': 'huile-mamador', 'Lait Hollandia': 'hollandia-evap', 'Hollandia yaourt': 'hollandia-yaourt', 'Golden Morn': 'golden-morn',
  'Beloxxi': 'beloxxi-cream-crackers', 'Bigi cola': 'bigi-cola', 'Bigi': 'bigi-orange', 'Viju': 'viju-chocolat', 'Cway': 'eau-cway',
  'Pure Bliss': 'pure-bliss',
  // 24.55 — balayage Côte d'Ivoire, Gabon, Congo, Sénégal et bases sœurs
  'xxl énergie': 'xxl-energy', 'Insecticide Rambo': 'insecticide-rambo', 'Insecticide Raid': 'insecticide-raid', 'Caro White': 'caro-white',
  'Booster': 'booster-whisky-cola', 'Booster Racines': 'booster-racines', 'Racines': 'booster-racines', 'Amstel Malt': 'amstel-malt', 'Khushi': 'khushi-jelly', 'Vaseline': 'vaseline-100ml',
  'Kojie San': 'savon-kojie-san', 'Maggi arôme': 'maggi-arome', 'Maggi': 'cube-maggi' };
const generiques = ['Cola', 'Huile', 'Lait', 'Thé', 'Eau minérale', 'Bougie lumière', 'Riz extra', 'Yaourt', 'Chocolat', 'Cream crackers', 'T-shirt XXL', 'Pantalon XXL'];
const m = await p.evaluate(n => { const r = {}; n.forEach(x => { r[x] = (_photoOff(x) || '').replace('/photos-off/', '').replace('.jpg', ''); }); return r; },
  Object.keys(attendu).concat(generiques));
const rates = Object.keys(attendu).filter(n => m[n] !== attendu[n]);
t(rates.length === 0, `chaque marque a SA photo (Mambo, Tangui, Bigi et Coca gardent les leurs)` + (rates.length ? ' — ratées : ' + rates.map(n => n + '→' + (m[n] || '∅')).join(', ') : ''));
// 24.59 — un nom sans marque peut avoir une photo d'OBJET COURANT (commun-…, Wikimedia) : jamais celle d'une marque.
t(generiques.every(n => !m[n] || /^commun-/.test(m[n])), `un nom sans marque garde son dessin : ${generiques.map(n => n + '=' + (m[n] || '∅')).join(', ')}`);
const slugs = ['bambi-gold', 'beloxxi-cream-crackers', 'bigi-cola', 'bullet', 'chocolat-matinal', 'eau-cway', 'eau-madiba', 'extra-fresco', 'fearless',
  'golden-morn', 'hollandia-evap', 'hollandia-yaourt', 'huile-mamador', 'huile-oleo', 'lait-broli', 'lait-lumiere', 'mandavino', 'pure-bliss',
  'razzl-cola', 'tangui-citron', 'the-kalups', 'the-ndawara', 'van-pur', 'viju-chocolat', 'world-cola'];
const soeurs = ['xxl-energy', 'insecticide-rambo', 'caro-white', 'booster-racines', 'amstel-malt', 'khushi-jelly', 'savon-kojie-san', 'maggi-arome'];
const im = await p.evaluate(async (L) => { const r = []; for (const f of L) {
  const i = new Image(); i.src = '/photos-off/' + f + '.jpg'; await new Promise(z => { i.onload = z; i.onerror = z; setTimeout(z, 3000); }); r.push(i.naturalWidth + 'x' + i.naturalHeight); }
  const lic = await (await fetch('/photos-off/LICENCE.txt')).text();
  return { r, manque: L.filter(f => !new RegExp(f + '\\.jpg — https://world\\.open(food|beauty)facts\\.org/product/\\d+').test(lic)) }; }, slugs.concat(soeurs));
t(im.r.every(x => x === '600x600'), `les 33 servies en 600×600` + (im.r.every(x => x === '600x600') ? '' : ' : ' + im.r.join(', ')));
t(im.manque.length === 0, `chacune listée dans LICENCE.txt avec son produit OFF` + (im.manque.length ? ' — manquent : ' + im.manque.join(', ') : ''));
const tu = await p.evaluate(async () => { appliquerPhotosCatalogue(DB.articles); renderProd(DB.articles);
  const a = DB.articles.find(x => x.id === 62); const i = document.querySelector('#pc-62 img');
  return { img: a && a.img, tuile: i ? i.getAttribute('src') : null }; });
// La tuile peut montrer la version détourée (blob:) de la même photo : c'est l'article qui dit laquelle.
t(tu.img === '/photos-off/bullet.jpg' && !!tu.tuile, `la tuile « bullet » (écrite telle quelle en boutique) porte sa vraie photo (${tu.img} → ${tu.tuile && tu.tuile.slice(0, 30)})`);
t(errs.length === 0, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
