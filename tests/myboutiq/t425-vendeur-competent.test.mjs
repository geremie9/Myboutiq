// t425 — UN VENDEUR QUI S'OCCUPE DU CLIENT (06/12/2026).
// Le patron : « au lieu de "je préviens le commerçant", prouve que l'agent
// est compétent : je vérifie le stock au magasin, je vérifie si j'en ai… ».
// Quand le modèle ne parle pas (recharge vide, panne, réponse coupée, filet),
// le CODE choisit la phrase d'après la raison ou les mots du client.
import { compteur } from './lib.mjs';
import { fauxClaude, texte, outil, reponse } from './agent/faux-claude.mjs';
import { boutiqueEnLigne } from './agent/faux-whatsapp.mjs';
import { attente, repondre, OUTILS, CONSIGNE } from '../../supabase/functions/agent/cerveau.js';
import { MSG_FILET } from '../../supabase/functions/agent/whatsapp.js';
const { t, fin } = compteur('t425');
const cas = [
  ['Vous avez encore la Castel ?', null, /vérifie le stock au magasin/],
  ['Il reste combien de robes rouges ?', null, /vérifie le stock/],
  ['J\'ai payé par Orange Money', null, /vérifie la réception du paiement/],
  ['Ma commande arrive quand ?', null, /vérifie ta commande/],
  ['Le pagne est déchiré, je veux être remboursé', null, /désolé.*responsable/],
  ['On peut faire demain à 10 h ?', null, /planning/],
  ['bonjour', null, /Je vérifie au magasin/],
  ['peu importe', 'paiement_a_verifier', /paiement/],
  ['peu importe', 'hors_catalogue', /stock au magasin/],
  ['peu importe', 'rendez_vous', /planning/],
  ['Do you have Guinness? how much', null, /check the stock/],
  ['Hello, I paid already', null, /checking the payment/],
];
for (const [m, r, re] of cas) { const x = attente(m, r); t(re.test(x), '« ' + m + ' »' + (r ? ' (' + r + ')' : '') + ' → ' + x); }
const toutes = cas.map(([m, r]) => attente(m, r)).concat([MSG_FILET.client]);
t(toutes.every(x => !/préviens le commerçant/i.test(x)), 'plus jamais « je préviens le commerçant » seul');
t(toutes.every(x => /reviens vers toi|confirme|get right back|confirm|get back/i.test(x)), 'chaque phrase promet un retour au client');
t(toutes.every(x => !/je suis (le commerçant|une vraie personne|humain)/i.test(x)), 'aucune phrase ne prétend que le vendeur est un humain');

// La consigne et l'outil disent au modèle de parler comme un vendeur qui agit.
const pm = OUTILS.find(o => o.name === 'passer_la_main');
t(/je vérifie le stock au magasin/.test(pm.description) && /Ne dis jamais seulement « je préviens le commerçant »/.test(pm.description), 'passer_la_main : dire ce que la boutique fait, pas « je préviens le commerçant »');
t(/dis la vérité : tu es l'assistant automatique/.test(CONSIGNE), 'la règle d\'honnêteté (robot ou humain ?) reste dans la consigne');

// Dans la vraie boucle : recharge vide → phrase adaptée, sans appel payant.
const db = boutiqueEnLigne();
let fc = fauxClaude(() => reponse([texte('ne doit pas être appelé')]));
let r = await repondre({ client: fc, db, conv: { messages: [] }, tel: '237677111111', texte: 'Vous avez la robe rouge ?', credit: 0 });
t(fc.appels.length === 0 && /vérifie le stock au magasin/.test(r.texte), 'recharge vide : « je vérifie le stock au magasin », sans appel payant');
// Panne du service après « passer la main » pour paiement → phrase du paiement.
let n = 0;
fc = fauxClaude(() => { n++; if (n === 1) return reponse([outil('passer_la_main', { raison: 'paiement_a_verifier', resume: 'capture OM' })], 'tool_use'); throw Object.assign(new Error('panne'), { status: 529 }); });
r = await repondre({ client: fc, db, conv: { messages: [] }, tel: '237677111111', texte: 'voilà la capture' });
t(/vérifie la réception du paiement/.test(r.texte) && /panne/.test(r.arret), 'panne après « paiement à vérifier » : le client entend « je vérifie la réception du paiement » (' + r.arret + ')');
fin();
