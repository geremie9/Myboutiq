// t463 — 25.36 : LE PRO À LA SEMAINE.
// Le patron, 27/12 : « Au semaine aussi en ligne ». Le prix est celui du
// serveur ; un serveur qui ne connaît pas la semaine ne fait pas payer
// « 3 000 F pour une semaine ». Les fondateurs n'ont pas la semaine.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t463');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();
const { ctx, p, errs } = await ouvrirCaisse(b, port, d, { tactile: true });
const r = await p.evaluate(async () => {
  const o = {};
  o.prix = FORMULES.pro.sem; o.semaine = ABO_SEMAINE;
  // Un non-fondateur, après le lancement du payant
  _estFondateur = () => false; _aPayer = () => true;
  o.cartes = _htmlFormules();
  payerAbonnement('pro', 'semaine');
  o.ecran = document.getElementById('abo-corps').textContent;
  // Le serveur répond sans « duree » (ancienne version) : l'écran WhatsApp reste
  const avant = document.getElementById('abo-corps').innerHTML;
  _payAppel = async () => ({ ok: true, ouvert: true, formule: 'pro', montant: 3000, boutiques: 1 });
  DB.cfg.code = DB.cfg.code || 'TEST0001'; role = 'patron';
  await _offrePaiement('pro', 'semaine');
  o.garde = document.getElementById('abo-corps').innerHTML === avant;
  // Le serveur connaît la semaine : « pour une semaine », 700
  _payAppel = async () => ({ ok: true, ouvert: true, formule: 'pro', montant: 700, boutiques: 1, duree: 'semaine' });
  payerAbonnement('pro', 'semaine'); await new Promise(r => setTimeout(r, 50));
  o.ici = document.getElementById('abo-corps').textContent;
  o.ech = _apresEcheance('2030-01-01', 'semaine');
  _estFondateur = () => true; o.fond = _htmlFormules();
  return o;
});
t(r.prix === 700 && r.semaine === true, `la semaine à 700 (${r.prix})`);
t(/Payer une semaine/.test(r.cartes), 'le bouton « Payer une semaine » est là');
t(/une semaine/.test(r.ecran) && /700/.test(r.ecran.replace(/\s/g, '')), 'l\'écran de paiement dit « une semaine » et 700');
t(r.garde, 'un serveur sans la semaine ne remplace pas l\'écran (pas de 3 000 pour une semaine)');
t(/pour une semaine/.test(r.ici), 'Orange Money / MTN : « pour une semaine »');
t(r.ech === '2030-01-08', `+ 1 semaine = 7 jours (${r.ech})`);
t(!/Payer une semaine/.test(r.fond), 'pas de semaine pour un fondateur');
t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
