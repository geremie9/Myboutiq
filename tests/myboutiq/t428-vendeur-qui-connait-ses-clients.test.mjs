// t428 — 25.01 : « COMME LA DERNIÈRE FOIS », LES SIGNAUX D'ARNAQUE, LA VOIX,
// LE LIEN DE PAIEMENT, LA VENTE À CRÉDIT DEPUIS WHATSAPP (le patron, 06/12/2026,
// « go pour tout », après l'évaluation des dix pistes).
// Le vrai cerveau, la vraie porte WhatsApp, un faux Claude, de faux Azure et
// CamPay (aucun appel ne sort). La voix et le paiement restent FERMÉS sans
// clés : ici on vérifie ce qu'ils feront, et qu'ils ne mentent jamais.
import { compteur } from './lib.mjs';
import { fauxClaude, texte, outil, reponse } from './agent/faux-claude.mjs';
import { boutiqueEnLigne } from './agent/faux-whatsapp.mjs';
import { repondre, outilsPour, reglages, derniersAchats } from '../../supabase/functions/agent/cerveau.js';
import { repondrePatron, preparerOperation, hacherCodeWa } from '../../supabase/functions/agent/patron.js';
import { lireWebhook, traiterSur } from '../../supabase/functions/agent/whatsapp.js';
import { texteParlable, langueDuTexte, ssml, synthAzure, VOIX_DEFAUT } from '../../supabase/functions/agent/voix.js';
import { jetonCampay, lienCampay, verifierSignatureCampay } from '../../supabase/functions/agent/campay.js';
import { politique } from '../../supabase/functions/agent/recharge.js';
const { t, fin } = compteur('t428');
const J = (x) => JSON.stringify(x);
const scenario = (...tours) => { let i = 0; return fauxClaude(() => tours[Math.min(i++, tours.length - 1)]); };

// ── 1. « Comme la dernière fois » ──
let db = boutiqueEnLigne();
db.ventes = [{ id: 'v1', date: '01/12/2026', clientId: 1, total: 16000, lignes: [{ pid: 5, vid: 52, nm: 'Chaussures dame 41', qte: 1, px: 12000 }, { pid: 2, vid: 0, nm: 'Crème karité 250 ml', qte: 2, px: 2500 }] }];
let conv = { messages: [], historique: [{ ts: Date.UTC(2026, 11, 4), total: 8000, lignes: [{ id: '1', vid: '11', nm: 'Robe pagne rouge', qte: 1, px: 8000 }] }], profil: { notes: ['taille M'] } };
let fc = scenario(reponse([outil('derniere_commande', {})]), reponse([texte('La même robe rouge ?')]));
await repondre({ client: fc, db, conv, tel: '237677111111', texte: 'comme la dernière fois' });
const dc = JSON.parse(fc.appels[1].corps.messages.at(-1).content[0].content);
t(dc.derniers_achats[0].ou === 'WhatsApp' && dc.derniers_achats[0].lignes[0].nom === 'Robe pagne rouge' && dc.derniers_achats[1].ou === 'boutique' && dc.derniers_achats[1].lignes[0].nom === 'Chaussures dame 41', 'derniere_commande : la commande WhatsApp ET l\'achat à la caisse (par le numéro), les plus récents d\'abord');
t(J(dc.preferences) === '["taille M"]' && /vérifie le stock/.test(dc.note), 'avec ses préférences, et la consigne de revérifier stock et prix du jour');
t(derniersAchats(db, { messages: [] }, '237600000000', null).length === 0, 'un numéro inconnu : rien (jamais les achats d\'un autre)');
fc = scenario(reponse([outil('noter_preference', { preference: 'pointure 41' }), outil('noter_preference', { preference: 'Pointure 41' })]), reponse([texte('ok')]));
await repondre({ client: fc, db, conv, tel: '237677111111', texte: 'je fais du 41' });
t(J(conv.profil.notes) === '["taille M","Pointure 41"]', 'noter_preference garde la préférence, sans doublon');

// ── 2. Les signaux d'arnaque ──
db = boutiqueEnLigne(); conv = { messages: [], commandes: [{ id: 'wa_1', total: 8000, lignes: [] }] };
const capture = (montant) => scenario(reponse([outil('passer_la_main', { raison: 'paiement_a_verifier', resume: 'capture', montant_vu: montant })]), reponse([texte('Je vérifie')]));
let r = await repondre({ client: capture(5000), db, conv, tel: '237677111111', texte: 'voilà la capture' });
t(r.actions.some(a => a.raison === 'arnaque' && /La capture montre 5 000 FCFA, la commande fait 8 000 FCFA/.test(a.resume)), '⚠️ montant de la capture ≠ commande : le patron est prévenu');
await repondre({ client: capture(null), db, conv, tel: '237677111111', texte: 'encore' });
r = await repondre({ client: capture(null), db, conv, tel: '237677111111', texte: 'et encore' });
t(r.actions.some(a => a.raison === 'arnaque' && /3 preuves de paiement en 10 minutes/.test(a.resume)) && conv.journal.some(j => j.t === 'alerte'), '⚠️ 3 « preuves » en 10 minutes : alerte au patron et au journal');

// ── 3. Ce que le client a regardé (pour la relance du jour) ──
db = boutiqueEnLigne(); conv = { messages: [] };
await repondre({ client: scenario(reponse([outil('voir_stock', { article_id: '3', sorte_id: null })]), reponse([texte('oui')])), db, conv, tel: '237677111111', texte: 'la perruque ?' });
t(conv.interet && conv.interet.articles[0].nm === 'Perruque lisse', 'voir_stock note ce que le client regarde');
await repondre({ client: scenario(reponse([outil('creer_commande', { lignes: [{ article_id: '3', sorte_id: null, qte: 1, prix_unitaire: 15000, en_gros: false }], nom_client: null, livraison: null })]), reponse([texte('noté')])), db, conv, tel: '237677111111', texte: 'je la prends' });
t(conv.interet === null && conv.historique.length === 1, 'il commande : plus rien à relancer, et la commande est gardée pour « la dernière fois »');
t(reglages({ cfg: { agent: { missions: ['repondre', 'relances'] } } }).missions.includes('relances'), 'la mission « relances » se coche (la relance n\'a lieu que si la boutique l\'a choisie)');

// ── 4. La voix (Azure) ──
t(texteParlable('👋 La robe est à 8 000 F ! https://x.y/z') === 'La robe est à 8 000 francs !' && langueDuTexte('Thank you, your order is ready') === 'en' && langueDuTexte('Merci, ta commande est prête') === 'fr', 'ce qui se dit : sans émoji ni adresse, « 8 000 francs », la langue reconnue');
t(!/<script>/.test(ssml('<script>x</script>', 'fr-FR-DeniseNeural', 'fr')) && /&lt;script&gt;/.test(ssml('<script>x</script>', 'v', 'fr')), 'le texte est échappé dans le SSML');
let vu = null;
const ogg = new Uint8Array(400).fill(7);
const fAz = async (url, o) => { vu = { url, o }; return { ok: true, arrayBuffer: async () => ogg.buffer }; };
let son = await synthAzure('CLE', 'westeurope', 'Thank you, your order is ready', { fetchFn: fAz });
t(son && son.length === 400 && vu.url === 'https://westeurope.tts.speech.microsoft.com/cognitiveservices/v1' && vu.o.headers['X-Microsoft-OutputFormat'] === 'ogg-24khz-16bit-mono-opus' && vu.o.body.includes(VOIX_DEFAUT.en), 'Azure : un OGG/Opus (lu comme un vocal par WhatsApp), voix anglaise pour un texte anglais');
t(await synthAzure('', 'westeurope', 'x', { fetchFn: fAz }) === null && await synthAzure('CLE', 'evil.com/x', 'x', { fetchFn: fAz }) === null && await synthAzure('CLE', 'westeurope', 'x', { fetchFn: async () => ({ ok: false }) }) === null, 'sans clé, région louche ou erreur : rien (le texte suffit)');

// ── 5. Le lien de paiement (CamPay) ──
const fCp = async (url, o) => url.endsWith('/token/') ? { ok: true, json: async () => ({ token: 'TOK' }) } : { ok: true, json: async () => ({ link: JSON.parse(o.body).external_reference === 'mauvais' ? 'https://evil.com/pay' : 'https://www.campay.net/pay/abc' }) };
t(await jetonCampay('https://demo.campay.net/api', 'u', 'p', { fetchFn: fCp }) === 'TOK' && await jetonCampay('x', '', 'p', { fetchFn: fCp }) === null, 'CamPay : le jeton, jamais sans identifiants');
t(await lienCampay('b', 'TOK', { montant: 8000, reference: 'abcdef123456' }, { fetchFn: fCp }) === 'https://www.campay.net/pay/abc', 'le lien CamPay');
t(await lienCampay('b', 'TOK', { montant: 50, reference: 'abcdef123456' }, { fetchFn: fCp }) === null && await lienCampay('b', 'TOK', { montant: 8000, reference: 'a b' }, { fetchFn: fCp }) === null, 'montant ou référence impossibles : pas de lien');
const fEvil = async (url) => url.endsWith('/token/') ? { ok: true, json: async () => ({ token: 'T' }) } : { ok: true, json: async () => ({ link: 'https://campay.net.evil.com/x' }) };
t(await lienCampay('b', 'T', { montant: 8000, reference: 'abcdef123456' }, { fetchFn: fEvil }) === null, '⚠️ un lien qui ne mène pas chez CamPay est refusé');
const jwt = async (charge, cle, alg = 'HS256') => { const b = (o) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); const h = b({ alg, typ: 'JWT' }), p = b(charge);
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(cle), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(h + '.' + p))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return h + '.' + p + '.' + s; };
const bon = await jwt({ ref: 'x' }, 'CLEWH');
t(J(await verifierSignatureCampay(bon, 'CLEWH')) === '{"ref":"x"}', 'webhook : la bonne signature est acceptée');
t(await verifierSignatureCampay(bon, 'AUTRE') === null && await verifierSignatureCampay(bon.slice(0, -2) + 'xx', 'CLEWH') === null && await verifierSignatureCampay(await jwt({ ref: 'x' }, 'CLEWH', 'none'), 'CLEWH') === null && await verifierSignatureCampay('', 'CLEWH') === null,
  '⚠️ une autre clé, une signature modifiée, alg « none », ou rien : refusé (personne ne marque une commande payée à notre place)');
t(outilsPour(reglages(boutiqueEnLigne()), {}).every(o => o.name !== 'lien_paiement') && outilsPour(reglages(boutiqueEnLigne()), { paiementLien: true }).some(o => o.name === 'lien_paiement'), 'l\'outil lien_paiement n\'existe que si le paiement est ouvert pour la boutique');

// ── 6. La porte : vocal en retour, lien envoyé par le code ──
const NUM_B = '106540352242922', NUM_MB = '109876543210000'; let nId = 0;
const msg = (de, m, numeroId = NUM_B) => lireWebhook({ object: 'whatsapp_business_account', entry: [{ id: 'W', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: numeroId }, contacts: [], messages: [{ from: de, id: 'wamid.' + (++nId), timestamp: '1', ...m }] } }] }] })[0];
function monde(fc) {
  const db = boutiqueEnLigne(); db.cfg.tel = '+237 699 88 77 66';
  const W = { envois: [], props: [], liens: [], sons: [], convs: {}, codes: {}, db };
  W.S = { numero: async (id) => id === NUM_B ? { role: 'boutique', code: 'CHIC0001', jeton: 'JB' } : { role: 'myboutiq', code: null, jeton: 'JM' },
    boutique: async () => db, boutiquesDuPatron: async () => [{ code: 'CHIC0001', nom: db.cfg.nom, db }],
    lireConv: async (c, tel, k) => W.convs[c + tel + k] ? JSON.parse(W.convs[c + tel + k]) : null, ecrireConv: async (c, tel, k, v) => { W.convs[c + tel + k] = J(v); },
    politique: async () => politique({}, { actif: true }, {}), compter: async () => {}, alerter: async () => {},
    proposer: async (code, type, data) => { W.props.push({ code, type, data }); return 'aaaaaaaa-bbbb-cccc-dddd-' + String(W.props.length).padStart(12, '0'); },
    envoyer: async (n, j, m) => { W.envois.push(m); },
    repondre: (a) => repondre({ client: fc, ...a }), repondrePatron: (a) => repondrePatron({ client: fc, maintenant: 1796380000000, ...a }),
    telecharger: async () => ({ mime: 'audio/ogg', base64: 'QUJD' }), transcrire: async () => 'tu as la crème karité',
    synthese: async (numeroId, jeton, txt) => { W.sons.push([numeroId, txt]); return 'MEDIA42'; },
    paiementActif: async () => true,
    creerLienPaiement: async (code, propId, c) => { W.liens.push([propId, c.total]); return propId ? 'https://www.campay.net/pay/xyz' : null; },
    commandesEnAttente: async () => [], reservations: async () => ({}),
    verifierCodeWa: async (code, s) => (await hacherCodeWa(s, 'sel')) === W.codes[code] ? { ok: true } : { ok: false, motif: 'faux', reste: 2 },
    cout: () => 0, maintenant: () => 1796380000000 };
  return W;
}
let W = monde(scenario(reponse([texte('Oui, la crème karité est là, 2 500 F.')])));
await traiterSur(msg('237677111111', { type: 'audio', audio: { id: 'A1', mime_type: 'audio/ogg' } }), W.S);
const audio = W.envois.find(m => m.type === 'audio');
t(audio && audio.audio.id === 'MEDIA42' && W.sons[0][1] === 'Oui, la crème karité est là, 2 500 F.', 'le client a parlé : la réponse part AUSSI en vocal (sans l\'écho « J\'ai entendu »)');
W = monde(scenario(reponse([texte('Oui, 2 500 F.')])));
await traiterSur(msg('237677111111', { type: 'text', text: { body: 'tu as la crème karité ?' } }), W.S);
t(!W.envois.some(m => m.type === 'audio') && W.sons.length === 0, 'il a écrit : réponse écrite seulement (le vocal coûte, on ne l\'envoie pas pour rien)');
W = monde(scenario(reponse([outil('creer_commande', { lignes: [{ article_id: '2', sorte_id: null, qte: 2, prix_unitaire: 2500, en_gros: false }], nom_client: 'Awa', livraison: null }), outil('lien_paiement', {})]), reponse([texte('Voici ton lien.')])));
await traiterSur(msg('237677111111', { type: 'text', text: { body: 'je prends 2 crèmes, je paie maintenant' } }), W.S);
const lien = W.envois.map(m => m.text ? m.text.body : '').find(b => /campay/.test(b));
t(W.liens.length === 1 && W.liens[0][0] === 'aaaaaaaa-bbbb-cccc-dddd-000000000001' && W.liens[0][1] === 5000 && /💳 Pour payer 5 000 F par Orange Money ou MTN MoMo : https:\/\/www\.campay\.net\/pay\/xyz/.test(lien), 'le lien est créé par le CODE, lié à la commande de la caisse (sa référence), pour le bon montant');
W = monde(scenario(reponse([outil('creer_commande', { lignes: [{ article_id: '2', sorte_id: null, qte: 1, prix_unitaire: 2500, en_gros: false }], nom_client: null, livraison: null }), outil('lien_paiement', {})]), reponse([texte('ok')])));
W.S.creerLienPaiement = async () => null;
await traiterSur(msg('237677111111', { type: 'text', text: { body: 'je prends 1, lien svp' } }), W.S);
t(W.envois.some(m => m.text && /Le paiement en ligne ne marche pas à l'instant/.test(m.text.body)), 'pas de lien possible : il le dit, sans jamais inventer d\'adresse');

// ── 7. La vente à crédit, préparée sur WhatsApp ──
db = boutiqueEnLigne();
let o = preparerOperation('preparer_vente_credit', { client: 'awa', articles: [{ article: 'creme karite', sorte: null, quantite: 3 }, { article: 'robe', sorte: 'rouge', quantite: 1 }], echeance: '2026-12-11' }, { db });
t(o.ok && o.op.data.total === 15500 && o.op.data.lignes.length === 2 && /Dette : 4 500 FCFA → 20 000 FCFA/.test(o.op.resume) && /avant le 11\/12\/2026/.test(o.op.resume), 'vente à crédit : articles, total, dette avant → après, échéance');
t(!preparerOperation('preparer_vente_credit', { client: 'inconnu', articles: [{ article: 'creme', sorte: null, quantite: 1 }], echeance: null }, { db }).ok
  && /Pas assez de stock/.test(preparerOperation('preparer_vente_credit', { client: 'awa', articles: [{ article: 'perruque lisse', sorte: null, quantite: 9 }], echeance: null }, { db }).contenu), 'client inconnu ou stock insuffisant : refusé');
W = monde(scenario(reponse([outil('preparer_vente_credit', { client: 'bertin', articles: [{ article: 'huile de coco', sorte: null, quantite: 2 }], echeance: null })]), reponse([texte('ok')])));
W.codes.CHIC0001 = await hacherCodeWa('482917', 'sel');
await traiterSur(msg('237699887766', { type: 'text', text: { body: 'Bertin a pris 2 huiles de coco à crédit' } }, NUM_MB), W.S);
await traiterSur(msg('237699887766', { type: 'text', text: { body: '✅ Confirmer' } }, NUM_MB), W.S);
await traiterSur(msg('237699887766', { type: 'text', text: { body: '482917' } }, NUM_MB), W.S);
const pc = W.props.find(p => p.type === 'commande');
t(pc && pc.data.credit && pc.data.credit.clientId === 2 && pc.data.lignes[0].qte === 2 && pc.data.total === 3000 && /Enregistrer la vente à crédit/.test(W.envois.at(-1).text.body), 'avec ✅ + code : la vente attend dans « Commandes WhatsApp », prête à encaisser (une VRAIE vente, pas écrite par le serveur)');
fin();
