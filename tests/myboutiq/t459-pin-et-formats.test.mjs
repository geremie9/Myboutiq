// t459 — 25.31 : LES CASES DU PIN ÉQUIPE, ET LES FORMATS DE VENTE PROPOSÉS.
// Le patron, le 27/12 : le PIN équipe a 6 chiffres mais la porte du vendeur
// montrait 4 cases ; et « Conditionnement pour tout les articles ».
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t459');
const { s, port } = await serveur();
const b = await chromium.launch();
const { ctx, p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique(), { tactile: true });

// 1. Les formats proposés
const pr = await p.evaluate(() => ({
  huileL: _condPropTexte(_condProposition("Huile d'arachide", 'L'), 'L'),
  rizKg: _condPropTexte(_condProposition('Riz parfumé', 'kg'), 'kg'),
  maggi: _condPropTexte(_condProposition('Cube Maggi étoile', ''), ''),
  javel: _condPropTexte(_condProposition('Eau de javel 1 L', ''), ''),
  rien: _condProposition('Agrafeuse', ''),
  sardHuile: _condPropTexte(_condProposition("Sardines à l'huile", ''), ''),
  toilette: _condProposition('Eau de toilette', ''),
  laitue: _condProposition('Salade laitue', ''),
}));
t(/bidon = 20/.test(pr.huileL), `huile au litre : « ${pr.huileL} »`);
t(/sac = 25 kg/.test(pr.rizKg), `riz au kilo : « ${pr.rizKg} »`);
t(/paquet = 10 cubes/.test(pr.maggi) && /carton = 10 paquets/.test(pr.maggi), `cubes : « ${pr.maggi} »`);
t(/carton = 12 bouteilles/.test(pr.javel), `l'eau de javel n'est pas de l'eau minérale : « ${pr.javel} »`);
t(pr.rien === null, 'rien de proposé quand on ne sait pas (agrafeuse)');
t(/carton = 50 boîtes/.test(pr.sardHuile), `« Sardines à l'huile » n'est pas de l'huile : « ${pr.sardHuile} »`);
t(pr.toilette === null && pr.laitue === null, "ni l'eau de toilette ni la laitue ne prennent un format d'eau ou de lait");

// La feuille « Comment tu le vends ? » part de la proposition, sans rien écrire
const f = await p.evaluate(() => {
  const a = { id: 9901, nm: 'Cube Maggi étoile', px: 25, pa: 15, cat: 'Alimentation', stk0: 0 };
  DB.articles.push(a);
  ouvrirConditionnement({ p: a });
  const r = { niv: _cond.niv.map(x => x.mot + ':' + x.n).join(','), u: _cond.unite, q: document.getElementById('cond-q').textContent, ecrit: !!a.umSac };
  closeSheet('ov-cond');
  return r;
});
t(f.niv === 'paquet:10,carton:10' && f.u === 'cube', `la feuille propose cube → paquet de 10 → carton de 10 (${f.niv}, ${f.u})`);
t(/d'habitude/.test(f.q) && !f.ecrit, 'elle le dit, et rien n\'est écrit sur l\'article sans « Enregistrer »');
// Un article qui a déjà son conditionnement n'est pas touché
const g = await p.evaluate(() => {
  const a = { id: 9902, nm: 'Riz parfumé', um: 'kg', umSac: 50, umCont: 'sac', px: 600, pa: 500, cat: 'Alimentation', stk0: 0 };
  DB.articles.push(a);
  ouvrirConditionnement({ p: a });
  const r = _cond.niv.map(x => x.mot + ':' + x.n).join(',') + '|' + _cond.propose;
  closeSheet('ov-cond');
  return r;
});
t(g === 'sac:50|false', `un article déjà réglé garde son sac de 50 (${g})`);
// La pièce et le carton : prérempli, et « Je ne le vends pas en carton »
const pc = await p.evaluate(() => {
  const a = { id: 9903, nm: 'Sardines Titus 125 g', px: 750, pa: 600, cat: 'Alimentation', stk0: 0 };
  DB.articles.push(a);
  ouvrirPieceCarton(9903, null, {});
  const r = { n: _pc.n, mot: _pc.mot, note: !!document.querySelector('#pc-cont .pcf-prop') };
  pcPasDeCarton();
  r.apres = _pc.n; r.ecrit = !!a.umSac;
  closeSheet('ov-pc');
  return r;
});
t(pc.n === 50 && pc.mot === 'carton' && pc.note, `la pièce et le carton : 1 carton = ${pc.n} proposé, et dit`);
t(pc.apres === 0 && !pc.ecrit, '« Je ne le vends pas en carton » efface la proposition, rien n\'est écrit');

// À la création (écran des prix) : « D'habitude : … · Prendre », puis « Enlever »
const ex = await p.evaluate(() => {
  _expListe = [{ nm: 'Sardines Delmonaco', px: 750, pa: 0 }];
  const h1 = _expFormatPropose(_expListe[0], 0);
  try { expFormatPrendre(0); } catch (e) {}
  const a = _expListe[0], pris = { gros: a.gros, cont: a.umCont, u: a.umNom };
  try { expFormatEnlever(0); } catch (e) {}
  return { h1, pris, apres: _expListe[0].gros, cont2: _expListe[0].umCont };
});
t(/carton = 50 boîtes/.test(ex.h1) && /Prendre/.test(ex.h1), 'écran des prix : « D\'habitude : 1 carton = 50 boîtes · Prendre »');
t(ex.pris.gros === 50 && ex.pris.cont === 'carton' && ex.pris.u === 'boîte', `« Prendre » pose 50 au carton (${JSON.stringify(ex.pris)})`);
t(ex.apres === 0 && !ex.cont2, '« Enlever » le retire');

// 2. Les cases du PIN équipe à la porte du vendeur
const cases = await p.evaluate(() => {
  localStorage.setItem('myboutiq_entree', JSON.stringify({ role: 'vendeur', code: '1234567890', nom: 'Awa', boutique: 'Test' }));
  majEntreeRapide();
  const six = +document.getElementById('er-points').getAttribute('data-n');
  localStorage.setItem('myboutiq_entree', JSON.stringify({ role: 'vendeur', code: '1234567890', nom: 'Awa', boutique: 'Test', pl: 4 }));
  majEntreeRapide();
  const quatre = +document.getElementById('er-points').getAttribute('data-n');
  return { six, quatre };
});
t(cases.six === 6, `PIN équipe : 6 cases par défaut (${cases.six})`);
t(cases.quatre === 4, `un ancien code à 4 chiffres déjà utilisé ici garde 4 cases (${cases.quatre})`);
t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
