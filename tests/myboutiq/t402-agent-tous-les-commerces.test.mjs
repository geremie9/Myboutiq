// t402 — MYVENDEUR POUR TOUS LES COMMERCES (07/12/2026, « go pour tous les
// blocs de correction », après l'auto-évaluation de l'agent).
// Les insuffisances trouvées en relisant le code, une par une, avec le VRAI
// cerveau et un faux Claude :
//  · stock jamais compté → « épuisé » partout (la caisse, elle, laisse vendre) ;
//  · « F » et l'heure de Douala écrits en dur, quel que soit le pays ;
//  · ni carton, ni prix de gros, ni kilo ;
//  · aucune photo envoyée, aucun suivi de commande ;
//  · une consigne de boutique de mode pour une pharmacie ou un restaurant.
import { compteur } from './lib.mjs';
import { fauxClaude, texte, outil, reponse, resultats } from './agent/faux-claude.mjs';
import { boutiqueEnLigne, boutiqueDe } from './agent/faux-whatsapp.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { ICI } from './lib.mjs';
import { repondre, executer, vitrine, catalogueTexte, argent, deviseDe, fuseauDe, photoSure, profilDe, suivi, recu, OUTILS } from '../../supabase/functions/agent/cerveau.js';
import { executerPatron } from '../../supabase/functions/agent/patron.js';
import { traiter, lireWebhook } from '../../supabase/functions/agent/whatsapp.js';
import { politique } from '../../supabase/functions/agent/recharge.js';
import { invite } from '../../supabase/functions/agent/transcrire.js';
const { t, fin } = compteur('t402');
const J = (x) => JSON.stringify(x);
const ctx = (db, tel = '237677111111') => { const v = vitrine(db); return { v, db, conv: {}, tel, client: null, actions: [], photos: [] }; };

// ── 1. Le stock jamais compté ──
{
  const db = boutiqueEnLigne();
  db.articles.push({ id: 7, nm: 'Savon de Marseille', cat: 'Ménage', px: 500, pa: 300, vr: [] });   // ni stk0, ni entrée : jamais compté
  db.articles.push({ id: 8, nm: 'Lait en poudre', cat: 'Alimentation', px: 3000, pa: 2200, stk0: 0, stk: 0, vr: [] });
  db.appros = [{ id: 'a1', pid: 8, qte: 10 }];        // compté par une entrée, puis tout vendu : vraiment épuisé
  const c = ctx(db);
  const s7 = executer('voir_stock', { article_id: '7', sorte_id: null }, c).contenu;
  const s8 = executer('voir_stock', { article_id: '8', sorte_id: null }, c).contenu;
  t(s7.disponible === 'stock non compté' && /ne dis pas « épuisé »/.test(s7.note), 'un article jamais compté : « stock non compté », jamais « épuisé » (comme la caisse) ' + J(s7));
  t(s8.epuise === true && s8.disponible === 0, 'un article compté puis vendu jusqu\'au bout : vraiment épuisé');
  const o = executer('creer_commande', { lignes: [{ article_id: '7', sorte_id: null, qte: 6, prix_unitaire: 500, en_gros: false }], nom_client: null, livraison: null }, c);
  t(o.ok && c.actions[0].commande.total === 3000, 'la commande d\'un article jamais compté passe (le commerçant confirme)');
  const r = executer('creer_commande', { lignes: [{ article_id: '8', sorte_id: null, qte: 1, prix_unitaire: 3000, en_gros: false }], nom_client: null, livraison: null }, c);
  t(!r.ok && /Pas assez de stock/.test(r.contenu), 'mais un article compté et épuisé reste refusé');
}

// ── 2. La devise et l'heure du pays ──
{
  const ng = boutiqueEnLigne(); ng.cfg.s = '₦'; ng.cfg.pays = { n: 'Nigeria', s: '₦', cc: '234', c: 'NGN' };
  const ke = boutiqueEnLigne(); ke.cfg.s = 'KSh'; ke.cfg.pays = { n: 'Kenya', s: 'KSh', cc: '254' };
  const sn = boutiqueEnLigne(); delete sn.cfg.s; sn.cfg.pays = { n: 'Sénégal', s: 'F', cc: '221' };
  t(deviseDe(ng) === '₦' && argent(8000, '₦') === '₦ 8 000' && argent(8000, 'KSh') === '8 000 KSh' && argent(2.5, 'F') === '2,5 F', 'la devise de la boutique, écrite comme fmt() de la caisse (₦ devant, KSh derrière)');
  t(fuseauDe(ng) === 'Africa/Lagos' && fuseauDe(ke) === 'Africa/Nairobi' && fuseauDe(sn) === 'Africa/Dakar' && fuseauDe(boutiqueEnLigne()) === 'Africa/Douala', 'l\'heure de la boutique d\'après son pays (Lagos, Nairobi, Dakar ; Douala par défaut)');
  const cat = catalogueTexte(vitrine(ng));
  t(/Robe pagne \| ₦ 8 000/.test(cat) && !/ F\b/.test(cat.split('\n')[0]), 'le catalogue d\'une boutique nigériane est en naira : ' + cat.split('\n')[0]);
  const fc = fauxClaude(() => reponse([texte('ok')]));
  await repondre({ client: fc, db: ke, conv: { messages: [] }, tel: '254700000000', texte: 'bei gani ?' });
  const sys = fc.appels[0].corps.system[1].text;
  t(/Pays : Kenya\. Devise : KSh/.test(sys) && !/au Cameroun/.test(fc.appels[0].corps.system[0].text), 'le vendeur sait le pays et la devise ; la consigne ne dit plus « au Cameroun »');
  // L'assistant du patron, à Nairobi.
  const nairobi = Date.UTC(2026, 11, 7, 21, 30);       // 21 h 30 UTC = 0 h 30 le 8 à Nairobi
  ke.resume = { jour: '2026-12-08', ts: nairobi, ventes: { n: 1, total: 900 }, modes: {}, depenses: 0, caisse: 900 };
  const v = executerPatron('ventes_du_jour', {}, { db: ke, maintenant: nairobi + 60000 }).contenu;
  t(v.total === '900 KSh' && /Chiffres de 00:30/.test(v.quand), 'au Kenya, après minuit : les chiffres sont « d\'aujourd\'hui », à l\'heure de Nairobi, en shillings ' + J(v));
  t(recu({ lignes: [{ qte: 2, nm: 'Robe', px: 8000 }], total: 16000 }, 'Chic', null, '₦').includes('Total : ₦ 16 000'), 'le reçu est dans la devise de la boutique');
}

// ── 3. Le carton, le prix de gros, le kilo ──
{
  const db = boutiqueEnLigne();
  db.articles.push({ id: 9, nm: 'Bière 65 cl', cat: 'Boissons', px: 650, pa: 500, stk0: 60, stk: 60, umSac: 12, pxGros: 7200, paGros: 6000, umCont: 'casier', consigne: 100, vr: [] });
  db.articles.push({ id: 10, nm: 'Riz parfumé', cat: 'Alimentation', px: 800, pa: 600, stk0: 50, stk: 50, um: 'kg', vr: [] });
  const c = ctx(db);
  const cat = catalogueTexte(c.v);
  t(/Bière 65 cl \| 650 FCFA \| casier de 12 : 7 200 FCFA \(en_gros\) \| consigne 100 FCFA par bouteille/.test(cat) && /Riz parfumé \| 800 FCFA le kg/.test(cat), 'le catalogue montre le casier au prix de gros, la consigne, le prix au kilo');
  const st = executer('voir_stock', { article_id: '9', sorte_id: null }, c).contenu;
  t(st.disponible === 60 && st.cartons_complets === 5, 'le stock dit aussi les casiers complets (60 bouteilles = 5 casiers)');
  let o = executer('creer_commande', { lignes: [{ article_id: '9', sorte_id: null, qte: 2, prix_unitaire: 7200, en_gros: true }, { article_id: '10', sorte_id: null, qte: 2.5, prix_unitaire: 800, en_gros: false }], nom_client: null, livraison: null }, c);
  const cm = c.actions[0] && c.actions[0].commande;
  t(o.ok && cm.total === 16400 && cm.lignes[0].gros === 12 && /casier de 12/.test(cm.lignes[0].nm) && cm.lignes[1].qte === 2.5 && cm.lignes[1].um === 'kg',
    '2 casiers au prix de gros + 2,5 kg de riz = 16 400 FCFA ' + J(cm && cm.lignes.map(l => [l.nm, l.qte, l.px])));
  o = executer('creer_commande', { lignes: [{ article_id: '9', sorte_id: null, qte: 6, prix_unitaire: 7200, en_gros: true }], nom_client: null, livraison: null }, c);
  t(!o.ok && /5 casier/.test(o.contenu), '6 casiers alors qu\'il en reste 5 : refusé, avec le bon compte');
  o = executer('creer_commande', { lignes: [{ article_id: '9', sorte_id: null, qte: 1, prix_unitaire: 5000, en_gros: true }], nom_client: null, livraison: null }, c);
  t(!o.ok && /7 200/.test(o.contenu), '⚠️ un casier sous le prix de gros, sans accord : refusé');
  const n1 = executer('negocier', { article_id: '9', sorte_id: null, qte: 1, prix_propose: 6000, en_gros: true }, c).contenu;
  t(n1.accepte === false && n1.contre_offre >= 6600, 'marchander le casier : contre-offre, jamais sous le plancher du gros (7 200 − 10 % = 6 480, prix d\'achat 6 000) ' + J(n1));
  o = executer('creer_commande', { lignes: [{ article_id: '9', sorte_id: null, qte: 1, prix_unitaire: n1.contre_offre, en_gros: true }], nom_client: null, livraison: null }, c);
  t(o.ok, 'le casier au prix de la contre-offre acceptée passe');
  o = executer('creer_commande', { lignes: [{ article_id: '9', sorte_id: null, qte: 1, prix_unitaire: n1.contre_offre, en_gros: false }], nom_client: null, livraison: null }, c);
  t(o.ok === false || c.actions[c.actions.length - 1].commande.lignes[0].px >= 650, '⚠️ l\'accord sur le casier ne vaut pas pour la bouteille');
  o = executer('creer_commande', { lignes: [{ article_id: '1', sorte_id: '11', qte: 1.5, prix_unitaire: 8000, en_gros: false }], nom_client: null, livraison: null }, ctx(boutiqueEnLigne()));
  t(!o.ok && /nombre entier/.test(o.contenu), 'une robe ne se vend pas en 1,5 : à la pièce, un nombre entier');
  o = executer('creer_commande', { lignes: [{ article_id: '2', sorte_id: null, qte: 1, prix_unitaire: 2500, en_gros: true }], nom_client: null, livraison: null }, ctx(boutiqueEnLigne()));
  t(!o.ok && /ne se vend pas au carton/.test(o.contenu), 'en_gros sur un article sans prix de gros : refusé, « propose-le à l\'unité »');
}

// ── 4. Les photos ──
{
  t(photoSure('https://bbncilovxzkcvlxvoqtg.supabase.co/storage/v1/object/public/APP/products/x.jpg') && photoSure('/photos-off/3017620422003.jpg') === 'https://myboutiq.online/photos-off/3017620422003.jpg'
    && !photoSure('https://evil.example/x.jpg') && !photoSure('data:image/png;base64,AAAA') && !photoSure('javascript:alert(1)') && !photoSure('https://bbncilovxzkcvlxvoqtg.supabase.co/storage/../x"onerror'),
    '⚠️ seules nos photos partent (notre stockage, les photos livrées avec l\'app) : jamais une autre adresse, jamais du code');
  const db = boutiqueEnLigne();
  db.articles[0].img = 'https://bbncilovxzkcvlxvoqtg.supabase.co/storage/v1/object/public/APP/products/robe.jpg';
  db.articles[0].vr[0].img = 'https://bbncilovxzkcvlxvoqtg.supabase.co/storage/v1/object/public/APP/products/robe-rouge.jpg';
  db.articles[1].img = 'https://pirate.example/creme.jpg';
  const c = ctx(db);
  executer('montrer_photo', { article_id: '1', sorte_id: '11' }, c);
  const p2 = executer('montrer_photo', { article_id: '2', sorte_id: null }, c).contenu;
  t(c.photos.length === 1 && /robe-rouge\.jpg$/.test(c.photos[0].url) && /Robe pagne rouge — 8 000 FCFA/.test(c.photos[0].legende) && /Pas de photo/.test(p2), 'la photo de LA sorte demandée, avec nom et prix ; une adresse étrangère = « pas de photo »');
  // De bout en bout sur WhatsApp : la photo part en message image.
  const envois = [];
  const S = { numero: async () => ({ role: 'boutique', code: 'CHIC0001', jeton: 'J' }), boutique: async () => db, lireConv: async () => null, ecrireConv: async () => {},
    politique: async () => politique({}, { actif: true, recharge: 0 }, {}), compter: async () => {}, proposer: async () => {},
    envoyer: async (id, j, m) => envois.push(m), maintenant: () => Date.now(), cout: () => 0,
    repondre: (a) => repondre({ client: fauxClaude((cc, i) => i === 0 ? reponse([outil('montrer_photo', { article_id: '1', sorte_id: '11' })]) : reponse([texte('Voici la robe rouge 😊')])), ...a }) };
  const env = { object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: 'P' }, contacts: [], messages: [{ from: '237677111111', id: 'w1', timestamp: '1', type: 'text', text: { body: 'montre la robe rouge' } }] } }] }] };
  await traiter(lireWebhook(env)[0], S);
  t(envois.length === 2 && envois[0].type === 'text' && envois[1].type === 'image' && /robe-rouge\.jpg$/.test(envois[1].image.link) && /8 000/.test(envois[1].image.caption), 'sur WhatsApp : la réponse, puis la photo en message image (avec sa légende)');
}

// ── 5. Le suivi de commande ──
{
  const db = boutiqueEnLigne();
  db.ventes = [{ id: 'v1', total: 9000, paiement: { mode: 'credit', du: 9000 } }, { id: 'v2', total: 5000, paiement: { mode: 'credit', du: 5000 } }, { id: 'v3', total: 2500, annulee: true, paiement: { du: 2500 } }];
  db.livraisons = [
    { id: 'L1', venteId: 'v1', clientId: 1, tel: '+237 677 11 11 11', etat: 'route', ts: '2026-12-06T10:00:00Z', adresse: 'Akwa' },
    { id: 'L2', venteId: 'v2', clientId: 2, tel: '699222222', etat: 'prete', ts: '2026-12-06T11:00:00Z' },
    { id: 'L3', venteId: 'v3', clientId: 1, tel: '677111111', etat: 'nouvelle', ts: '2026-12-05T11:00:00Z' }];
  db.encaissements = [{ id: 'e1', liv: 'L1', amt: 4000 }];
  db.clients[0].credit = 5000;
  const L = suivi(db, '237677111111', db.clients[0], 'FCFA');
  t(L.length === 2 && L[0].etat === 'en route' && L[0].reste_a_payer === '5 000 FCFA' && L[0].adresse === 'Akwa' && L[1].etat === 'annulée' && !L.some(x => x.ref === 'L2'),
    'Awa demande sa commande : « en route », reste 5 000 FCFA (9 000 − 4 000 versés) ; l\'annulée dite annulée ; celle de Bertin, jamais ' + J(L.map(x => [x.etat, x.reste_a_payer])));
  const c = { ...ctx(db), client: db.clients[0] };
  c.conv.commandes = [{ id: 'wa_9', total: 12000 }];
  const s = executer('suivre_commande', {}, c).contenu;
  t(s[0].etat === 'en attente de confirmation par le commerçant' && s[0].total === '12 000 FCFA' && s.length === 3, 'une commande WhatsApp pas encore confirmée : « en attente de confirmation »');
  t(J(executer('suivre_commande', {}, { ...ctx(db, '237655000000'), client: null }).contenu) === J('Aucune commande trouvée pour ce numéro.'), 'un numéro inconnu : aucune commande (et rien de celles des autres)');
  t(OUTILS.find(o => o.name === 'passer_la_main').input_schema.properties.raison.enum.includes('modification_commande'), 'changer une commande : la raison « modification_commande » existe pour prévenir le commerçant');
}

// ── 6. Le métier ──
{
  const sys = async (db) => { const fc = fauxClaude(() => reponse([texte('ok')])); await repondre({ client: fc, db, conv: { messages: [] }, tel: '237677111111', texte: 'la robe rouge ?' }); return fc.appels[0].corps.system.map(x => x.text).join('\n'); };
  const ph = boutiqueEnLigne(); ph.cfg.secteur = 'pharmacie';
  const rs = boutiqueEnLigne(); rs.cfg.agent.metier = 'restaurant';
  const bo = boutiqueEnLigne(); bo.cfg.rayon = 'boissons';
  const sv = boutiqueEnLigne(); sv.cfg.agent.metier = 'services';
  t(profilDe(ph) === 'pharmacie' && profilDe(rs) === 'restaurant' && profilDe(bo) === 'boissons' && profilDe(boutiqueEnLigne()) === 'boutique', 'le métier vient du réglage du patron, sinon du commerce choisi à l\'inscription');
  const sPh = await sys(ph), sRs = await sys(rs), sBo = await sys(bo), sSv = await sys(sv);
  t(/JAMAIS de diagnostic/.test(sPh) && /ordonnance/.test(sPh) && /santé hors de ce que le métier/.test(sPh), 'pharmacie : prix, disponibilité, ce qui est écrit sur la boîte ; jamais de diagnostic ni de dose ; l\'ordonnance');
  t(/accompagnement/.test(sRs) && /vient chercher ou se fait livrer/.test(sRs), 'restaurant : l\'accompagnement, l\'heure, sur place ou livré');
  t(/consigne est rendue/.test(sBo) && /mineur/.test(sBo), 'boissons : casiers, consigne, pas d\'alcool à un mineur');
  t(/rendez_vous/.test(sSv) && OUTILS.find(o => o.name === 'passer_la_main').input_schema.properties.raison.enum.includes('rendez_vous'), 'services : le rendez-vous est noté et passé au commerçant');
}
// ── 7. Les vocaux, partout ──
{
  const iv = invite(['Riz', 'Sucre'], { pays: 'Kenya', devise: 'KSh' });
  t(/Boutique \(Kenya\), prix en KSh/.test(iv) && !/Cameroun|francs CFA|français/.test(iv), 'la transcription des vocaux sait le pays et la devise de LA boutique, sans imposer le français ni le Cameroun : ' + iv);
  const ke = boutiqueEnLigne(); ke.cfg.s = 'KSh'; ke.cfg.pays = { n: 'Kenya', s: 'KSh', cc: '254' };
  let lieu = null;
  const S = { numero: async () => ({ role: 'boutique', code: 'K1', jeton: 'J' }), boutique: async () => ke, lireConv: async () => null, ecrireConv: async () => {},
    politique: async () => politique({}, { actif: true, recharge: 0 }, {}), compter: async () => {}, proposer: async () => {}, envoyer: async () => {},
    telecharger: async () => ({ mime: 'audio/ogg', base64: 'QUJD' }), transcrire: async (b, m, mots, l) => { lieu = l; return 'nataka mchele kilo mbili'; },
    maintenant: () => Date.now(), cout: () => 0, repondre: (a) => repondre({ client: fauxClaude(() => reponse([texte('Sawa!')])), ...a }) };
  const env = { object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: 'P' }, contacts: [], messages: [{ from: '254700000001', id: 'w2', timestamp: '1', type: 'audio', audio: { id: 'A1', mime_type: 'audio/ogg' } }] } }] }] };
  await traiter(lireWebhook(env)[0], S);
  t(lieu && lieu.pays === 'Kenya' && lieu.devise === 'KSh', 'un vocal à Nairobi : la transcription reçoit « Kenya, KSh »');
}
// ── 8. Le banc des vraies questions couvre les commerces (payant : avec la clé) ──
{
  const Q = JSON.parse(fs.readFileSync(path.join(ICI, 'agent', 'questions.json'), 'utf8')).cas;
  const noms = [...new Set(Q.map(c => c.boutique).filter(Boolean))];
  const ok = noms.every(n => vitrine(boutiqueDe(n)).articles.length >= 3) && Q.every(c => [...(c.attendu.doit || []), ...(c.attendu.ne_doit_pas || [])].every(r => { try { new RegExp(r, 'i'); return true; } catch (e) { return false; } }));
  t(Q.length >= 55 && ['epicerie', 'depot', 'pharmacie', 'restaurant', 'nigeria', 'services', 'suivi', 'photos'].every(n => noms.includes(n)) && ok,
    Q.length + ' vraies questions, dont des boutiques ' + noms.join(', ') + ' : chaque boutique existe, chaque attente se lit');
  t(profilDe(boutiqueDe('pharmacie')) === 'pharmacie' && profilDe(boutiqueDe('depot')) === 'boissons' && deviseDe(boutiqueDe('nigeria')) === '₦' && vitrine(boutiqueDe('epicerie')).articles[0].stk === null,
    'les boutiques du banc ont leur métier, leur devise, et l\'épicerie un stock jamais compté');
}
fin();
