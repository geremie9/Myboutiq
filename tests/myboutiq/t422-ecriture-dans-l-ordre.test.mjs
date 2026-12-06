// t422 — 24.97 : UNE ÉCRITURE PLUS ANCIENNE NE PASSE JAMAIS APRÈS UNE PLUS RÉCENTE.
// Vu au banc complet (t389, une fois, sous charge) : le résumé gardé dans le
// téléphone avait quelques millisecondes de retard sur celui de la mémoire.
// La cause : une vente encaissée attend l'image pour être écrite
// (`_apresImage`, 24.04). Si une autre sauvegarde arrive avant (une dépense),
// persistDB calculait JSON.stringify(DB), puis setItem déclenchait la garde
// du stockage, qui écrivait d'abord la vente en attente… et la copie déjà
// calculée, plus ancienne, l'écrasait juste après.
// Ici, la tâche en attente change la boutique : c'est ce qui rend l'écrasement visible.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre } from './caisse.mjs';
const { t, fin } = compteur('t422');
const { s, port } = await serveur();
const b = await chromium.launch();
const { ctx, p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique());

// 1) Une tâche attend l'image, et une sauvegarde arrive avant elle.
const r = await p.evaluate(() => {
  _apresImage(function () { DB.cfg.marqueAttente = 'ecrite'; persistDB(false); });
  save();
  const st = JSON.parse(Storage.prototype.getItem.call(localStorage, 'myboutiq_v6'));
  return { mem: DB.cfg.marqueAttente, st: st.cfg.marqueAttente, resMem: DB.resume && DB.resume.ts, resSt: st.resume && st.resume.ts };
});
t(r.mem === 'ecrite' && r.st === 'ecrite', `la tâche en attente est dans le téléphone après la sauvegarde (mémoire : ${r.mem}, téléphone : ${r.st})`);
t(r.resMem === r.resSt, `le résumé du téléphone est celui de la mémoire (${r.resSt} / ${r.resMem})`);

// 2) Le vrai cas de t389 : une vente, puis une dépense tout de suite, sans laisser passer l'image.
await vendre(p, { lignes: [[2, 1]], mode: 'especes' });
const r2 = await p.evaluate(() => {
  // Une vente rapide de plus, par le vrai chemin (`_venteVite` met l'écriture en attente)…
  addPanier(DB.articles.find(a => a.id === 3)); procederPmt(); selPmntVente('especes'); encaisser();
  const enAttente = _fileImage.length;
  // …et la dépense dans la même image.
  document.getElementById('dep-nm').value = 'Transport'; document.getElementById('dep-amt').value = '300'; saveDep();
  const st = JSON.parse(Storage.prototype.getItem.call(localStorage, 'myboutiq_v6'));
  return { enAttente, ventesMem: DB.ventes.length, ventesSt: st.ventes.length, depSt: (st.depenses || []).length, resMem: JSON.stringify(DB.resume), resSt: JSON.stringify(st.resume) };
});
t(r2.ventesSt === r2.ventesMem && r2.depSt >= 1, `vente et dépense sont toutes deux dans le téléphone (${r2.ventesSt} ventes, ${r2.depSt} dépense)`);
t(r2.resSt === r2.resMem, `vente en attente puis dépense : le résumé du téléphone est celui de la mémoire${r2.enAttente ? '' : ' (vente écrite sans attente)'}`);

t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
