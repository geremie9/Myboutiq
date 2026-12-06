// t396 — LA PORTE WHATSAPP (04/12/2026, « go pour tout »), prête pour
// l'accès Meta. De faux messages au format exact de l'API Cloud de Meta,
// le VRAI cerveau (cerveau.js), le vrai assistant du patron (patron.js) et
// un faux Claude. On vérifie ce qui protège le commerçant : la signature de
// Meta, le doublon que Meta renvoie, le patron qui reprend la main en
// coexistence, la boutique éteinte qui reste muette, les photos et vocaux,
// le numéro de MyBoutiQ qui ne parle qu'au vrai patron.
import { compteur } from './lib.mjs';
import { fauxClaude, texte, outil, reponse } from './agent/faux-claude.mjs';
import { boutiqueEnLigne } from './agent/faux-whatsapp.mjs';
import { signatureValide, verifierAbonnement, lireWebhook, traiter, messageTexte, SILENCE_PATRON_MS, alerte } from '../../supabase/functions/agent/whatsapp.js';
import { repondre } from '../../supabase/functions/agent/cerveau.js';
import { repondrePatron } from '../../supabase/functions/agent/patron.js';
import { politique } from '../../supabase/functions/agent/recharge.js';
const { t, fin } = compteur('t396');
const J = (x) => JSON.stringify(x);

// ── Un message au format de Meta ──
const NUM_BOUTIQUE = '106540352242922', NUM_MYBOUTIQ = '109876543210000';
const enveloppe = (numeroId, champ, valeur) => ({ object: 'whatsapp_business_account', entry: [{ id: 'WABA', changes: [{ field: champ, value: { messaging_product: 'whatsapp', metadata: { display_phone_number: '237690000000', phone_number_id: numeroId }, ...valeur } }] }] });
let nId = 0;
const msg = (de, m, nom = 'Awa') => enveloppe(NUM_BOUTIQUE, 'messages', { contacts: [{ profile: { name: nom }, wa_id: de }], messages: [{ from: de, id: 'wamid.' + (++nId), timestamp: '1796380000', ...m }] });
const textMsg = (de, body, nom) => msg(de, { type: 'text', text: { body } }, nom);

// ── 1. Lire ce que Meta envoie ──
let evs = lireWebhook(textMsg('237677111111', 'C\'est combien la robe rouge ?'));
t(evs.length === 1 && evs[0].type === 'message' && evs[0].numeroId === NUM_BOUTIQUE && evs[0].de === '237677111111' && evs[0].nom === 'Awa' && evs[0].texte.includes('robe rouge'), 'un message texte est lu : numéro de la boutique, client, nom, texte');
evs = lireWebhook(msg('237677111111', { type: 'image', image: { id: 'MEDIA1', mime_type: 'image/jpeg', caption: 'tu as ça ?' } }));
t(evs[0].media.type === 'image' && evs[0].media.id === 'MEDIA1' && evs[0].texte === 'tu as ça ?', 'une photo : l\'identifiant du média et sa légende');
evs = lireWebhook(msg('237677111111', { type: 'audio', audio: { id: 'MEDIA2', mime_type: 'audio/ogg; codecs=opus', voice: true } }));
t(evs[0].media.type === 'audio' && evs[0].media.id === 'MEDIA2', 'un vocal : l\'identifiant du média');
evs = lireWebhook(msg('237677111111', { type: 'location', location: { latitude: 4.0511, longitude: 9.7679, name: 'Akwa', address: 'Rue Joss' } }));
t(/📍 Ma position pour la livraison : Akwa, Rue Joss \(4\.05110, 9\.76790\)/.test(evs[0].texte), 'une position partagée devient l\'adresse de livraison : ' + evs[0].texte);
evs = lireWebhook(enveloppe(NUM_BOUTIQUE, 'messages', { statuses: [{ id: 'wamid.x', status: 'read' }] }));
t(evs.length === 0, 'les accusés de lecture sont ignorés');
evs = lireWebhook(enveloppe(NUM_BOUTIQUE, 'smb_message_echoes', { message_echoes: [{ from: '237690000000', to: '237677111111', id: 'wamid.e1', type: 'text', text: { body: 'Je m\'en occupe' } }] }));
t(evs.length === 1 && evs[0].type === 'echo' && evs[0].vers === '237677111111', 'coexistence : l\'écho d\'une réponse du patron est reconnu');
t(lireWebhook({ object: 'page', entry: [] }).length === 0 && lireWebhook(null).length === 0, 'autre chose que WhatsApp : rien');

// ── 2. La signature de Meta ──
const corps = J(textMsg('237677111111', 'bonjour'));
const signe = async (c, secret) => { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return 'sha256=' + Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(c)))).map(b => b.toString(16).padStart(2, '0')).join(''); };
const bonne = await signe(corps, 'secret-app');
t(await signatureValide(corps, bonne, 'secret-app'), 'la bonne signature est acceptée');
t(!(await signatureValide(corps, await signe(corps, 'autre'), 'secret-app')) && !(await signatureValide(corps + ' ', bonne, 'secret-app')), '⚠️ un autre secret, ou un corps modifié d\'un octet : refusé');
t(!(await signatureValide(corps, bonne, '')) && !(await signatureValide(corps, '', 'secret-app')) && !(await signatureValide(corps, 'sha256=zz', 'secret-app')), '⚠️ sans secret posé, sans signature ou signature mal formée : refusé (la porte reste fermée)');
t(verifierAbonnement('https://x/agent?hub.mode=subscribe&hub.verify_token=JV&hub.challenge=123', 'JV') === '123'
  && verifierAbonnement('https://x/agent?hub.mode=subscribe&hub.verify_token=faux&hub.challenge=123', 'JV') === null
  && verifierAbonnement('https://x/agent?hub.mode=subscribe&hub.verify_token=&hub.challenge=1', '') === null, 'vérification de l\'abonnement : le bon jeton rend le défi, un faux ou un jeton vide : refusé');

// ── 3. Traiter : un monde factice ──
function monde({ script, actif = true, patron = null } = {}) {
  const db = boutiqueEnLigne();
  db.cfg.tel = '+237 699 88 77 66';
  const fc = fauxClaude(script || (() => reponse([texte('La robe pagne rouge est à 8 000 F 😊')])));
  const W = { envois: [], props: [], alertes: [], comptes: [], convs: {}, telecharges: [], transcrits: [], fc, db,
    usage: { jour: { reponses: 0, images: 0 }, mois: { reponses: 0 } }, actif, maintenant: 1796380000000 };
  W.S = {
    numero: async (id) => id === NUM_BOUTIQUE ? { role: 'boutique', code: 'CHIC0001', jeton: 'J-BOUT' } : id === NUM_MYBOUTIQ ? { role: 'myboutiq', code: null, jeton: 'J-MB' } : null,
    boutique: async (code) => code === 'CHIC0001' ? db : null,
    boutiqueDuPatron: async (tel) => (patron !== false && String(tel).replace(/\D/g, '').slice(-9) === '699887766') ? { code: 'CHIC0001', db } : null,
    lireConv: async (c, tel, canal) => W.convs[c + '|' + tel + '|' + canal] ? JSON.parse(W.convs[c + '|' + tel + '|' + canal]) : null,
    ecrireConv: async (c, tel, canal, conv) => { W.convs[c + '|' + tel + '|' + canal] = J(conv); },
    politique: async () => politique({ plafond_jour: 300 }, W.actif ? { actif: true, recharge: 0 } : null, W.usage),
    compter: async (...a) => { W.comptes.push(a); },
    proposer: async (code, type, data) => { W.props.push({ code, type, data }); },
    alerter: async (code, a) => { W.alertes.push({ code, ...a }); if (W.pushEnPanne) throw new Error('push en panne'); },
    telecharger: async (id, jeton) => { W.telecharges.push([id, jeton]); return id === 'VIDE' ? null : { mime: id.startsWith('A') ? 'audio/ogg' : 'image/jpeg', base64: 'QUJD' }; },
    transcrire: async (b64, mime, mots) => { W.transcrits.push([mime, mots.length]); return W.transcription == null ? 'la robe rouge c\'est combien' : W.transcription; },
    envoyer: async (numeroId, jeton, m) => { W.envois.push({ numeroId, jeton, to: m.to, body: m.text ? m.text.body : m.interactive ? m.interactive.body.text : '', image: m.image || null }); },
    repondre: (a) => repondre({ client: fc, ...a }),
    repondrePatron: (a) => repondrePatron({ client: fc, maintenant: Date.now(), ...a }),
    cout: () => 0.0001,
    maintenant: () => W.maintenant,
  };
  return W;
}
const premier = (o) => lireWebhook(o)[0];

// Un client demande un prix.
let W = monde();
let r = await traiter(premier(textMsg('237677111111', 'C\'est combien la robe rouge ?')), W.S);
t(r.fait === 'client' && W.envois.length === 1 && W.envois[0].to === '237677111111' && W.envois[0].numeroId === NUM_BOUTIQUE && W.envois[0].jeton === 'J-BOUT' && W.envois[0].body.includes('8 000'),
  'un client écrit : MyVendeur répond depuis le numéro de LA boutique, avec son jeton');
t(W.comptes.length === 1 && W.comptes[0][0] === 'CHIC0001' && W.comptes[0][1] === 1, 'l\'usage est compté pour la boutique (1 réponse)');
const conv1 = JSON.parse(W.convs['CHIC0001|237677111111|client']);
t(conv1.nom === 'Awa' && conv1.messages.length === 2 && conv1.vus.length === 1, 'la conversation est gardée, avec le nom WhatsApp du client');
// Meta renvoie le même message : traité une seule fois.
const ev = premier(textMsg('237677111111', 'et la bleue ?'));
await traiter(ev, W.S); const n1 = W.envois.length;
r = await traiter(ev, W.S);
t(r.fait === 'doublon' && W.envois.length === n1, '⚠️ Meta renvoie le même message : une seule réponse');
// Un numéro inconnu de notre table : rien.
r = await traiter({ ...premier(textMsg('237677111111', 'x')), numeroId: '999' }, W.S);
t(r.fait === 'numero-inconnu' && W.envois.length === n1, 'un numéro qui n\'est pas dans notre table : on ne répond pas');

// Une commande : proposée à la caisse, reçu envoyé.
W = monde({ script: (c, i) => i === 0 ? reponse([outil('creer_commande', { lignes: [{ article_id: '2', sorte_id: null, qte: 2, prix_unitaire: 2500 }], nom_client: 'Awa', livraison: 'Akwa' })]) : reponse([texte('C\'est noté !')]) });
await traiter(premier(textMsg('237677111111', 'Je prends 2 crèmes karité, livrez à Akwa')), W.S);
t(W.props.length === 1 && W.props[0].type === 'commande' && W.props[0].data.total === 5000 && W.props[0].data.nomWhatsApp === 'Awa' && W.props[0].code === 'CHIC0001', 'la commande est PROPOSÉE à la caisse de la boutique (5 000 F, nom WhatsApp)');
t(W.envois.length === 2 && /Reçu MyBoutiQ/.test(W.envois[1].body), 'le client reçoit la réponse puis le reçu signé, en deux messages');
t(W.alertes.length === 1 && W.alertes[0].code === 'CHIC0001' && W.alertes[0].type === 'agt-commande' && W.alertes[0].titre === '🛒 Commande WhatsApp · 5 000 F' && /^Chic Akwa — Awa : 2 articles\./.test(W.alertes[0].message) && W.alertes[0].ref === W.props[0].data.id,
  'le téléphone du patron sonne : « 🛒 Commande WhatsApp · 5 000 F — Chic Akwa — Awa : 2 articles » (la boutique d\'abord) ' + J(W.alertes[0]));
W = monde({ script: (c, i) => i === 0 ? reponse([outil('creer_commande', { lignes: [{ article_id: '2', sorte_id: null, qte: 1, prix_unitaire: 2500 }], nom_client: 'Awa', livraison: null })]) : reponse([texte('Noté !')]) });
W.pushEnPanne = true;
await traiter(premier(textMsg('237677111111', 'Je prends une crème')), W.S);
t(W.props.length === 1 && W.envois.length === 2, '⚠️ push en panne : la commande arrive quand même à la caisse et le client a sa réponse');

// « Je veux parler au patron » : une alerte pour la caisse.
W = monde({ script: (c, i) => i === 0 ? reponse([outil('passer_la_main', { raison: 'reclamation', resume: 'Robe déchirée' })]) : reponse([texte('Je préviens la patronne.')]) });
await traiter(premier(textMsg('237677111111', 'La robe est déchirée, je veux être remboursée')), W.S);
t(W.props.length === 1 && W.props[0].type === 'main' && W.props[0].data.raison === 'reclamation' && W.props[0].data.tel === '237677111111', 'passer la main : la caisse reçoit une alerte « ce client veut le patron »');
t(W.alertes.length === 1 && W.alertes[0].type === 'agt-main' && W.alertes[0].titre === '🙋 Awa veut te parler' && W.alertes[0].message === 'Chic Akwa — Robe déchirée', 'et son téléphone sonne : « 🙋 Awa veut te parler — Chic Akwa — Robe déchirée »');
const piege = alerte('main', { nom: '<img src=x onerror=alert(1)>' + 'x'.repeat(60), resume: 'a\u0000b<script>' }, 'fr');
t(!/[<>]/.test(piege.titre + piege.message) && piege.titre.length < 50, '⚠️ un nom WhatsApp piégé : sans chevrons, coupé court ' + J(piege));
t(alerte('commande', { total: 12000, lignes: [{ qte: 1 }] }, 'en').titre === '🛒 WhatsApp order · 12 000 F', 'en anglais pour une boutique anglaise');

// ── 4. Coexistence : le patron répond lui-même ──
W = monde();
await traiter(premier(enveloppe(NUM_BOUTIQUE, 'smb_message_echoes', { message_echoes: [{ to: '237677111111', id: 'wamid.e2' }] })), W.S);
r = await traiter(premier(textMsg('237677111111', 'Ok merci, je passe demain')), W.S);
t(r.fait === 'silence-patron' && W.envois.length === 0 && W.fc.appels.length === 0, '⚠️ le patron vient de répondre lui-même : MyVendeur se tait (aucun appel payant)');
W.maintenant += SILENCE_PATRON_MS + 60000;
r = await traiter(premier(textMsg('237677111111', 'Vous êtes là ?')), W.S);
t(r.fait === 'client' && W.envois.length === 1, '2 h plus tard sans réponse du patron : MyVendeur reprend');

// ── 5. Boutique éteinte, recharge vide ──
W = monde({ actif: false });
r = await traiter(premier(textMsg('237677111111', 'la robe rouge ?')), W.S);
t(r.fait === 'eteinte' && W.envois.length === 0 && W.fc.appels.length === 0, 'boutique pas allumée : MyVendeur ne dit rien, le patron répond comme avant');
W = monde(); W.usage.jour.reponses = 300;
r = await traiter(premier(textMsg('237677111111', 'la robe rouge ?')), W.S);
t(W.fc.appels.length === 0 && W.envois.length === 1 && /Je vérifie/.test(W.envois[0].body), 'plafond du jour atteint : pas d\'appel payant, le client reçoit « je vérifie… je reviens vers toi » (06/12 : plus « je préviens le commerçant »)');

// ── 6. Photos et vocaux ──
W = monde({ script: (c) => { W.vu = c.messages[c.messages.length - 2] || c.messages[0]; return reponse([texte('C\'est notre robe pagne rouge !')]); } });
await traiter(premier(msg('237677111111', { type: 'image', image: { id: 'IMG1', mime_type: 'image/jpeg', caption: 'tu as ça ?' } })), W.S);
const contenu = W.fc.appels[0].corps.messages[0].content;
t(W.telecharges[0][0] === 'IMG1' && W.telecharges[0][1] === 'J-BOUT' && Array.isArray(contenu) && contenu[0].type === 'image' && contenu[1].text === 'tu as ça ?', 'une photo est téléchargée avec le jeton de la boutique et montrée au cerveau, avec sa légende');
t(W.comptes[0][1] === 1 && W.comptes[0][2] === 1, 'recharge : 1 réponse + 1 image');
W = monde();
await traiter(premier(msg('237677111111', { type: 'audio', audio: { id: 'AUD1', mime_type: 'audio/ogg' } })), W.S);
const u0 = W.fc.appels[0].corps.messages;
t(W.transcrits.length === 1 && W.transcrits[0][1] === 6 && u0[0].content.includes('robe rouge') && u0.some(m => m.role === 'system' && /vocal/.test(m.content)), 'un vocal est transcrit (avec les 6 noms d\'articles de la boutique) ; le cerveau sait que c\'est un vocal');
W = monde(); W.transcription = '';
r = await traiter(premier(msg('237677111111', { type: 'audio', audio: { id: 'AUD2', mime_type: 'audio/ogg' } })), W.S);
t(r.fait === 'vocal-illisible' && W.fc.appels.length === 0 && /écrire/.test(W.envois[0].body), 'vocal illisible : « tu peux me l\'écrire ? », sans appel payant');
W = monde();
r = await traiter(premier(msg('237677111111', { type: 'sticker', sticker: { id: 'S1' } })), W.S);
t(r.fait === 'type-inconnu' && W.envois.length === 1 && W.fc.appels.length === 0, 'un autocollant : une réponse polie, sans appel payant');

// ── 7. Une conversation qui se repose 24 h ──
W = monde();
await traiter(premier(textMsg('237677111111', 'la robe rouge ?')), W.S);
W.maintenant += 25 * 3600e3;
await traiter(premier(textMsg('237677111111', 'et aujourd\'hui ?')), W.S);
t(W.fc.appels[1].corps.messages.length === 1 && JSON.parse(W.convs['CHIC0001|237677111111|client']).nom === 'Awa', 'après 24 h : une page blanche (la réponse ne coûte pas l\'historique), le nom du client reste');

// ── 8. Le numéro de MyBoutiQ : le patron parle à sa caisse ──
W = monde({ script: (c, i) => i === 0 ? reponse([outil('dettes', { nom: null })]) : reponse([texte('Tes clients te doivent 16 500 F.')]) });
W.db.resume = null;
const mb = (de, body) => enveloppe(NUM_MYBOUTIQ, 'messages', { contacts: [{ profile: { name: 'Patron' }, wa_id: de }], messages: [{ from: de, id: 'wamid.' + (++nId), timestamp: '1', type: 'text', text: { body } }] });
r = await traiter(premier(mb('237699887766', 'Mes clients me doivent combien ?')), W.S);
t(r.fait === 'patron' && W.envois[0].numeroId === NUM_MYBOUTIQ && W.envois[0].jeton === 'J-MB' && W.envois[0].body.includes('16 500') && W.convs['CHIC0001|237699887766|patron'],
  'le patron écrit au numéro de MyBoutiQ : sa boutique est retrouvée par son numéro, l\'assistant lui répond');
W = monde({ patron: false });
r = await traiter(premier(mb('237655000111', 'combien j\'ai vendu ?')), W.S);
t(r.fait === 'pas-de-boutique' && W.fc.appels.length === 0 && /aucune boutique/.test(W.envois[0].body), '⚠️ un numéro inconnu au numéro de MyBoutiQ : aucun chiffre, aucun appel payant, un message pour se relier');
// ── 9. Un patron, plusieurs boutiques (06/12/2026) ──
{
  const dbA = boutiqueEnLigne(); dbA.cfg.tel = '+237 699 88 77 66'; dbA.cfg.nom = 'Chic Bonamoussadi';
  dbA.resume = { v: 1, jour: new Intl.DateTimeFormat('fr-CA', { timeZone: 'Africa/Douala' }).format(new Date()), ts: Date.now(), ventes: { n: 2, total: 64500 }, caisse: 30000, modes: {}, depenses: 0, vendeurs: [], bas: [], nbBas: 0, dettes: { total: 0, n: 0, top: [] } };
  const dbB = boutiqueEnLigne(); dbB.cfg.tel = '699887766'; dbB.cfg.nom = 'Chic Akwa';
  dbB.resume = { ...dbA.resume, ventes: { n: 1, total: 47500 }, caisse: 20000 };
  let appelsOutil = [];
  W = monde({ script: (c, i) => {
    const sys = c.system.map(x => x.text).join(' ');
    if (i % 2 === 0) return reponse([outil('ventes_du_jour', {})]);
    const res = JSON.parse(c.messages[c.messages.length - 1].content[0].content); appelsOutil.push({ sys, res });
    return reponse([texte('ok')]);
  } });
  // Rangées par nom : 1 = Chic Akwa (code B), 2 = Chic Bonamoussadi (code A), quel que soit l'ordre reçu.
  W.S.boutiquesDuPatron = async (tel) => String(tel).endsWith('699887766') ? [{ code: 'BONA0002', nom: 'Chic Bonamoussadi', db: dbA }, { code: 'AKWA0001', nom: 'Chic Akwa', db: dbB }] : [];
  r = await traiter(premier(mb('237699887766', 'Combien j\'ai vendu ?')), W.S);
  t(r.fait === 'quelle-boutique' && W.fc.appels.length === 0 && /2 boutiques : 1️⃣ Chic Akwa · 2️⃣ Chic Bonamoussadi/.test(W.envois[0].body), 'deux boutiques : « Laquelle ? 1️⃣ Chic Akwa · 2️⃣ Chic Bonamoussadi » — sans appel payant, rangées par nom');
  r = await traiter(premier(mb('237699887766', '2')), W.S);
  t(r.fait === 'patron' && appelsOutil.length === 1 && appelsOutil[0].res.total === '64 500 FCFA' && /Chic Bonamoussadi/.test(appelsOutil[0].sys),
    'il répond « 2 » : sa question gardée (« combien j\'ai vendu ? ») reçoit les chiffres de Chic Bonamoussadi, et seulement elle');
  r = await traiter(premier(mb('237699887766', 'et aujourd\'hui la caisse ?')), W.S);
  t(appelsOutil.length === 2 && appelsOutil[1].res.total === '64 500 FCFA', 'le choix est retenu pour la suite de la conversation');
  r = await traiter(premier(mb('237699887766', 'toutes : combien j\'ai vendu ?')), W.S);
  const tt = appelsOutil[2] && appelsOutil[2].res;
  t(tt && tt.toutes && tt.total === '112 000 FCFA' && tt.par_boutique.map(x => x.boutique + '=' + x.total).join('|') === 'Chic Akwa=47 500 FCFA|Chic Bonamoussadi=64 500 FCFA',
    '« toutes » : le total (112 000 F) puis chaque boutique ' + J(tt && tt.par_boutique.map(x => x.total)));
  r = await traiter(premier(mb('237699887766', 'boutique 1')), W.S);
  t(r.fait === 'choix' && /✅ Chic Akwa/.test(W.envois[W.envois.length - 1].body), '« boutique 1 » : on change, il le confirme sans appel payant');
  const convP = JSON.parse(W.convs['AKWA0001|237699887766|patron']);
  t(convP.choix === 'AKWA0001' && convP.messages.some(m => m.role === 'system' && /Chic Akwa/.test(m.content)), 'une seule conversation (sous la première boutique), le choix gardé par son code, le modèle prévenu du changement');
  W.S.boutiquesDuPatron = async () => [{ code: 'AKWA0001', nom: 'Chic Akwa', db: dbB }];
  r = await traiter(premier(mb('237699887766', 'combien ?')), W.S);
  t(r.fait === 'patron' && appelsOutil[appelsOutil.length - 1].res.total === '47 500 FCFA', 'une seule boutique : aucune question, il répond');
}
t(J(messageTexte('237677111111', 'x')) === J({ messaging_product: 'whatsapp', recipient_type: 'individual', to: '237677111111', type: 'text', text: { body: 'x', preview_url: false } }), 'le message envoyé a la forme de l\'API Cloud');
fin();
