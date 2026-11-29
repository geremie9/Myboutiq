// t374 — 38 VRAIES PHOTOS DE PLUS, CHERCHÉES PAR CODE-BARRES (24.56).
// Le patron, le 29/11 : « Continue, utilise tous les outils. » Tout ce qui
// commence par 617 (fabriqué au Cameroun) et 9501100 (brasseries d'Afrique
// centrale et de l'Ouest) : Castel Beer, Booster, Spécial, bonbons Kola…
// ⚠️ « castel milk stout 65 cl » (écrit dans une boutique) prenait la Castel
// BLONDE : la 4e case de la table interdit la photo quand le nom dit « stout ».
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t374');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique(); d.cfg.facon = 'detail';
d.articles.push({ id: 63, nm: 'castel milk stout 65 cl', e: '🍺', cat: 'Boissons', px: 700, pa: 600, stk0: 24, al: 0, vd: 0 });
d.articles.push({ id: 64, nm: 'Castel 65 cl', e: '🍺', cat: 'Boissons', px: 650, pa: 550, stk0: 24, al: 0, vd: 0 });
const { ctx, p, errs } = await ouvrirCaisse(b, port, d);
await p.waitForTimeout(400);
const attendu = { 'Castel': 'biere-castel-65cl', 'Castel Beer 65 cl': 'biere-castel-65cl', 'Bière Castel': 'biere-castel-65cl',
  'Castel 33 cl': 'biere-castel-33cl', 'Booster': 'booster-whisky-cola', 'Booster Racines': 'booster-racines', 'Racines': 'booster-racines',
  'Spécial pamplemousse': 'special-pamplemousse', 'Spécial orange': 'special-orange-passion', 'Bonbon kola': 'bonbon-kola-oye',
  'Bonbons Kola rouge': 'bonbon-kola-rouge', 'Kola ginger': 'bonbon-kola-ginger', 'Big Gum': 'big-gum', 'Maggi poulet': 'maggi-poulet',
  'Maggi': 'cube-maggi', 'Maggi crevette': 'maggi-crevette', 'Sardines Belma': 'sardines-belma', 'Couscous Dari': 'couscous-dari',
  'Chill': 'chill-citron', 'Malta Tonic': 'malta-tonic', 'Malta': 'malta-guinness', 'Impérial Tonic': 'imperial-tonic',
  'Café Vital': 'cafe-vital', 'Eau Vitale': 'eau-vitale', 'Knorr': 'cube-knorr', 'Lait Ideal': 'lait-ideal', 'Candia': 'lait-candia',
  'Couscous Golden Penny': 'couscous-golden-penny', 'Spaghetti Golden Penny': 'spaghetti-golden-penny-500g',
  'Razzl': 'razzl-cola', 'Razzl orange': 'razzl-orange', 'Razzl limonade': 'razzl-limonade', 'Razzl grenadine': 'razzl-grenadine',
  'Spécial cocktail': 'special-cocktail', 'Spécial fruit rouge': 'special-fruit-rouge', 'KIQ': 'kiq', 'Tomate Neima': 'tomate-neima',
  'Café Terre Noire': 'cafe-terre-noire', 'Matinal': 'chocolat-matinal', 'Matinal super lacté': 'matinal-super-lacte',
  'Choco-Crok': 'choco-crok', 'Cube Benny': 'cube-benny', 'Eau Pafic': 'eau-pafic', 'Top orange': 'top-orange', 'Top ananas': 'top-ananas-1l',
  'Spaghetti Panzani': 'spaghetti-panzani', 'Mentos': 'mentos', 'Cube Jumbo': 'cube-jumbo', 'Savon Palmolive': 'savon-palmolive',
  'Jus Don Simon': 'jus-don-simon', 'Kadji Beer': 'biere-kadji-33cl', 'Bière Kadji 33 cl': 'biere-kadji-33cl' };
const sans = ['castel milk stout 65 cl', 'Castel Milk Stout', 'Kola', 'Noix de kola', 'Spécial', 'Couscous', 'Tonic', 'Bonbons', 'Sardine', 'Idéal', 'Prix idéal', 'Huile Neima', 'Neima', 'Top', 'Vin Don Simon', 'Jumbo'];
const m = await p.evaluate(n => { const r = {}; n.forEach(x => { r[x] = (_photoOff(x) || '').replace('/photos-off/', '').replace('.jpg', ''); }); return r; },
  Object.keys(attendu).concat(sans));
const rates = Object.keys(attendu).filter(n => m[n] !== attendu[n]);
t(rates.length === 0, `chaque marque a SA photo (Maggi, Malta et Vitale gardent les leurs)` + (rates.length ? ' — ratées : ' + rates.map(n => n + '→' + (m[n] || '∅')).join(', ') : ''));
// 24.59 — un nom sans marque peut avoir une photo d'OBJET COURANT (commun-…, Wikimedia) : jamais celle d'une marque.
t(sans.every(n => !m[n] || /^commun-/.test(m[n])), `la stout, la noix de kola et les noms sans marque n'ont pas de fausse photo : ${sans.map(n => n + '=' + (m[n] || '∅')).join(', ')}`);
const slugs = ['big-gum', 'biere-castel-33cl', 'biere-castel-65cl', 'bonbon-kola-ginger', 'bonbon-kola-oye', 'bonbon-kola-rouge', 'booster-whisky-cola',
  'cafe-vital', 'chill-citron', 'couscous-dari', 'imperial-tonic', 'maggi-poulet', 'malta-tonic', 'sardines-belma', 'special-orange-passion', 'special-pamplemousse',
  'couscous-golden-penny', 'cube-knorr', 'lait-candia', 'lait-ideal', 'cafe-terre-noire', 'choco-crok', 'cube-benny', 'eau-pafic',
  'kiq', 'matinal-super-lacte', 'razzl-grenadine', 'razzl-limonade', 'razzl-orange', 'special-cocktail', 'special-fruit-rouge', 'tomate-neima', 'top-orange',
  'cube-jumbo', 'jus-don-simon', 'mentos', 'savon-palmolive', 'spaghetti-panzani'];
const im = await p.evaluate(async (L) => { const r = []; for (const f of L) {
  const i = new Image(); i.src = '/photos-off/' + f + '.jpg'; await new Promise(z => { i.onload = z; i.onerror = z; setTimeout(z, 3000); }); r.push(i.naturalWidth + 'x' + i.naturalHeight); }
  const lic = await (await fetch('/photos-off/LICENCE.txt')).text();
  return { r, manque: L.filter(f => !new RegExp(f + '\\.jpg — https://world\\.openfoodfacts\\.org/product/\\d+').test(lic)) }; }, slugs);
t(im.r.every(x => x === '600x600'), `les 38 servies en 600×600` + (im.r.every(x => x === '600x600') ? '' : ' : ' + im.r.join(', ')));
t(im.manque.length === 0, `chacune listée dans LICENCE.txt avec son produit OFF` + (im.manque.length ? ' — manquent : ' + im.manque.join(', ') : ''));
const tu = await p.evaluate(async () => { appliquerPhotosCatalogue(DB.articles); renderProd(DB.articles);
  const g = id => (DB.articles.find(x => x.id === id) || {}).img || ''; return { stout: g(63), castel: g(64) }; });
t(tu.castel === '/photos-off/biere-castel-65cl.jpg' && tu.stout.indexOf('biere-castel') < 0,
  `dans la boutique : « Castel 65 cl » porte la Castel (${tu.castel}), la stout pas (${tu.stout || 'son dessin'})`);
t(errs.length === 0, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
