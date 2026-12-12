// t436 — LE CRÉDIT INTELLIGENT (25.05, le patron : « concentrons-nous sur les
// différenciateurs » face à l'agent de Meta). Au Cameroun, la vente à crédit
// est quotidienne et c'est là que le commerçant perd de l'argent. L'agent de
// Meta n'a pas l'histoire du client ; la caisse, si. On vérifie :
//  · la confiance lue dans la caisse (dette, échéance, crédits remboursés) ;
//  · le modèle ne décide jamais : bon payeur sous le plafond → accordé par le
//    CODE ; en retard → refusé ; sinon → le patron répond ✅ / ❌ ; inconnu →
//    jamais de crédit ;
//  · le crédit vaut pour UNE commande, jusqu'au montant accordé ;
//  · la commande arrive dans la caisse « Crédit accordé par MyVendeur », et le
//    bouton « Enregistrer la vente à crédit » fait la vraie vente.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
import { fauxClaude, texte, outil, reponse, resultats } from './agent/faux-claude.mjs';
import { boutiqueEnLigne } from './agent/faux-whatsapp.mjs';
import { repondre, confianceCredit, echeanceSure, reglages } from '../../supabase/functions/agent/cerveau.js';
import { lireWebhook, traiterSur } from '../../supabase/functions/agent/whatsapp.js';
import { politique } from '../../supabase/functions/agent/recharge.js';
const { t, fin } = compteur('t436');
const J = (x) => JSON.stringify(x);
const T = Date.UTC(2026, 11, 11, 10, 0);

// ── 1. La confiance, lue dans la caisse ──
const bon = { id: 1, nm: 'Awa', credit: 0, hist: [{ type: 'credit', amt: 3000 }, { type: 'payment', amt: 3000 }, { type: 'credit', amt: 2000 }, { type: 'payment', amt: 2000 }] };
const retard = { id: 2, nm: 'Bertin', credit: 12000, date: '2026-12-01', hist: [{ type: 'credit', amt: 12000 }] };
const nouveau = { id: 3, nm: 'Claire', credit: 0, hist: [] };
t(confianceCredit(bon, T).niveau === 'bon' && confianceCredit(retard, T).niveau === 'risque' && confianceCredit(nouveau, T).niveau === 'moyen' && confianceCredit(null, T).niveau === 'inconnu',
  'Awa (2 crédits remboursés) : bon ; Bertin (12 000 F dus depuis le 01/12) : risque ; Claire (rien) : moyen ; sans fiche : inconnu');
t(confianceCredit({ ...bon, hist: [...bon.hist, { type: 'payment', amt: 5000, annul: true }], credit: 0 }, T).niveau === 'bon'
  && confianceCredit({ id: 4, credit: 0, hist: [{ type: 'credit', amt: 3000 }, { type: 'credit', amt: 2000 }, { type: 'payment', amt: 1000 }] }, T).niveau === 'moyen',
  'deux crédits mais presque rien remboursé : pas « bon » ; un remboursement annulé ne compte pas');
t(echeanceSure('2026-12-13', T) === '2026-12-13' && echeanceSure(null, T) === '2026-12-18' && echeanceSure('2027-06-01', T) === '2027-01-10' && echeanceSure('2026-12-01', T) === '2026-12-12',
  'l\'échéance : la date promise, sinon 7 jours ; jamais plus de 30 jours, jamais dans le passé');
t(reglages({ cfg: { agent: { creditMax: 20000 } } }).creditMax === 20000 && reglages({ cfg: { agent: {} } }).creditMax === 0 && reglages({ cfg: { agent: { creditMax: -5 } } }).creditMax === 0,
  'le plafond du patron (cfg.agent.creditMax) ; sans plafond : jamais seul');

// ── 2. Le vendeur, dans la boucle (vrai cerveau, faux Claude) ──
const boutique = (creditMax) => { const db = boutiqueEnLigne(); db.cfg.agent.creditMax = creditMax; db.clients = [{ ...bon, tel: '+237 677 11 11 11' }, { ...retard, tel: '699222222' }, { ...nouveau, tel: '655333333' }]; return db; };
async function demande(db, tel, montant, opts = {}) {
  let i = 0;
  const fc = fauxClaude(() => (++i === 1 ? reponse([outil('demander_credit', { montant, echeance: '2026-12-13' })]) : reponse([texte('ok')])));
  const conv = opts.conv || { messages: [] };
  const r = await repondre({ client: fc, db, conv, tel, texte: 'je paie vendredi', maintenant: T, peutDemander: !!opts.peut });
  return { r, conv, res: JSON.parse(resultats(fc.appels[1].corps)[0].content) };
}
let x = await demande(boutique(20000), '237677111111', 8000);
t(x.res.accepte === true && x.res.a_payer_avant === '13/12/2026' && x.conv.credit && x.conv.credit.max === 8000 && x.conv.credit.clientId === '1', 'Awa, bonne payeuse, 8 000 F sous le plafond de 20 000 : accordé PAR LE CODE, à payer avant le 13/12');
t(x.conv.journal.some(j => j.t === 'credit' && /Crédit accordé : Awa, 8 000 FCFA/.test(j.txt)), 'le journal de la caisse le note : « Crédit accordé : Awa… (bon payeur, sous ton plafond) »');
x = await demande(boutique(20000), '237677111111', 25000);
t(x.res.accepte === false && !x.res.en_attente_patron && !x.conv.credit, 'Awa demande 25 000 F (au-dessus du plafond) : pas accordé seul');
x = await demande(boutique(20000), '237677111111', 25000, { peut: true });
t(x.res.en_attente_patron === true && x.r.demande && x.r.demande.type === 'credit' && x.r.demande.montant === 25000, 'au-dessus du plafond, patron joignable : il est interrogé');
x = await demande(boutique(20000), '237699222222', 2000, { peut: true });
t(x.res.accepte === false && /doit déjà 12 000 FCFA/.test(x.res.consigne) && /01\/12\/2026/.test(x.res.consigne) && !x.r.demande && x.conv.journal.some(j => j.t === 'refus'), 'Bertin, 12 000 F en retard : refusé par le code, même pour 2 000 F, sans déranger le patron');
x = await demande(boutique(0), '237677111111', 3000);
t(x.res.accepte === false && !x.conv.credit, 'sans plafond posé par le patron : jamais de crédit accordé seul, même à une bonne payeuse');
x = await demande(boutique(20000), '237600000000', 3000, { peut: true });
t(x.res.accepte === false && /pas de fiche client/.test(x.res.consigne) && !x.r.demande, 'un numéro sans fiche client : jamais de crédit (le patron n\'est même pas dérangé)');

// La commande : le crédit vaut pour UNE commande, jusqu'au montant.
{
  const db = boutique(20000); let i = 0;
  const fc = fauxClaude(() => { i++; return i === 1 ? reponse([outil('demander_credit', { montant: 8000, echeance: '2026-12-13' })])
    : i === 2 ? reponse([outil('creer_commande', { lignes: [{ article_id: '1', sorte_id: '11', qte: 1, prix_unitaire: 8000, en_gros: false }], nom_client: 'Awa', livraison: null })]) : reponse([texte('ok')]); });
  const conv = { messages: [] };
  const r = await repondre({ client: fc, db, conv, tel: '237677111111', texte: 'la robe rouge, je paie vendredi', maintenant: T });
  const c = r.actions.find(a => a.type === 'commande');
  t(c && J(c.commande.credit) === J({ clientId: '1', echeance: '2026-12-13', parVendeur: true }) && conv.credit === null, 'la commande part AVEC le crédit (client, échéance), et le crédit est consommé : une seule commande');
  i = 0;
  const fc2 = fauxClaude(() => { i++; return i === 1 ? reponse([outil('demander_credit', { montant: 3000, echeance: null })])
    : i === 2 ? reponse([outil('creer_commande', { lignes: [{ article_id: '1', sorte_id: '11', qte: 1, prix_unitaire: 8000, en_gros: false }], nom_client: 'Awa', livraison: null })]) : reponse([texte('ok')]); });
  const r2 = await repondre({ client: fc2, db, conv: { messages: [] }, tel: '237677111111', texte: 'la robe à crédit', maintenant: T });
  const res2 = resultats(fc2.appels[2].corps)[0];
  t(res2.is_error && /couvre 3 000 FCFA/.test(res2.content) && !r2.actions.some(a => a.type === 'commande'), 'crédit de 3 000 F, commande de 8 000 F : refusée par le code (« le crédit accordé couvre 3 000 F »)');
}

// ── 3. Le patron répond ✅ / ❌ sur WhatsApp ──
const NUM_MB = '109876543210000', NUM_B = '106540352242922', PATRON = '237699887766', AWA = '237677111111';
let nId = 0;
const ev = (de, body, numeroId) => lireWebhook({ object: 'whatsapp_business_account', entry: [{ id: 'W', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: numeroId }, contacts: [{ profile: { name: 'Awa' }, wa_id: de }], messages: [{ from: de, id: 'wamid.' + (++nId), timestamp: '1', type: 'text', text: { body } }] } }] }] })[0];
function monde() {
  const db = boutique(20000); db.cfg.tel = '+237 699 88 77 66'; db.cfg.pays = { cc: '237' };
  const W = { db, envois: [], convs: {}, props: [], plan: [], maint: T };
  W.fc = fauxClaude(() => W.plan.length ? W.plan.shift() : reponse([texte('D\'accord.')]));
  const k = (c, tel, canal) => c + '|' + tel + '|' + canal;
  W.S = {
    numero: async (id) => id === NUM_MB ? { role: 'myboutiq', code: null, jeton: 'JM' } : id === NUM_B ? { role: 'boutique', code: 'CHIC0001', jeton: 'JB' } : null,
    boutique: async () => db, boutiquesDuPatron: async (tel) => tel === PATRON ? [{ code: 'CHIC0001', nom: db.cfg.nom, db }] : [],
    lireConv: async (c, tel, canal) => W.convs[k(c, tel, canal)] ? JSON.parse(W.convs[k(c, tel, canal)]) : null,
    ecrireConv: async (c, tel, canal, cv) => { W.convs[k(c, tel, canal)] = J(cv); },
    politique: async () => politique({}, { actif: true }, {}), compter: async () => {}, alerter: async () => {},
    proposer: async (code, type, data) => { W.props.push({ type, data }); return 'p' + W.props.length; },
    envoyer: async (nid, j, m) => { W.envois.push({ nid, m }); },
    repondre: (a) => repondre({ client: W.fc, maintenant: W.maint, ...a }),
    repondrePatron: async () => ({ texte: '…' }), commandesEnAttente: async () => [], reservations: async () => ({}),
    numeroMyBoutiQ: async () => ({ numeroId: NUM_MB, jeton: 'JM' }), numeroBoutique: async () => ({ numeroId: NUM_B, jeton: 'JB' }),
    cout: () => 0, maintenant: () => W.maint,
  };
  W.convs[k('CHIC0001', PATRON, 'patron')] = J({ messages: [], dernier: T - 3600e3 });
  return W;
}
const corps = (m) => m.text ? m.text.body : m.interactive ? m.interactive.body.text : '';
let W = monde();
W.plan.push(reponse([outil('demander_credit', { montant: 25000, echeance: '2026-12-13' })]), reponse([texte('Je demande au patron.')]));
await traiterSur(ev(AWA, 'je prends tout, je paie vendredi', NUM_B), W.S);
const q = W.envois.filter(e => e.m.to === PATRON).at(-1);
t(q && q.nid === NUM_MB && /💳 Awa veut payer plus tard : \*25 000 F\*, avant le 13\/12\/2026/.test(corps(q.m)) && /Il ne te doit rien · il rembourse bien/.test(corps(q.m)),
  'le patron reçoit : « 💳 Awa veut payer plus tard : 25 000 F, avant le 13/12/2026 (Il ne te doit rien · il rembourse bien). Tu acceptes ? »');
const r = await traiterSur(ev(PATRON, '✅ J\'accepte', NUM_MB), W.S);
const aA = W.envois.filter(e => e.m.to === AWA).at(-1);
t(r.fait === 'credit-accepte' && aA.nid === NUM_B && /le patron accepte\. Tu pourras payer 25 000 F avant le 13\/12\/2026/.test(corps(aA.m)), '« ✅ » : Awa est prévenue par le numéro de la boutique, avec le montant et la date');
W.plan.push(reponse([outil('creer_commande', { lignes: [{ article_id: '3', sorte_id: null, qte: 1, prix_unitaire: 15000, en_gros: false }], nom_client: 'Awa', livraison: null })]), reponse([texte('Voici ta commande.')]));
await traiterSur(ev(AWA, 'oui prépare', NUM_B), W.S);
const cmd = W.props.find(p => p.type === 'commande');
t(cmd && cmd.data.credit && cmd.data.credit.parVendeur && cmd.data.credit.echeance === '2026-12-13', 'elle confirme : la commande part à la caisse AVEC le crédit accordé par le patron');
W = monde();
W.plan.push(reponse([outil('demander_credit', { montant: 25000, echeance: null })]), reponse([texte('Je demande au patron.')]));
await traiterSur(ev(AWA, 'à crédit ?', NUM_B), W.S);
const r2 = await traiterSur(ev(PATRON, '❌ Non', NUM_MB), W.S);
t(r2.fait === 'credit-refuse' && /ne peut pas faire crédit cette fois/.test(corps(W.envois.filter(e => e.m.to === AWA).at(-1).m)) && !JSON.parse(W.convs['CHIC0001|' + AWA + '|client']).credit, '« ❌ » : Awa l\'apprend poliment, et aucun crédit n\'est ouvert');

// ── 4. Dans la vraie caisse ──
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();
d.clients.push({ id: 2, nm: 'Bertin', tel: '699222222', credit: 1000, points: 0, hist: [] });
const { ctx, p, errs } = await ouvrirCaisse(b, port, d);
const rr = await p.evaluate(async () => {
  agentAppel = async () => ({ s: 200, j: { ok: true } });
  _agtProps = [{ id: '55555555-5555-5555-5555-555555555555', type: 'commande', data: { source: 'whatsapp', nom: 'Bertin', tel: '699222222', total: 1200, credit: { clientId: '2', echeance: '2026-12-13', parVendeur: true },
    lignes: [{ id: 2, vid: null, nm: 'Riz', qte: 2, px: 600, pxAffiche: 600 }] } }];
  document.getElementById('ov-agt-cmds').classList.add('show'); agtRendreCommandes();
  const txt = document.getElementById('agc-liste').textContent;
  agtPreparerCredit('55555555-5555-5555-5555-555555555555');
  await encaisser();
  document.querySelectorAll('.ov').forEach(x => x.classList.remove('show'));
  await new Promise(r => setTimeout(r, 1200));
  const v = DB.ventes[DB.ventes.length - 1], c = DB.clients.find(x => x.id === 2);
  return { txt, mode: v.paiement.mode, du: v.paiement.du, dette: c.credit, date: c.date };
});
t(/Crédit accordé par MyVendeur/.test(rr.txt) && /à payer avant le 13\/12\/2026/.test(rr.txt) && /Enregistrer la vente à crédit/.test(rr.txt), 'dans « Commandes WhatsApp » : « Crédit accordé par MyVendeur », l\'échéance, et « Enregistrer la vente à crédit »');
t(rr.mode === 'credit' && rr.du === 1200 && rr.dette === 2200 && rr.date === '2026-12-13', 'un appui puis Encaisser : la VRAIE vente à crédit, la dette monte (1 000 → 2 200), l\'échéance va sur sa fiche');
// Le plafond se règle là où le patron règle déjà son vendeur.
const rg = await p.evaluate(async () => {
  agentAllume = () => true; DB.cfg.agent = { missions: ['repondre', 'commandes', 'bilan'] };
  ouvrirReglagesVendeur(); await new Promise(r => setTimeout(r, 200));
  const boutons = [...document.querySelectorAll('#agr-credit button')].map(x => x.textContent.replace(/[  ]/g, ' '));
  const exAvant = document.getElementById('agr-credit-ex').textContent;
  [...document.querySelectorAll('#agr-credit button')].find(x => /25\s?000/.test(x.textContent.replace(/[  ]/g, ' '))).click();
  const exApres = document.getElementById('agr-credit-ex').textContent;
  agtReglagesEnregistrer();
  return { boutons, exAvant, exApres, cm: DB.cfg.agent.creditMax };
});
t(/Toujours me demander/.test(rg.boutons[0]) && /Il ne fait jamais crédit seul/.test(rg.exAvant), '« Régler mon vendeur » : par défaut « Toujours me demander » (il ne fait jamais crédit seul)');
t(rg.cm === 25000 && /remboursé 2 crédits/.test(rg.exApres) && /25\s?000/.test(rg.exApres.replace(/[  ]/g, ' ')), 'le patron touche « 25 000 » : le plafond est gardé (cfg.agent.creditMax), et la phrase dit la règle avec le chiffre');
t(!errs.length, 'aucune erreur' + (errs.length ? ' : ' + errs[0] : ''));
await ctx.close(); await b.close(); s.close();
fin();
