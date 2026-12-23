// t449 — LE ZÉRO FAIT PARTIE DU NUMÉRO (25.21).
// Trouvé par la simulation du 23/12 : au Bénin (01 97 12 34 56), l'inscription
// retirait le 0 et répondait « ce numéro a 9 chiffres, on en attend 10 » à un
// numéro juste. Même zéro perdu en Côte d'Ivoire et au Congo, à la connexion
// et dans les liens WhatsApp.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t449');
const { s, port } = await serveur();
const b = await chromium.launch();
const { p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique());
const r = await p.evaluate(() => {
  const V = (n, cc) => verifierTelephone(n, cc);
  const pays = DB.cfg.pays, o = {};
  o.bj = V('0197123456', '229'); o.bjInd = V('+2290197123456', '229'); o.bjVieux = V('97123456', '229');
  o.ci = V('0707123456', '225'); o.cg = V('066123456', '242');
  o.cm = V('689335389', '237'); o.ng = V('08031234567', '234'); o.sn = V('771234567', '221');
  const N = (cc, n) => { DB.cfg.pays = PAYS.find(x => x.cc === cc); return normalizePhone(n); };
  o.nBj = N('229', '0197123456'); o.nBjV = N('229', '97123456'); o.nCi = N('225', '0707123456'); o.nCg = N('242', '066123456');
  o.nCm = N('237', '0689335389'); o.nNg = N('234', '08031234567');
  DB.cfg.pays = PAYS.find(x => x.cc === '229');
  o.wa = _waClient({ tel: '01 97 12 34 56' });
  o.alt = altPhoneDigits('+2290197123456'); o.altCi = altPhoneDigits('+225707123456');
  DB.cfg.tel = '+229197123456'; o.ici = _boutiqueIciEstA('0197123456'); o.pasIci = _boutiqueIciEstA('0196999999');
  DB.cfg.pays = pays;
  return o;
});
t(r.bj.ok && !r.bj.doute && r.bj.digits === '0197123456', `Bénin « 0197123456 » : accepté tel quel (${r.bj.digits})`);
t(r.bjInd.ok && !r.bjInd.doute && r.bjInd.digits === '0197123456', `Bénin avec l'indicatif : le zéro reste (${r.bjInd.digits})`);
t(r.bjVieux.digits === '0197123456' && !r.bjVieux.doute, `Bénin, l'ancien numéro à 8 chiffres reçoit son « 01 » (${r.bjVieux.digits})`);
t(r.ci.digits === '0707123456' && !r.ci.doute, `Côte d'Ivoire « 0707123456 » (${r.ci.digits})`);
t(r.cg.digits === '066123456' && !r.cg.doute, `Congo « 066123456 » (${r.cg.digits})`);
t(r.cm.digits === '689335389' && !r.cm.doute && r.sn.digits === '771234567' && !r.sn.doute, `Cameroun et Sénégal : rien ne change`);
t(r.ng.digits === '8031234567' && !r.ng.doute, `Nigeria : le zéro local s'enlève toujours (${r.ng.digits})`);
t(r.nBj === '+2290197123456' && r.nBjV === '+2290197123456', `le compte du Bénin porte le vrai numéro (${r.nBj})`);
t(r.nCi === '+2250707123456' && r.nCg === '+242066123456', `Côte d'Ivoire et Congo aussi (${r.nCi}, ${r.nCg})`);
t(r.nCm === '+237689335389' && r.nNg === '+2348031234567', `Cameroun et Nigeria comme avant`);
t(r.wa === '2290197123456', `le lien WhatsApp d'un client béninois (${r.wa})`);
t(r.alt[0] === '229197123456', `connexion : un compte créé sans le zéro s'ouvre encore (${r.alt[0]})`);
t(r.altCi[0] === '2250707123456', `… et l'inverse (${r.altCi[0]})`);
t(r.ici === true && r.pasIci === false, `la boutique gardée ici se reconnaît avec ou sans le zéro, pas un autre numéro`);
t(errs.length === 0, 'aucune erreur JS ' + errs.join(' | '));
await b.close(); s.close(); fin();
