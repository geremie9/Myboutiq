// t378 — LES NOMS SANS MARQUE ONT UNE PHOTO D'OBJET COURANT (24.59).
// Le patron, le 29/11 : « Sans marque mais tu peux trouver leur photo sur le
// web », puis « continue jusqu'à avoir 100 % des photos dans le serveur ».
// Sur le serveur, les noms les plus fréquents sans photo étaient génériques :
// bougie (27), allumettes, lessive, savon, pain, riz, sucre, sardine… Photos
// libres de Wikimedia Commons, auteur et licence notés une à une.
// ⚠️ La marque passe TOUJOURS devant ; un nom générique n'a la photo commune
// que s'il est écrit seul (« Savon Azur » attend Azur, pas un savon quelconque).
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t378');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique(); d.cfg.facon = 'detail';
d.articles.push({ id: 66, nm: 'bougie', e: '🕯️', cat: 'Maison', px: 50, pa: 40, stk0: 100, al: 0, vd: 0 });
const { ctx, p, errs } = await ouvrirCaisse(b, port, d);
await p.waitForTimeout(400);
const attendu = { 'bougie': 'commun-bougie', 'Bougies': 'commun-bougie', 'allumettes': 'commun-allumettes', 'lessive': 'commun-lessive',
  'Détergent': 'commun-lessive', 'savon': 'commun-savon', 'pain': 'commun-pain', 'Pain baguette': 'commun-pain', 'lait concentré': 'commun-lait-concentre',
  'huile': 'commun-huile', 'Huile de palme': 'commun-huile', 'jus': 'commun-jus', 'Jus de fruit': 'commun-jus', 'pile': 'commun-piles',
  'biscuits': 'commun-biscuits', 'eau de javel': 'commun-javel', 'spaghetti': 'commun-spaghetti', 'cube': 'commun-cube',
  'Huile Mayor': 'huile-mayor-1l', 'Cube Maggi': 'cube-maggi', 'Jus Chivita': 'jus-chivita-1l', 'Piles Duracell': 'piles-duracell-aa', 'Spaghetti Panzani': 'spaghetti-panzani',
  'bière': 'commun-biere', 'Bière locale': 'commun-biere', 'canette': 'commun-canette', 'lait': 'commun-lait', 'yaourt': 'commun-yaourt',
  'Crédit tél.': 'commun-credit', 'bonbons': 'commun-bonbons', 'Lait Nido': 'lait-nido-sachet', 'Bière Castel': 'biere-castel-65cl', 'Bonbon kola': 'bonbon-kola-oye',
  'eau minérale': 'commun-eau', 'Eau Tangui': 'eau-tangui', 'sucrerie': 'commun-sucrerie', 'chargeur': 'commun-chargeur', 'sandales': 'commun-sandales',
  'Tapettes': 'commun-sandales', 'T-shirt': 'commun-t-shirt',
  'vin': 'commun-vin', 'Vin rouge': 'commun-vin', "sachet d'eau": 'commun-sachet-eau', 'Spirale': 'commun-spirale', 'balai': 'commun-balai', 'Mandavino': 'mandavino',
  'farine (kg)': 'commun-farine', 'Farine de blé 1 kg': 'commun-farine', 'ampoule': 'commun-ampoule', 'torche': 'commun-torche', 'Lampe torche': 'commun-torche', 'briquet': 'commun-briquet', 'seau': 'commun-seau',
  'chemise': 'commun-chemise', 'casquette': 'commun-casquette', 'lunettes': 'commun-lunettes', 'écouteurs': 'commun-ecouteurs', 'câble usb': 'commun-cable-usb',
  'corde à linge': 'commun-corde-linge', 'bijoux': 'commun-bijoux', 'pagne': 'commun-pagne', 'Pagne wax': 'commun-pagne',
  'cuvette': 'commun-cuvette', 'chaussures': 'commun-chaussures', 'short': 'commun-short', 'rallonge': 'commun-rallonge', 'Multiprise': 'commun-rallonge', 'gari': 'commun-gari',
  'éponge': 'commun-eponge', 'sachets plastique': 'commun-sachets-plastique', 'tequila': 'commun-tequila', "sachet d'eau": 'commun-sachet-eau',
  'sac': 'commun-sac', 'Sac à main': 'commun-sac', 'lampe rechargeable': 'commun-lampe-rechargeable', 'sac plastique': 'commun-sachets-plastique',
  'chaussettes': 'commun-chaussettes', 'Paire de chaussettes': 'commun-chaussettes', 'robe': 'commun-robe', 'riz de ndop': 'commun-riz',
  'Veste': 'commun-veste', 'Blouson': 'commun-blouson', 'Pantalon': 'commun-pantalon', 'Foulard': 'commun-foulard', 'Carte mémoire 32 Go': 'commun-carte-memoire', 'Insecticide': 'commun-insecticide', 'Insecticide Rambo 300 ml': 'insecticide-rambo',
  'Chocolat en poudre sachet': 'commun-chocolat-poudre', 'Clé USB 16 Go': 'commun-cle-usb', 'photocopie': 'commun-photocopie',
  'sardine': 'commun-sardines', 'Sardines': 'commun-sardines', 'sucre (kg)': 'commun-sucre', 'Sucre': 'commun-sucre', 'riz (kg)': 'commun-riz', 'Riz': 'commun-riz',
  // la marque d'abord
  'Lessive Omo': 'lessive-omo', 'Savon Lux': 'savon-lux', 'Riz Bijou': 'riz-bijou', 'Sucre Dangote': 'sucre-dangote-500g', 'Sardines Titus': 'sardines-titus-125g',
  'Riz Yagoua': 'riz-yagoua', '33 Export': 'biere-33-export', 'bière 33 export 33 cl': 'biere-33-export', 'Harp': 'biere-harp', 'Isenbeck': 'biere-isenbeck',
  'Jus planète': 'planet-orange', 'Planet pomme': 'planet-pomme', 'Super Chips': 'quick-chips' };
const sans = ['Savon Azur', 'Huile d\'arachide', 'Diq', 'Câble électrique', 'Bijou'];
const m = await p.evaluate(n => { const r = {}; n.forEach(x => { r[x] = (_photoOff(x) || '').replace('/photos-off/', '').replace('.jpg', ''); }); return r; },
  Object.keys(attendu).concat(sans));
const rates = Object.keys(attendu).filter(n => m[n] !== attendu[n]);
t(rates.length === 0, `objets courants seuls, marques devant` + (rates.length ? ' — ratées : ' + rates.map(n => n + '→' + (m[n] || '∅')).join(', ') : ''));
t(sans.every(n => !m[n]), `pas de photo quelconque pour ${sans.map(n => n + '=' + (m[n] || '∅')).join(', ')}`);
// ⚠️ « sac » seul a la photo du sac de cuir : un sac de riz, de charbon ou de ciment ne doit pas la prendre.
const sacs = await p.evaluate(n => n.map(x => (_photoOff(x) || '').replace('/photos-off/', '').replace('.jpg', '')), ['Sac de riz 25 kg', 'sac de charbon', 'Sac ciment']);
t(sacs.every(x => x !== 'commun-sac'), `un sac de riz, de charbon, de ciment n'a pas la photo du sac à main (${sacs.map(x => x || '∅').join(', ')})`);
const communs = ['commun-chocolat-poudre', 'commun-cle-usb', 'commun-photocopie', 'commun-veste', 'commun-blouson', 'commun-pantalon', 'commun-foulard', 'commun-carte-memoire', 'commun-insecticide', 'commun-chaussettes', 'commun-robe', 'commun-sac', 'commun-lampe-rechargeable', 'commun-eponge', 'commun-sachets-plastique', 'commun-tequila', 'commun-cuvette', 'commun-chaussures', 'commun-short', 'commun-rallonge', 'commun-gari', 'commun-chemise', 'commun-casquette', 'commun-lunettes', 'commun-ecouteurs', 'commun-cable-usb', 'commun-corde-linge', 'commun-bijoux', 'commun-pagne', 'commun-ampoule', 'commun-briquet', 'commun-farine', 'commun-seau', 'commun-torche', 'commun-balai', 'commun-sachet-eau', 'commun-spirale', 'commun-vin', 'commun-chargeur', 'commun-eau', 'commun-sandales', 'commun-sucrerie', 'commun-t-shirt', 'commun-biere', 'commun-bonbons', 'commun-canette', 'commun-credit', 'commun-lait', 'commun-yaourt', 'commun-biscuits', 'commun-cube', 'commun-huile', 'commun-javel', 'commun-jus', 'commun-piles', 'commun-spaghetti', 'commun-allumettes', 'commun-bougie', 'commun-lait-concentre', 'commun-lessive', 'commun-pain', 'commun-riz', 'commun-sardines', 'commun-savon', 'commun-sucre'];
const im = await p.evaluate(async (L) => { const r = []; for (const f of L) {
  const i = new Image(); i.src = '/photos-off/' + f + '.jpg'; await new Promise(z => { i.onload = z; i.onerror = z; setTimeout(z, 3000); }); r.push(i.naturalWidth + 'x' + i.naturalHeight); }
  const lic = await (await fetch('/photos-off/LICENCE.txt')).text();
  const cr = (document.getElementById('st-credits') || {}).textContent || '';
  return { r, cr, manque: L.filter(f => !new RegExp(f + '\\.jpg — Wikimedia Commons, « .+ », .+, (CC0|Public domain|CC BY[^—]*) — https://commons\\.wikimedia\\.org/wiki/File:').test(lic)) }; }, communs);
t(im.r.every(x => x === '600x600'), `les 65 photos communes en 600×600` + (im.r.every(x => x === '600x600') ? '' : ' : ' + im.r.join(', ')));
t(im.manque.length === 0, `chacune avec titre, auteur, licence et page Wikimedia dans LICENCE.txt` + (im.manque.length ? ' — manquent : ' + im.manque.join(', ') : ''));
t(/Wikimedia Commons/.test(im.cr) && /Open Food Facts/.test(im.cr), `Réglages crédite Wikimedia Commons : « ${im.cr.trim()} »`);
const tu = await p.evaluate(async () => { appliquerPhotosCatalogue(DB.articles); renderProd(DB.articles);
  const g = id => (DB.articles.find(x => x.id === id) || {}).img || ''; return { bougie: g(66), azur: g(3) }; });
t(tu.bougie === '/photos-off/commun-bougie.jpg' && tu.azur.indexOf('commun-') < 0, `dans la boutique : « bougie » a sa photo (${tu.bougie}), « Savon Azur » pas un savon quelconque (${tu.azur || 'son dessin'})`);
t(errs.length === 0, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
