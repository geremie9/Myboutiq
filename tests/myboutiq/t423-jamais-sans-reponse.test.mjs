// t423 — JAMAIS UN CLIENT SANS RÉPONSE (06/12/2026).
// Le patron a testé l'agent de Meta (Meta One) depuis un autre téléphone :
// 9 questions en un message → « TRANSFERT PAR L'IA » de toute la
// conversation, et RIEN côté client. Chez nous, une erreur avant le cerveau
// (base injoignable, vocal qui casse au téléchargement) faisait pareil : le
// message se perdait en silence. traiterSur() accuse réception et fait
// sonner le patron — sauf quand le silence est voulu (boutique éteinte,
// doublon, patron qui a repris la main).
import { compteur } from './lib.mjs';
import { fauxClaude, texte, reponse } from './agent/faux-claude.mjs';
import { boutiqueEnLigne } from './agent/faux-whatsapp.mjs';
import { lireWebhook, traiterSur, MSG_FILET } from '../../supabase/functions/agent/whatsapp.js';
import { repondre } from '../../supabase/functions/agent/cerveau.js';
import { repondrePatron } from '../../supabase/functions/agent/patron.js';
import { politique } from '../../supabase/functions/agent/recharge.js';
const { t, fin } = compteur('t423');
const J = (x) => JSON.stringify(x);
const NUM_B = '106540352242922', NUM_MB = '109876543210000';
let nId = 0;
const msgDe = (numeroId, de, m) => ({ object: 'whatsapp_business_account', entry: [{ id: 'W', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: numeroId }, contacts: [{ profile: { name: 'Awa' }, wa_id: de }], messages: [{ from: de, id: 'wamid.' + (++nId), timestamp: '1', ...m }] } }] }] });
const ev = (de, body, numeroId = NUM_B) => lireWebhook(msgDe(numeroId, de, { type: 'text', text: { body } }))[0];
const vocal = (de, id) => lireWebhook(msgDe(NUM_B, de, { type: 'audio', audio: { id, mime_type: 'audio/ogg' } }))[0];

function monde({ panne = null, actif = true } = {}) {
  const db = boutiqueEnLigne(); db.cfg.tel = '+237 699 88 77 66';
  const fc = fauxClaude(() => reponse([texte('La robe est à 8 000 F')]));
  const W = { envois: [], props: [], alertes: [], convs: {} };
  const casse = (ou) => { if (panne === ou) throw new Error('panne ' + ou); };
  W.S = {
    numero: async (id) => id === NUM_B ? { role: 'boutique', code: 'CHIC0001', jeton: 'J' } : id === NUM_MB ? { role: 'myboutiq', code: null, jeton: 'JM' } : null,
    boutique: async () => db,
    boutiquesDuPatron: async () => [{ code: 'CHIC0001', nom: db.cfg.nom, db }],
    lireConv: async (c, tel, canal) => W.convs[c + tel + canal] ? JSON.parse(W.convs[c + tel + canal]) : null,
    ecrireConv: async (c, tel, canal, conv) => { casse('ecrire'); W.convs[c + tel + canal] = J(conv); },
    politique: async () => politique({}, actif ? { actif: true } : null, {}),
    compter: async () => {},
    proposer: async (code, type, data) => { casse('proposer'); W.props.push({ code, type, data }); },
    alerter: async (code, a) => { W.alertes.push(a); },
    telecharger: async () => { casse('telecharger'); return { mime: 'audio/ogg', base64: 'QUJD' }; },
    transcrire: async () => 'la robe',
    envoyer: async (n, j, m) => { casse('envoyer'); W.envois.push(m.text ? m.text.body : '[image]'); },
    repondre: (a) => { casse('cerveau'); return repondre({ client: fc, ...a }); },
    repondrePatron: (a) => { casse('patron'); return repondrePatron({ client: fc, maintenant: Date.now(), ...a }); },
    cout: () => 0, maintenant: () => 1796380000000,
  };
  return W;
}

// 1. Tout va bien : une seule réponse, pas de filet.
let W = monde(), r = await traiterSur(ev('237677111111', 'la robe ?'), W.S);
t(r.fait === 'client' && W.envois.length === 1 && /8 000/.test(W.envois[0]), 'sans panne : la vraie réponse, une seule fois');

// 2. La base casse en écrivant la conversation (avant l'envoi) : le client reçoit l'accusé.
W = monde({ panne: 'ecrire' }); r = await traiterSur(ev('237677111111', 'la robe ?'), W.S);
t(r.fait === 'filet' && W.envois.length === 1 && W.envois[0] === MSG_FILET.client, '⚠️ base injoignable avant la réponse : le client reçoit « Bien reçu… le commerçant te répond »');
t(W.props.length === 1 && W.props[0].type === 'main' && /la robe/.test(W.props[0].data.resume), 'la caisse reçoit « à reprendre », avec le message du client');
t(W.alertes.length === 1, 'et le téléphone du patron sonne');

// 3. Le vocal casse au téléchargement : accusé quand même.
W = monde({ panne: 'telecharger' }); r = await traiterSur(vocal('237677111111', 'A1'), W.S);
t(r.fait === 'filet' && W.envois[0] === MSG_FILET.client && /vocal/.test(W.props[0].data.resume), '⚠️ un vocal qui casse : accusé, et le patron sait qu\'un vocal attend');

// 4. Le cerveau lui-même lève une erreur : accusé.
W = monde({ panne: 'cerveau' }); r = await traiterSur(ev('237677111111', 'bonjour'), W.S);
t(r.fait === 'filet' && W.envois.length === 1, 'le cerveau qui plante : accusé');

// 6. Une erreur APRÈS une réponse envoyée : pas de second message.
W = monde({ panne: 'proposer' });
W.S.repondre = (a) => repondre({ client: fauxClaude(() => reponse([texte('Je préviens le commerçant')])), ...a }).then(x => ({ ...x, actions: [{ type: 'main', raison: 'autre', resume: 'x' }] }));
r = await traiterSur(ev('237677111111', 'remboursement'), W.S);
t(W.envois.length === 1 && W.envois[0] === 'Je préviens le commerçant', '⚠️ la caisse injoignable au moment de « je préviens le commerçant » : le client a SA vraie réponse, une seule fois');

// 7. Silences voulus : boutique éteinte, numéro inconnu → rien.
W = monde({ actif: false }); r = await traiterSur(ev('237677111111', 'la robe ?'), W.S);
t(r.fait === 'eteinte' && W.envois.length === 0, 'boutique pas allumée : MyVendeur se tait, comme avant');
W = monde({ panne: 'ecrire', actif: false }); r = await traiterSur(ev('237677111111', 'la robe ?'), W.S);
t(W.envois.length === 0, '⚠️ boutique éteinte + panne : toujours rien (le filet ne parle pas à sa place)');
W = monde({ panne: 'ecrire' }); r = await traiterSur(ev('237677111111', 'x', '999'), W.S);
t(W.envois.length === 0, 'numéro inconnu : rien');

// 8. WhatsApp lui-même injoignable : pas d'exception qui remonte.
W = monde({ panne: 'envoyer' }); let ok = true;
try { r = await traiterSur(ev('237677111111', 'la robe ?'), W.S); } catch { ok = false; }
t(ok && r.fait === 'filet', 'WhatsApp injoignable : le filet n\'explose pas (le message suivant sera traité)');

// 9. Le patron sur le numéro MyBoutiQ : un message d'excuse, pas de « commande à reprendre ».
W = monde({ panne: 'patron' }); r = await traiterSur(ev('237699887766', 'combien j\'ai vendu ?', NUM_MB), W.S);
t(r.fait === 'filet' && W.envois[0] === MSG_FILET.patron && W.props.length === 0, 'le patron : « réessaie dans une minute », rien dans la caisse');

// 10. Le texte du client dans l'alerte reste court et sans balise.
W = monde({ panne: 'ecrire' }); await traiterSur(ev('237677111111', '<script>x</script>' + 'a'.repeat(400)), W.S);
t(W.props[0].data.resume.length < 220 && !/[<>]/.test(W.props[0].data.resume), 'le message du client recopié pour le patron : coupé court, sans < >');
fin();
