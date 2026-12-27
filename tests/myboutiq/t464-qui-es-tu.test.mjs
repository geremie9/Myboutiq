// t464 — 25.38 : LE VENDEUR RETROUVE SA CAISSE.
// Le patron, 27/12 : « C'est complexe pour un vendeur de retrouver sa caisse,
// du nouveau à l'ancien ». « Amadou », « amadou », « hamadou » : un seul homme.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t464');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();
d.equipe = (d.equipe || []).concat([{ id: 7, nm: 'Amadou', role: 'vendeur', actif: true, perms: {} }, { id: 8, nm: 'Tarzan', role: 'vendeur', actif: true, perms: {} }]);
const { ctx, p, errs } = await ouvrirCaisse(b, port, d, { tactile: true });
const r = await p.evaluate(() => {
  const o = {}; let ouvert = null;
  const _f = _passerPorteVendeur; _passerPorteVendeur = (nm) => { ouvert = nm; };
  _finishLoginV('hamadou', DB.cfg.code);
  o.feuille = document.getElementById('ov-quies').classList.contains('show');
  o.liste = document.getElementById('qe-lst').textContent;
  o.premier = (document.querySelector('#qe-lst .qe-b') || {}).textContent;
  _qeChoisir(0); o.choisi = ouvert; o.ferme = !document.getElementById('ov-quies').classList.contains('show');
  ouvert = null; _finishLoginV('Amadou', DB.cfg.code); o.direct = ouvert;
  ouvert = null; _finishLoginV('Moussa', DB.cfg.code); _qeChoisir(-1); o.neuf = ouvert;
  _passerPorteVendeur = _f;
  document.getElementById('v-code').value = DB.cfg.code; document.getElementById('v-nom').value = '689335389';
  document.getElementById('v-pin').value = '123456'; loginV(); o.toast = (document.getElementById('toast') || {}).textContent || '';
  return o;
});
t(r.feuille && /Amadou/.test(r.liste) && /Tarzan/.test(r.liste), 'un prénom inconnu ouvre « Qui es-tu ? » avec l\'équipe');
t(/Amadou/.test(r.premier || ''), `le plus proche d'abord (${r.premier})`);
t(r.choisi === 'Amadou' && r.ferme, 'toucher son nom entre sous son vrai nom');
t(r.direct === 'Amadou', 'un nom déjà dans l\'équipe ne pose pas de question');
t(r.neuf === 'Moussa', '« Je suis nouveau » garde le chemin d\'avant');
t(/prénom, pas ton numéro/.test(r.toast), 'un numéro tapé comme prénom est refusé');
t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
