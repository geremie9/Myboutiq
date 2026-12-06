// t426 — MYVENDEUR : LES 8 CORRECTIONS ET LES ÉCRITURES DEPUIS WHATSAPP
// (le patron, 06/12/2026 : « et si son téléphone est éteint ? », puis « je
// peux tout enregistrer dans MyBoutiQ depuis mon WhatsApp… avec un mot de
// passe » — « go pour tout »).
// Le VRAI cerveau, le vrai assistant du patron, la vraie porte WhatsApp, un
// faux Claude. On vérifie ce qui protège le commerçant : le stock réservé
// (pas deux fois la dernière robe), le code WhatsApp jamais gardé ni montré
// au modèle, 3 essais faux = bloqué, rien n'est enregistré sans ✅ + code.
import { compteur } from './lib.mjs';
import { fauxClaude, texte, outil, reponse } from './agent/faux-claude.mjs';
import { boutiqueEnLigne } from './agent/faux-whatsapp.mjs';
import { repondre, sansIA, reservationsDe, vitrine, heureBoutique } from '../../supabase/functions/agent/cerveau.js';
import { repondrePatron, preparerOperation, codeWaValide, hacherCodeWa, executerToutes, OUTILS_PATRON } from '../../supabase/functions/agent/patron.js';
import { lireWebhook, traiterSur, BOUTONS_RECU } from '../../supabase/functions/agent/whatsapp.js';
import { politique } from '../../supabase/functions/agent/recharge.js';
const { t, fin } = compteur('t426');
const J = (x) => JSON.stringify(x);

// ── 1. Sans l'IA : un salut, le bouton du reçu ──
let db = boutiqueEnLigne(), v = vitrine(db);
t(/Bonjour ! Ici Chic Akwa\. Que cherches-tu/.test(sansIA('Bonjour maman 🙏', {}, v)) && /Hello! This is Chic Akwa/.test(sansIA('good morning', {}, v)), 'un salut tout seul : réponse écrite par le code (français, anglais)');
t(sansIA('Bonjour, la robe rouge est à combien ?', {}, v) === null && sansIA('ok', {}, v) === null, 'un salut AVEC une question part au modèle');
t(/bien notée/.test(sansIA('✅ C\'est bon', { commandes: [{ id: 'x' }] }, v)) && sansIA('✅ C\'est bon', {}, v) === null, 'le bouton « C\'est bon » du reçu : réponse gratuite (seulement s\'il y a une commande)');
let fc = fauxClaude(() => reponse([texte('ne doit pas être appelé')]));
let conv = { messages: [] }, r = await repondre({ client: fc, db, conv, tel: '237677111111', texte: 'Bonsoir' });
t(fc.appels.length === 0 && r.unites === 0 && r.arret === 'sans_ia' && conv.messages.length === 2, 'dans la boucle : aucun appel payant, compté 0, la conversation garde le fil');

// ── 2. Le stock réservé par les commandes en attente ──
const props = [{ data: { lignes: [{ id: '1', vid: '11', qte: 2, px: 8000 }] } }, { data: { lignes: [{ id: '2', vid: null, qte: 1, gros: 12 }] } }];
const res = reservationsDe(props);
t(res['1/11'] === 2 && res['2'] === 12, 'les commandes en attente comptées : sorte et carton (12 pièces) ' + J(res));
v = vitrine(db, { '1/11': 3 });
const robe = v.articles.find(a => a.id === '1').vr.find(s => s.id === '11');
t(robe.stk === 0 && robe.reserve === 3, 'la dernière robe rouge réservée : disponible 0 pour le client suivant');
let n = 0;
fc = fauxClaude(() => { n++; return n === 1 ? reponse([outil('voir_stock', { article_id: '1', sorte_id: '11' }), outil('creer_commande', { lignes: [{ article_id: '1', sorte_id: '11', qte: 1, prix_unitaire: 8000, en_gros: false }], nom_client: 'Bertin', livraison: null })]) : reponse([texte('ok')]); });
conv = { messages: [] };
r = await repondre({ client: fc, db, conv, tel: '237699222222', texte: 'je prends la robe rouge', reserve: { '1/11': 3 } });
const rs = JSON.parse(fc.appels[1].corps.messages.at(-1).content[0].content), rc = fc.appels[1].corps.messages.at(-1).content[1];
t(rs.disponible === 0 && rs.reserve_par_commandes_en_attente === 3 && /vient d'être réservée/.test(rs.note), 'voir_stock le dit : « la dernière vient d\'être réservée »');
t(rc.is_error && /Pas assez de stock/.test(rc.content) && !r.actions.some(a => a.type === 'commande'), '⚠️ la commande sur une robe réservée est REFUSÉE par le code');
t(conv.journal.some(j => j.t === 'refus' && /Robe pagne rouge/.test(j.txt)), 'et le journal le note : « Commande refusée : … »');

// ── 3. L'heure de la boutique, quand il y a des horaires ──
db = boutiqueEnLigne(); db.cfg.agent.horaires = '8 h – 20 h, fermé le dimanche'; db.cfg.pays = { cc: '237' };
fc = fauxClaude(() => reponse([texte('ok')]));
await repondre({ client: fc, db, conv: { messages: [] }, tel: '237677111111', texte: 'la robe rouge ?', maintenant: Date.UTC(2026, 11, 6, 21, 10) });
const sys = fc.appels[0].corps.messages.filter(m => m.role === 'system').map(m => m.content).join(' ');
t(/Il est dimanche 22 h 10 \(heure de la boutique\)/.test(sys) && /quand sa commande sera confirmée/.test(sys), 'avec des horaires : « Il est dimanche 22 h 10 » (heure de Douala) — ' + heureBoutique(db, Date.UTC(2026, 11, 6, 21, 10)));
t(!/Il est dimanche/.test(J(fc.appels[0].corps.system)), 'jamais dans le préfixe en cache (le cache ne saute pas)');

// ── 4. Le journal : remise, contre-offre, commande, main ──
db = boutiqueEnLigne(); n = 0;
fc = fauxClaude(() => { n++; return n === 1 ? reponse([outil('negocier', { article_id: '3', sorte_id: null, qte: 1, prix_propose: 14000, en_gros: false }), outil('negocier', { article_id: '2', sorte_id: null, qte: 1, prix_propose: 1000, en_gros: false }), outil('passer_la_main', { raison: 'reclamation', resume: 'colis abîmé' })]) : reponse([texte('ok')]); });
conv = { messages: [] }; await repondre({ client: fc, db, conv, tel: '237677111111', texte: 'fais-moi un prix' });
const jt = conv.journal.map(j => j.t);
t(jt.includes('remise') && jt.includes('contre') && jt.includes('main') && /Perruque lisse à 14 000 FCFA au lieu de 15 000 FCFA \(−7 %\)/.test(conv.journal[0].txt), 'le journal note la remise (−7 %), la contre-offre et la main passée : ' + conv.journal[0].txt);

// ── 5. Les opérations préparées ──
db = boutiqueEnLigne();
let o = preparerOperation('preparer_arrivage', { article: 'creme karite', sorte: null, quantite: 10, en_cartons: false, prix_achat_total: 15000 }, { db });
t(o.ok && o.op.type === 'arrivage' && o.op.data.qty === 10 && o.op.data.paU === 1500 && /Stock : 20 → 30/.test(o.op.resume), 'arrivage : article retrouvé sans accent, stock avant → après, prix d\'achat par pièce');
o = preparerOperation('preparer_arrivage', { article: 'robe', sorte: null, quantite: 2, en_cartons: false, prix_achat_total: null }, { db });
t(!o.ok && /Quelle sorte de Robe pagne/.test(o.contenu), 'une robe à sortes sans la sorte : il demande laquelle, n\'invente pas');
o = preparerOperation('preparer_remboursement', { client: 'bertin', montant: 15000, mode: 'mtn' }, { db });
t(o.ok && o.op.data.amt === 12000 && /rends-lui 3 000/.test(o.op.resume), 'remboursement plus grand que la dette : borné à la dette, « rends-lui 3 000 »');
o = preparerOperation('preparer_article', { nom: 'Crème Karité 250 ml', prix: 2000, prix_achat: null, stock: null }, { db });
t(!o.ok && /existe déjà/.test(o.contenu), 'un article qui existe déjà : refusé (pas de doublon)');
o = preparerOperation('confirmer_commande', { client: null }, { db, commandes: [{ id: 'a', data: { nom: 'Awa', total: 8000, tel: '237677111111', lignes: [] } }, { id: 'b', data: { nom: 'Bertin', total: 2500, tel: '237699222222', lignes: [] } }] });
t(!o.ok && /Plusieurs commandes en attente/.test(o.contenu), 'deux commandes en attente et pas de nom : il demande laquelle');
t(executerToutes('preparer_depense', {}, { boutiques: [] }).ok === false, 'sur « toutes mes boutiques » : aucune écriture, il demande UNE boutique');
t(OUTILS_PATRON.filter(x => /^preparer_|confirmer_commande|annuler_operation/.test(x.name)).length === 8 && !OUTILS_PATRON.some(x => /suppr|effac|clotur|mot_de_passe|code_wa/.test(x.name)), '8 outils d\'écriture (25.01 : + vente à crédit) ; rien pour supprimer, effacer, clôturer ou changer un code');
t(codeWaValide('1234') && codeWaValide('000000') && codeWaValide('48291', '48291') && codeWaValide('12a4') && codeWaValide('482917', '123456') === null, 'code WhatsApp : 4 à 6 chiffres, ni 1234 ni 0000, différent du code de la caisse');
t(await hacherCodeWa('4829', 'sel1') === await hacherCodeWa('4829', 'sel1') && await hacherCodeWa('4829', 'sel1') !== await hacherCodeWa('4829', 'sel2'), 'le code est haché avec un sel par boutique');

// ── 6. La porte WhatsApp, côté patron : ✅ puis le code ──
const NUM_MB = '109876543210000', NUM_B = '106540352242922'; let nId = 0;
const ev = (de, body, numeroId = NUM_MB) => lireWebhook({ object: 'whatsapp_business_account', entry: [{ id: 'W', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: numeroId }, contacts: [{ profile: { name: 'Marie' }, wa_id: de }], messages: [{ from: de, id: 'wamid.' + (++nId), timestamp: '1', type: 'text', text: { body } }] } }] }] })[0];
function monde(script) {
  const db = boutiqueEnLigne(); db.cfg.tel = '+237 699 88 77 66';
  const W = { envois: [], props: [], alertes: [], convs: {}, codes: {}, conf: [], fc: fauxClaude(script || (() => reponse([texte('ok')]))), maint: 1796380000000, db };
  W.S = {
    numero: async (id) => id === NUM_MB ? { role: 'myboutiq', code: null, jeton: 'JM' } : id === NUM_B ? { role: 'boutique', code: 'CHIC0001', jeton: 'JB' } : null,
    boutique: async () => db,
    boutiquesDuPatron: async () => [{ code: 'CHIC0001', nom: db.cfg.nom, db }],
    lireConv: async (c, tel, canal) => W.convs[c + tel + canal] ? JSON.parse(W.convs[c + tel + canal]) : null,
    ecrireConv: async (c, tel, canal, cv) => { W.convs[c + tel + canal] = J(cv); },
    politique: async () => politique({}, { actif: true }, {}),
    compter: async () => {},
    proposer: async (code, type, data) => { W.props.push({ code, type, data }); },
    alerter: async (code, a) => { W.alertes.push(a); },
    envoyer: async (nid, j, m) => { W.envois.push(m); },
    repondre: (a) => repondre({ client: W.fc, ...a }),
    repondrePatron: (a) => repondrePatron({ client: W.fc, maintenant: W.maint, ...a }),
    commandesEnAttente: async () => [{ id: '11111111-2222-3333-4444-555555555555', data: { nom: 'Awa', total: 8000, tel: '237677111111', lignes: [{ qte: 1, nm: 'Robe pagne rouge' }] } }],
    reservations: async () => ({}),
    confirmerCommande: async (code, d) => { W.conf.push(d); return { envoye: true }; },
    annulerOp: async () => 'annulee',
    verifierCodeWa: async (code, s) => {
      const c = W.codes[code]; if (!c) return { ok: false, motif: 'absent' };
      if (c.bloque) return { ok: false, motif: 'bloque' };
      if (await hacherCodeWa(s, 'sel') === c.hash) { c.essais = 0; return { ok: true }; }
      c.essais++; if (c.essais >= 3) { c.bloque = true; return { ok: false, motif: 'bloque', vientDeBloquer: true }; }
      return { ok: false, motif: 'faux', reste: 3 - c.essais };
    },
    cout: () => 0, maintenant: () => W.maint,
  };
  return W;
}
const corps = (m) => m.text ? m.text.body : m.interactive ? m.interactive.body.text : '';
const PATRON = '237699887766';
let W = monde((c, i) => i === 0 ? reponse([outil('preparer_depense', { libelle: 'Transport marchandise', montant: 2000, depuis_la_caisse: true })]) : reponse([texte('Voilà le récapitulatif.')]));
W.codes.CHIC0001 = { hash: await hacherCodeWa('482917', 'sel'), essais: 0 };
await traiterSur(ev(PATRON, 'Note une dépense de 2000 pour le transport'), W.S);
let m = W.envois.at(-1);
t(m.type === 'interactive' && /💸 Dépense : Transport marchandise — 2 000 FCFA/.test(corps(m)) && m.interactive.action.buttons.map(b => b.reply.title).join('|') === '✅ Confirmer|❌ Annuler', 'récapitulatif écrit par le code, avec ✅ Confirmer / ❌ Annuler');
t(W.props.length === 0, 'rien n\'est enregistré avant le ✅ et le code');
await traiterSur(ev(PATRON, '✅ Confirmer'), W.S);
t(/Tape ton code WhatsApp/.test(corps(W.envois.at(-1))) && W.fc.appels.length === 2, '✅ → « tape ton code », sans appel au modèle');
await traiterSur(ev(PATRON, '111111'), W.S);
t(/Code faux\. Encore 2 essais/.test(corps(W.envois.at(-1))) && W.props.length === 0, 'code faux : refusé, « encore 2 essais »');
await traiterSur(ev(PATRON, 'mon code 482917'), W.S);
t(W.props.length === 1 && W.props[0].type === 'op' && W.props[0].data.op === 'depense' && W.props[0].data.amt === 2000 && /^op/.test(W.props[0].data.id) && /Enregistré/.test(corps(W.envois.at(-1))), 'le bon code : l\'opération part à la caisse (« op »), avec son identifiant');
const tout = Object.values(W.convs).join(' ') + J(W.fc.appels);
t(!/482917/.test(tout) && !/111111/.test(tout), '⚠️ le code n\'est JAMAIS gardé dans la conversation ni envoyé au modèle');
t(/Par WhatsApp : 💸 Dépense/.test(Object.values(W.convs).join(' ')), 'et le journal note l\'opération faite par WhatsApp');
await traiterSur(ev(PATRON, '482917'), W.S);
t(/Aucune opération à confirmer/.test(corps(W.envois.at(-1))) && W.props.length === 1, 'un code tapé sans opération : rien ne part, rien n\'est gardé');

// 3 essais faux → bloqué, le téléphone du patron sonne
W = monde((c, i) => i % 2 === 0 ? reponse([outil('preparer_prix', { article: 'perruque lisse', sorte: null, nouveau_prix: 14000 })]) : reponse([texte('ok')]));
W.codes.CHIC0001 = { hash: await hacherCodeWa('482917', 'sel'), essais: 0 };
await traiterSur(ev(PATRON, 'Le prix de la perruque passe à 14000'), W.S);
await traiterSur(ev(PATRON, 'oui'), W.S);
for (const c of ['000001', '000002', '000003']) await traiterSur(ev(PATRON, c), W.S);
t(/bloqué pendant 1 h/.test(corps(W.envois.at(-1))) && W.alertes.some(a => /3 essais faux/.test(a.titre)) && W.props.length === 0, '⚠️ 3 codes faux : bloqué 1 h, le téléphone du patron sonne, rien n\'est enregistré');

// ❌ Annuler, et l'expiration après 10 min
W = monde((c, i) => i === 0 ? reponse([outil('preparer_article', { nom: 'Pagne super wax', prix: 15000, prix_achat: 11000, stock: 6 })]) : reponse([texte('ok')]));
await traiterSur(ev(PATRON, 'Ajoute le pagne super wax à 15000'), W.S);
await traiterSur(ev(PATRON, '❌ Annuler'), W.S);
t(/Annulé : rien n'est enregistré/.test(corps(W.envois.at(-1))), '❌ Annuler : rien n\'est enregistré');
W = monde((c, i) => i === 0 ? reponse([outil('preparer_depense', { libelle: 'Loyer', montant: 50000, depuis_la_caisse: false })]) : reponse([texte('ok')]));
W.codes.CHIC0001 = { hash: await hacherCodeWa('482917', 'sel'), essais: 0 };
await traiterSur(ev(PATRON, 'Loyer 50000 payé'), W.S);
W.maint += 11 * 60e3;
await traiterSur(ev(PATRON, '✅ Confirmer'), W.S);
t(!/Tape ton code/.test(corps(W.envois.at(-1))) && W.props.length === 0, 'un récapitulatif de plus de 10 min a expiré : ✅ ne suffit plus');

// Confirmer une commande : le client est prévenu
W = monde((c, i) => i === 0 ? reponse([outil('confirmer_commande', { client: 'awa' })]) : reponse([texte('ok')]));
W.codes.CHIC0001 = { hash: await hacherCodeWa('482917', 'sel'), essais: 0 };
await traiterSur(ev(PATRON, 'Confirme la commande d\'Awa'), W.S);
t(/Confirmer la commande de Awa \(8 000 FCFA\)/.test(corps(W.envois.at(-1))), 'confirmer une commande : récapitulatif avec le client et le total');
await traiterSur(ev(PATRON, 'ok'), W.S); await traiterSur(ev(PATRON, '482917'), W.S);
t(W.conf.length === 1 && W.conf[0].propId === '11111111-2222-3333-4444-555555555555' && /Awa a reçu le message/.test(corps(W.envois.at(-1))), 'avec le code : la commande est confirmée et le client prévenu');
t(W.props.length === 0, '(une confirmation ne crée pas d\'opération de caisse)');

// ── 7. Côté client : reçu avec boutons, écho du vocal ──
W = monde((c, i) => i === 0 ? reponse([outil('creer_commande', { lignes: [{ article_id: '2', sorte_id: null, qte: 1, prix_unitaire: 2500, en_gros: false }], nom_client: 'Awa', livraison: 'Akwa' })]) : reponse([texte('C\'est noté !')]));
await traiterSur(ev('237677111111', 'je confirme 1 crème karité', NUM_B), W.S);
const recu = W.envois.find(x => x.type === 'interactive');
t(recu && /🧾 Chic Akwa — commande/.test(corps(recu)) && recu.interactive.action.buttons.map(b => b.reply.title).join('|') === BOUTONS_RECU.map(b => b.titre).join('|'), 'le reçu part avec « ✅ C\'est bon » / « ✏️ Modifier »');
W.fc = fauxClaude(() => reponse([texte('ne doit pas être appelé')]));
await traiterSur(ev('237677111111', '✅ C\'est bon', NUM_B), W.S);
t(W.fc.appels.length === 0 && /bien notée/.test(corps(W.envois.at(-1))), 'le bouton « C\'est bon » : réponse gratuite, sans le modèle');
W = monde(() => reponse([texte('Oui, j\'ai la crème.')]));
W.S.telecharger = async () => ({ mime: 'audio/ogg', base64: 'QUJD' }); W.S.transcrire = async () => 'tu as la crème karité';
await traiterSur(lireWebhook({ object: 'whatsapp_business_account', entry: [{ id: 'W', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: NUM_B }, contacts: [], messages: [{ from: '237677111111', id: 'wamid.v1', timestamp: '1', type: 'audio', audio: { id: 'A1', mime_type: 'audio/ogg' } }] } }] }] })[0], W.S);
t(/^🎤 J'ai entendu : « tu as la crème karité »\n\nOui, j'ai la crème\./.test(corps(W.envois.at(-1))), 'un vocal : « 🎤 J\'ai entendu : … » avec la transcription exacte, puis la réponse');
fin();
