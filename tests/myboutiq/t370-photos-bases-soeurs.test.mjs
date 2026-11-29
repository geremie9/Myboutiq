// t370 — 14 VRAIES PHOTOS DE PLUS, AUSSI DES BASES SŒURS D'OFF (24.53).
// Le patron, le 28/11 : « Utilise toutes tes ressources pour avoir toutes ces
// photos. » Cherchées aussi dans Open Beauty Facts (hygiène) et Open Products
// Facts (ménage), même projet, même licence : Maggi en cubes (« cube maggi »
// est écrit dans 19 boutiques), Maggi Star, Gino, Raid, Semovita, Bigi, Cabin,
// Ajinomoto, Lux, Dettol, Madar, Molfix, Omo, Close-Up.
// ⚠️ Avant, « maggie » seul menait au bouillon CREVETTE : il mène au cube.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t370');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique(); d.cfg.facon = 'detail';
d.articles.push({ id: 61, nm: 'cube maggi', e: '🧂', cat: 'Alimentation', px: 25, pa: 20, stk0: 100, al: 0, vd: 0 });
const { ctx, p, errs } = await ouvrirCaisse(b, port, d);
await p.waitForTimeout(400);
const attendu = { 'cube maggi': 'cube-maggi', 'Maggi': 'cube-maggi', 'maggie': 'cube-maggi', 'Maggi tablette': 'cube-maggi',
  'Maggi crevette': 'maggi-crevette', 'Maggi Star': 'maggi-star', 'Tomate Gino': 'tomate-gino', 'Insecticide Raid': 'insecticide-raid',
  'Semoule Golden Penny': 'semovita-golden-penny-1kg', 'Spaghetti Golden Penny': 'spaghetti-golden-penny-500g', 'Bigi': 'bigi-orange',
  'Biscuits Cabin': 'biscuits-cabin', 'Ajinomoto': 'ajinomoto', 'Savon Lux': 'savon-lux', 'Savon Dettol': 'savon-dettol',
  'Détergent Madar': 'lessive-madar', 'Couches Molfix': 'couches-molfix', 'Détergent Omo': 'lessive-omo',
  'Dentifrice Close-Up': 'dentifrice-close-up', 'Djino': 'djino-orange', 'Tomate Tasty Tom': 'tomate-tasty-tom' };
const generiques = ['Savon', 'Détergent', 'Insecticide', 'Tomate', 'Couches', 'Biscuits', 'Dentifrice', 'Semoule', 'Cube', 'Savon Azur'];
const m = await p.evaluate(n => { const r = {}; n.forEach(x => { r[x] = (_photoOff(x) || '').replace('/photos-off/', '').replace('.jpg', ''); }); return r; },
  Object.keys(attendu).concat(generiques));
const rates = Object.keys(attendu).filter(n => m[n] !== attendu[n]);
t(rates.length === 0, `chaque marque a SA photo (Maggi crevette et Maggi Star gardent les leurs, Djino reste la boisson)` + (rates.length ? ' — ratées : ' + rates.map(n => n + '→' + (m[n] || '∅')).join(', ') : ''));
// 24.59 — un nom sans marque peut avoir une photo d'OBJET COURANT (commun-…, Wikimedia) : jamais celle d'une marque.
t(generiques.every(n => !m[n] || /^commun-/.test(m[n])), `un nom sans marque garde son dessin : ${generiques.map(n => n + '=' + (m[n] || '∅')).join(', ')}`);
const im = await p.evaluate(async () => { const r = []; for (const f of ['cube-maggi', 'savon-dettol', 'lessive-madar']) {
  const i = new Image(); i.src = '/photos-off/' + f + '.jpg'; await new Promise(z => { i.onload = z; i.onerror = z; setTimeout(z, 3000); }); r.push(i.naturalWidth + 'x' + i.naturalHeight); }
  const lic = await (await fetch('/photos-off/LICENCE.txt')).text();
  const cr = (document.getElementById('st-credits') || {}).textContent || '';
  return { r, cr, lic: /cube-maggi\.jpg — https:\/\/world\.openfoodfacts\.org\/product\/6171100031622/.test(lic)
    && /savon-dettol\.jpg — https:\/\/world\.openbeautyfacts\.org\/product\/50158980/.test(lic)
    && /lessive-madar\.jpg — https:\/\/world\.openproductsfacts\.org\/product\/6210290111292/.test(lic) }; });
t(im.r.every(x => x === '600x600') && im.lic, `servies en 600×600 (${im.r.join(', ')}), chacune listée dans LICENCE.txt avec SA base`);
t(/Open Beauty Facts/.test(im.cr) && /Open Products Facts/.test(im.cr) && /CC BY-SA 3\.0/.test(im.cr), `Réglages crédite les trois bases : « ${im.cr.trim()} »`);
const tu = await p.evaluate(async () => { appliquerPhotosCatalogue(DB.articles); renderProd(DB.articles);
  const i = document.querySelector('#pc-61 img'); return i ? i.getAttribute('src') : null; });
t(tu === '/photos-off/cube-maggi.jpg', `la tuile « cube maggi » montre sa vraie photo (${tu})`);
t(errs.length === 0, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
