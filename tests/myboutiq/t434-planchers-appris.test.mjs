// t434 — LES PLANCHERS APPRIS AU MARCHANDAGE (25.04). Le patron, après la
// critique : on ne demande pas ses prix planchers à froid à l'inscription ;
// on les apprend au premier marchandage. Le VRAI cerveau, la VRAIE porte
// WhatsApp, un faux Claude (les outils qu'il appelle sont scénarisés : on
// vérifie le CODE). On vérifie :
//  · sous la limite, le patron est interrogé (✅ / ❌), une fois, et sa
//    réponse part au client par le numéro de la boutique ;
//  · « ✅ » devient la limite de l'article : le client suivant l'a sans
//    question ; « ❌ » n'est plus jamais redemandé à ce prix ;
//  · jamais sous le prix d'achat, jamais hors de la fenêtre gratuite de 24 h,
//    jamais sans numéro de patron ; aucun appel au modèle pour sa réponse.
import { compteur } from './lib.mjs';
import { fauxClaude, texte, outil, reponse, resultats } from './agent/faux-claude.mjs';
import { boutiqueEnLigne } from './agent/faux-whatsapp.mjs';
import { repondre } from '../../supabase/functions/agent/cerveau.js';
import { lireWebhook, traiterSur, telPatron, PLANCHERS_TEL } from '../../supabase/functions/agent/whatsapp.js';
import { politique } from '../../supabase/functions/agent/recharge.js';
const { t, fin } = compteur('t434');
const J = (x) => JSON.stringify(x);

t(telPatron({ cfg: { tel: '+237 699 88 77 66' } }) === '237699887766' && telPatron({ cfg: { tel: '699887766', pays: { cc: '237' } } }) === '237699887766'
  && telPatron({ cfg: { tel: '0803 123 4567', pays: { cc: '234' } } }) === '2348031234567' && telPatron({ cfg: { tel: '' } }) === '',
  'le numéro du patron, tel que WhatsApp l\'écrit : « +237 699… », « 699… », « 0803… » au Nigeria (indicatif ajouté, 0 enlevé)');

const NUM_MB = '109876543210000', NUM_B = '106540352242922', PATRON = '237699887766', AWA = '237677111111', BERTIN = '237699222222', CLAIRE = '237655333333';
let nId = 0;
const ev = (de, body, numeroId) => lireWebhook({ object: 'whatsapp_business_account', entry: [{ id: 'W', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: numeroId }, contacts: [{ profile: { name: de === AWA ? 'Awa' : 'Client' }, wa_id: de }], messages: [{ from: de, id: 'wamid.' + (++nId), timestamp: '1', type: 'text', text: { body } }] } }] }] })[0];
function monde(o = {}) {
  const db = boutiqueEnLigne(); db.cfg.tel = o.tel === undefined ? '+237 699 88 77 66' : o.tel; db.cfg.pays = { cc: '237' };
  const W = { db, envois: [], convs: {}, props: [], plan: [], patronIA: 0, maint: 1796380000000 };
  W.fc = fauxClaude(() => W.plan.length ? W.plan.shift() : reponse([texte('D\'accord.')]));
  const k = (c, tel, canal) => c + '|' + tel + '|' + canal;
  W.S = {
    numero: async (id) => id === NUM_MB ? { role: 'myboutiq', code: null, jeton: 'JM' } : id === NUM_B ? { role: 'boutique', code: 'CHIC0001', jeton: 'JB' } : null,
    boutique: async () => db,
    boutiquesDuPatron: async (tel) => tel === PATRON ? [{ code: 'CHIC0001', nom: db.cfg.nom, db }] : [],
    lireConv: async (c, tel, canal) => W.convs[k(c, tel, canal)] ? JSON.parse(W.convs[k(c, tel, canal)]) : null,
    ecrireConv: async (c, tel, canal, cv) => { W.convs[k(c, tel, canal)] = J(cv); },
    politique: async () => politique({}, { actif: true }, {}),
    compter: async () => {}, alerter: async () => {},
    proposer: async (code, type, data) => { W.props.push({ type, data }); return 'p' + W.props.length; },
    envoyer: async (nid, j, m) => { W.envois.push({ nid, m }); },
    repondre: (a) => repondre({ client: W.fc, ...a }),
    repondrePatron: async () => { W.patronIA++; return { texte: 'Tes ventes : 12 000 F' }; },
    commandesEnAttente: async () => [], reservations: async () => ({}),
    numeroMyBoutiQ: async () => ({ numeroId: NUM_MB, jeton: 'JM' }),
    numeroBoutique: async () => ({ numeroId: NUM_B, jeton: 'JB' }),
    cout: () => 0, maintenant: () => W.maint,
  };
  // Le patron a écrit au numéro de MyBoutiQ il y a 1 h (fenêtre gratuite ouverte).
  if (o.patronIl !== null) W.convs[k('CHIC0001', PATRON, 'patron')] = J({ messages: [], dernier: W.maint - (o.patronIl || 3600e3) });
  return W;
}
const corps = (m) => m.text ? m.text.body : m.interactive ? m.interactive.body.text : '';
const vers = (W, tel) => W.envois.filter(e => e.m.to === tel);
const negocie = (W, art, prix) => W.plan.push(reponse([outil('negocier', { article_id: art, sorte_id: null, qte: 1, prix_propose: prix, en_gros: false })]), reponse([texte('Je demande au patron, je reviens vers toi.')]));
const dernierResultat = (W) => { for (let i = W.fc.appels.length - 1; i >= 0; i--) { const r = resultats(W.fc.appels[i].corps); if (r.length) return JSON.parse(r[0].content); } return null; };

// ── 1. Sous la limite : le patron est interrogé ──
let W = monde();
negocie(W, '6', 1000);   // Huile de coco : 1 500 F, pas de prix d'achat → limite 1 350 F (remise 10 %)
let r = await traiterSur(ev(AWA, 'L\'huile de coco à 1000 ?', NUM_B), W.S);
const res1 = dernierResultat(W);
const q = vers(W, PATRON).at(-1);
t(res1 && res1.en_attente_patron === true && res1.accepte === false && !('contre_offre' in res1), 'sous la limite (1 000 F pour 1 500, limite 1 350) : negocier répond « en attente du patron », sans contre-offre');
t(q && q.nid === NUM_MB && /Awa veut \*Huile de coco\* à 1 000 F/.test(corps(q.m)) && /affiché 1 500 F, ta limite 1 350 F/.test(corps(q.m)) && J(q.m.interactive.action.buttons.map(b => b.reply.title)) === J(['✅ J\'accepte', '❌ Non']),
  'le patron reçoit, par le numéro de MyBoutiQ : « 💬 Awa veut Huile de coco à 1 000 F (affiché 1 500 F, ta limite 1 350 F). Tu acceptes ? ✅ / ❌ »');
t(vers(W, AWA).some(e => e.nid === NUM_B && /demande au patron/.test(corps(e.m))) && vers(W, AWA).indexOf(vers(W, AWA).find(e => /demande au patron/.test(corps(e.m)))) >= 0,
  'le client a sa réponse d\'abord (« je demande au patron »), par le numéro de la boutique');
let cvA = JSON.parse(W.convs['CHIC0001|' + AWA + '|client']);
t(cvA.journal.some(j => j.t === 'demande' && /Huile de coco à 1 000 FCFA/.test(j.txt)), 'le journal de la caisse le note : « Prix demandé au patron : Huile de coco à 1 000 »');
// Il insiste : on ne redemande pas pour le même article dans la même conversation.
const nQ = vers(W, PATRON).length;
negocie(W, '6', 1100);
await traiterSur(ev(AWA, 'bon 1100 alors', NUM_B), W.S);
t(vers(W, PATRON).length === nQ && 'contre_offre' in dernierResultat(W), 'il insiste (1 100) : pas une 2e question au patron pour le même article, la contre-offre habituelle');

// ── 2. « ✅ J'accepte » ──
const nIA = W.fc.appels.length;
r = await traiterSur(ev(PATRON, '✅ J\'accepte', NUM_MB), W.S);
const aA = vers(W, AWA).at(-1);
t(r.fait === 'plancher-accepte' && W.fc.appels.length === nIA && W.patronIA === 0, '« ✅ J\'accepte » : traité par le CODE (aucun appel au modèle, ni vendeur ni assistant)');
t(aA.nid === NUM_B && /le patron accepte Huile de coco à 1 000 F\. Je te le prépare/.test(corps(aA.m)), 'le client est prévenu par le numéro de la boutique : « ✅ Bonne nouvelle : le patron accepte Huile de coco à 1 000 F »');
t(/la prochaine fois j'accepte ce prix sans te déranger/.test(corps(vers(W, PATRON).at(-1).m)), 'le patron : « Noté… la prochaine fois j\'accepte ce prix sans te déranger »');
const appris = JSON.parse(W.convs['CHIC0001|' + PLANCHERS_TEL + '|patron']);
t(appris.px['6'] === 1000, 'la limite apprise est gardée côté serveur (Huile de coco : 1 000 F), jamais dans la boutique');
// La commande passe à ce prix.
W.plan.push(reponse([outil('creer_commande', { lignes: [{ article_id: '6', sorte_id: null, qte: 1, prix_unitaire: 1000, en_gros: false }], nom_client: 'Awa', livraison: null })]), reponse([texte('Voici ta commande.')]));
await traiterSur(ev(AWA, 'ok je prends', NUM_B), W.S);
t(W.props.some(p => p.type === 'commande' && p.data.lignes[0].px === 1000), 'Awa commande : la commande passe à 1 000 F (avant le correctif : refusée, la limite par défaut restait à 1 350)');
// Le client suivant : accepté sans question.
const nQ2 = vers(W, PATRON).length;
negocie(W, '6', 1000);
await traiterSur(ev(BERTIN, 'huile de coco 1000 ?', NUM_B), W.S);
t(dernierResultat(W).accepte === true && dernierResultat(W).prix === 1000 && vers(W, PATRON).length === nQ2, 'Bertin, le lendemain, propose 1 000 F : accepté tout de suite, le patron n\'est plus dérangé');
t(!W.fc.appels.some(a => /"px":\{|"refus":\{|ta limite|planchers/.test(J(a.corps))), '⚠️ la table des limites apprises et le message au patron ne sont jamais montrés au modèle');

// ── 3. « ❌ Non » ──
W = monde();
negocie(W, '2', 1600);   // Crème karité : 2 500 F, achat 1 500 → limite 2 250
await traiterSur(ev(AWA, 'la crème à 1600', NUM_B), W.S);
r = await traiterSur(ev(PATRON, '❌ Non', NUM_MB), W.S);
t(r.fait === 'plancher-refuse' && /ne peut pas descendre à 1 600 F pour Crème karité 250 ml\. Son meilleur prix : 2 250 F/.test(corps(vers(W, AWA).at(-1).m)), '« ❌ Non » : le client a le meilleur prix du patron (2 250 F)');
const nQ3 = vers(W, PATRON).length;
negocie(W, '2', 1600);
await traiterSur(ev(CLAIRE, 'crème 1600 ?', NUM_B), W.S);
t(vers(W, PATRON).length === nQ3 && 'contre_offre' in dernierResultat(W), 'Claire propose le MÊME prix : le patron n\'est pas redérangé, la contre-offre habituelle');

// ── 4. Jamais… ──
W = monde();
negocie(W, '2', 1400);   // sous le prix d'achat (1 500)
await traiterSur(ev(AWA, 'crème 1400', NUM_B), W.S);
t(!vers(W, PATRON).length && 'contre_offre' in dernierResultat(W), 'jamais sous le prix d\'achat : pas de question, la contre-offre');
W = monde();
negocie(W, '6', 600);    // moins de la moitié du prix
await traiterSur(ev(AWA, 'huile 600', NUM_B), W.S);
t(!vers(W, PATRON).length, 'jamais pour moins de la moitié du prix');
W = monde({ patronIl: 25 * 3600e3 });
negocie(W, '6', 1000);
await traiterSur(ev(AWA, 'huile 1000', NUM_B), W.S);
t(!vers(W, PATRON).length && 'contre_offre' in dernierResultat(W), 'patron silencieux depuis 25 h (hors de la fenêtre gratuite) : aucune question payante, la contre-offre habituelle');
W = monde({ tel: '' });
negocie(W, '6', 1000);
await traiterSur(ev(AWA, 'huile 1000', NUM_B), W.S);
t(!W.envois.some(e => e.nid === NUM_MB), 'boutique sans numéro de patron : rien n\'est envoyé');
// Un « oui » du patron sans question en attente : son assistant habituel répond.
W = monde();
r = await traiterSur(ev(PATRON, 'oui', NUM_MB), W.S);
t(r.fait === 'patron' && W.patronIA === 1, 'un « oui » sans question en attente : l\'assistant du patron, comme avant');
// Une question de plus de 2 h : expirée.
W = monde();
negocie(W, '6', 1000);
await traiterSur(ev(AWA, 'huile 1000', NUM_B), W.S);
W.maint += 3 * 3600e3;
r = await traiterSur(ev(PATRON, '✅ J\'accepte', NUM_MB), W.S);
t(r.fait !== 'plancher-accepte' && !W.convs['CHIC0001|' + PLANCHERS_TEL + '|patron'], 'une question de plus de 2 h ne s\'applique plus (le client est parti)');

fin();
