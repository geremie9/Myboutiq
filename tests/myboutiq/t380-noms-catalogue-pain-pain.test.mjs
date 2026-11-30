// t380 — « PAIN PAIN » : LE CATALOGUE PHOTO N'ÉCORCHE PLUS LES NOMS (24.68).
// Le patron, le 30/11/2026, capture d'écran de sa caisse : deux tuiles de pain,
// « Pain Pain » à 150 F et « Pain mie » à 200 F. Le catalogue photo collait la
// famille devant la variante (« Pain » + « Pain »), sans passer par _nomFondu
// qui évite déjà « Savon Savon Azur ». Mesuré dans catalogue-600.json : 8 noms
// écorchés (Pain Pain, Balai Balai, Pomme Pomme, Whisky Whisky, Yaourt Yaourt…).
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t380');
const { s, port } = await serveur();
const b = await chromium.launch();
const { ctx, p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique());

// ── 1. Le catalogue photo, chargé comme dans l'app ──
const cat = await p.evaluate(async () => {
  await chargerCatalogue600();
  const I = catalogueIndex();
  const pains = I.filter(e => e.fam === 'Pain' && e.img600).map(e => e.plein);
  const tous = I.filter(e => e.img600).map(e => e.plein);
  const ecorches = ['pain pain', 'pain mie', 'balai balai', 'pomme pomme', 'whisky whisky', 'yaourt yaourt', 'shampooing shampooing', 'pomme terre'];
  const doubles = tous.filter(n => ecorches.includes(txtNorm(n)));
  const pomme = tous.filter(n => /^pomme/i.test(n));
  // La grille « Ranger ma boutique » ouverte sur la famille Pain
  const E = _chaEntrees(); const i = E.findIndex(e => e[0] === 'Pain' && Array.isArray(e[6]));
  let g = document.getElementById('cha-grid'), cree = false;
  if (!g) { g = document.createElement('div'); g.id = 'cha-grid'; document.body.appendChild(g); cree = true; }
  _chaFam = i; _chaQ = ''; chaRendre();
  const grille = g.innerHTML; _chaFam = null; if (cree) g.remove();
  return { pains, doubles, pomme, grille: grille.match(/chaFormats\('v\d+_\d+','[^']*'/g) || [] };
});
t(cat.pains.includes('Pain') && !cat.pains.includes('Pain Pain'), `le pain du catalogue photo s'appelle « Pain » (avant : « Pain Pain ») — ${cat.pains.join(', ')}`);
t(cat.pains.includes('Pain de mie') && !cat.pains.includes('Pain mie'), 'et le pain de mie « Pain de mie » (avant : « Pain mie »)');
t(cat.doubles.length === 0, `aucun des noms écorchés n'est plus produit (Balai Balai, Whisky Whisky, Yaourt Yaourt… — reste : ${cat.doubles.join(', ') || 'aucun'})`);
t(cat.pomme.includes('Pomme de terre') && !cat.pomme.includes('Pomme terre'), `« Pomme de terre », pas « Pomme terre » (${cat.pomme.join(', ')})`);
t(cat.grille.length >= 2 && !cat.grille.some(x => /'Pain Pain'/.test(x)) && cat.grille.some(x => /'Pain'$/.test(x)), `la grille « Ranger ma boutique » donne aussi « Pain » à l'article créé (${cat.grille.map(x => x.split(',')[1]).join(' ')})`);

// ── 2. Les boutiques qui ont déjà « Pain Pain » sont réparées ──
// (données simulées : les noms tels que l'ancien catalogue les écrivait)
const rep = await p.evaluate(() => {
  const a = DB.articles;
  const ajout = [['Pain Pain', 150], ['Pain mie', 200], ['balai Balai', 700], ['Chin chin', 100], ['Pain chargé', 300], ['Coca Coca-Cola', 600], ['Riz parfumé', 600]];
  const ids = ajout.map(([nm, px], k) => { const id = 900 + k; a.push({ id, nm, e: '🍞', cat: 'Alimentation', px, pa: 0, stk: 5, al: 0, vd: 0, vr: [] }); return id; });
  save();
  const nom = id => DB.articles.find(x => x.id === id).nm;
  const r1 = ids.map(nom);
  DB = migrateDBData(DB); const r2 = ids.map(nom);
  return { r1, r2, stock: DB.articles.find(x => x.id === 900).stk };
});
t(rep.r1[0] === 'Pain', `« Pain Pain » redevient « Pain » (${rep.r1[0]})`);
t(rep.r1[1] === 'Pain de mie', `« Pain mie » devient « Pain de mie » (${rep.r1[1]})`);
t(rep.r1[2] === 'Balai', `« balai Balai », quelle que soit la majuscule, redevient « Balai » (« ${rep.r1[2]} »)`);
t(rep.r1[3] === 'Chin chin', `« Chin chin », un vrai nom, reste « Chin chin » (${rep.r1[3]})`);
t(rep.r1[4] === 'Pain chargé' && rep.r1[5] === 'Coca Coca-Cola' && rep.r1[6] === 'Riz parfumé', `les noms écrits par le commerçant ne bougent pas (${rep.r1.slice(4).join(' · ')})`);
t(JSON.stringify(rep.r1) === JSON.stringify(rep.r2), 'la réparation est idempotente (une 2e migration ne change rien)');

// ── 3. Le pain réparé reste un pain : « Chargé avec… ? » marche toujours ──
const pain = await p.evaluate(() => { const x = DB.articles.find(a => a.id === 900); return { pain: _estPain(x), mie: _estPain(DB.articles.find(a => a.id === 901)) }; });
t(pain.pain && pain.mie, '« Pain » reste un pain pour « chargé avec… », et « Pain de mie » aussi depuis la 24.72');

// ── 4. 24.72 — « Oui corrige aussi les autres » : les noms raides ──
const raides = await p.evaluate(async () => {
  await chargerCatalogue600(); _catIdx = null;
  const I = catalogueIndex(), noms = I.map(e => e.plein);
  const a = DB.articles, ajout = ['Farine blé', 'Huile arachide', 'Jus orange', 'Câblé & écouteurs câblé Type-C', 'Ampoule lED 15 W', 'Pain pain au chocolat', 'Farine de blé', 'Ma farine blé'];
  const ids = ajout.map((nm, k) => { const id = 950 + k; a.push({ id, nm, e: '📦', cat: 'Alimentation', px: 500, pa: 0, stk: 5, al: 0, vd: 0, vr: [] }); return id; });
  save();
  return { noms, rep: ids.map(id => DB.articles.find(x => x.id === id).nm) };
});
for (const n of ['Farine de blé', "Huile d'arachide", "Jus d'orange", 'Noix de coco', 'Viande de bœuf', 'Câble Type-C', 'Ampoule LED 15 W', 'Pain au chocolat', 'Petit pain', 'Savon Palmolive 175 g'])
  t(raides.noms.includes(n), `le catalogue dit « ${n} »`);
for (const n of ['Farine blé', 'Huile arachide', 'Jus orange', 'Câblé & écouteurs câblé Type-C', 'Ampoule lED 15 W', 'Pain pain au chocolat', 'Savon de toilette 175 g palmolive', 'Câblé USB'])
  t(!raides.noms.includes(n), `et plus jamais « ${n} »`);
t(JSON.stringify(raides.rep) === JSON.stringify(['Farine de blé', "Huile d'arachide", "Jus d'orange", 'Câble Type-C', 'Ampoule LED 15 W', 'Pain au chocolat', 'Farine de blé', 'Ma farine blé']),
  `les articles déjà créés sont réparés, un nom à lui (« Ma farine blé ») ne bouge pas : ${raides.rep.join(' · ')}`);

t(!errs.length, `aucune erreur JavaScript (${errs.slice(0, 2).join(' / ')})`);
await ctx.close(); await b.close(); s.close();
fin();
