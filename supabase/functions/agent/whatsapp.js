// ═══════════════════════════════════════════════════════════════════
//  agent — LA PORTE WHATSAPP (04/12/2026, « go pour tout »).
//
//  Prête pour le jour où l'accès Meta (Tech Provider, coexistence) arrive :
//  lire ce que Meta envoie, vérifier que c'est bien Meta, faire répondre
//  MyVendeur (un client écrit au numéro d'une boutique) ou l'assistant du
//  patron (le patron écrit au numéro de MyBoutiQ), puis renvoyer la réponse
//  et le reçu.
//
//  Sans dépendance, comme cerveau.js : tout ce qui parle au monde (base,
//  Meta, Claude, transcription) est donné par l'appelant (`services`).
//  Le banc t394 le joue avec de faux messages au format exact de Meta.
//
//  ⚠️ Rien de ce qui arrive n'est cru sur parole :
//   · la signature X-Hub-Signature-256 (HMAC-SHA256 du corps BRUT avec le
//     secret de l'app Meta) est vérifiée avant tout, en temps constant ;
//   · un même message renvoyé par Meta (il réessaie) n'est traité qu'une fois ;
//   · le numéro de la boutique vient de NOTRE table (agent_numeros), jamais
//     du message ;
//   · le texte d'un client reste une donnée (cerveau.js).
//  ⚠️ COEXISTENCE : quand le patron répond lui-même depuis son app WhatsApp
//  Business, Meta nous envoie un « écho » ; MyVendeur se tait alors pour ce
//  client pendant 2 h (puis reprend, si le patron ne répond plus).
// ═══════════════════════════════════════════════════════════════════

import { lireChoix, listeBoutiques } from './patron.js';
import { attente } from './cerveau.js';

export const SILENCE_PATRON_MS = 2 * 3600e3;
const VUS_MAX = 60;                 // identifiants de messages gardés pour l'anti-doublon
const fin9 = (s) => String(s || '').replace(/\D/g, '').slice(-9);

// ── La signature de Meta ──
const hex = (buf) => Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
export async function signatureValide(corpsBrut, entete, secret) {
  if (!secret || !entete || !/^sha256=[0-9a-f]{64}$/i.test(String(entete))) return false;
  const cle = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const attendu = hex(await crypto.subtle.sign('HMAC', cle, new TextEncoder().encode(corpsBrut)));
  const recu = String(entete).slice(7).toLowerCase();
  // Temps constant : on compare tout, sans sortir au premier écart.
  let d = attendu.length ^ recu.length;
  for (let i = 0; i < attendu.length; i++) d |= attendu.charCodeAt(i) ^ (recu.charCodeAt(i) || 0);
  return d === 0;
}

// ── La vérification de l'abonnement (GET, une fois, quand on branche le webhook) ──
export function verifierAbonnement(url, jetonVerif) {
  const p = new URL(url).searchParams;
  if (jetonVerif && p.get('hub.mode') === 'subscribe' && p.get('hub.verify_token') === jetonVerif) return p.get('hub.challenge') || '';
  return null;
}

// ── Ce que Meta envoie → des évènements simples ──
// Messages des clients (field « messages ») et échos du patron en
// coexistence (field « smb_message_echoes »). Les accusés de lecture et
// statuts sont ignorés.
export function lireWebhook(j) {
  const out = [];
  if (!j || j.object !== 'whatsapp_business_account' || !Array.isArray(j.entry)) return out;
  for (const e of j.entry) for (const ch of (Array.isArray(e && e.changes) ? e.changes : [])) {
    const v = ch && ch.value; if (!v) continue;
    const numeroId = String((v.metadata && v.metadata.phone_number_id) || '');
    if (ch.field === 'messages' && Array.isArray(v.messages)) {
      const noms = {};
      for (const c of Array.isArray(v.contacts) ? v.contacts : []) if (c && c.wa_id) noms[c.wa_id] = String((c.profile && c.profile.name) || '').slice(0, 40);
      for (const m of v.messages) {
        if (!m || !m.from || !m.id) continue;
        const ev = { type: 'message', numeroId, de: String(m.from), nom: noms[m.from] || '', id: String(m.id), quand: Number(m.timestamp) || 0, texte: '', media: null };
        if (m.type === 'text') ev.texte = String((m.text && m.text.body) || '');
        else if (m.type === 'image' && m.image) { ev.media = { type: 'image', id: String(m.image.id || ''), mime: String(m.image.mime_type || 'image/jpeg') }; ev.texte = String(m.image.caption || ''); }
        else if (m.type === 'audio' && m.audio) ev.media = { type: 'audio', id: String(m.audio.id || ''), mime: String(m.audio.mime_type || 'audio/ogg') };
        // La position partagée : le quartier de livraison, sans rien taper.
        else if (m.type === 'location' && m.location) ev.texte = '📍 Ma position pour la livraison : ' + [m.location.name, m.location.address].filter(Boolean).join(', ') + ' (' + Number(m.location.latitude).toFixed(5) + ', ' + Number(m.location.longitude).toFixed(5) + ')';
        else if (m.type === 'interactive' && m.interactive) ev.texte = String((m.interactive.button_reply && m.interactive.button_reply.title) || (m.interactive.list_reply && m.interactive.list_reply.title) || '');
        else if (m.type === 'button' && m.button) ev.texte = String(m.button.text || '');
        else ev.inconnu = String(m.type || '');
        out.push(ev);
      }
    }
    if (ch.field === 'smb_message_echoes' && Array.isArray(v.message_echoes)) {
      for (const m of v.message_echoes) if (m && m.to) out.push({ type: 'echo', numeroId, vers: String(m.to), id: String(m.id || '') });
    }
  }
  return out;
}

// ── Les messages à renvoyer, au format de l'API Cloud ──
export function messageTexte(vers, texte) {
  return { messaging_product: 'whatsapp', recipient_type: 'individual', to: String(vers), type: 'text', text: { body: String(texte).slice(0, 4000), preview_url: false } };
}

// Une photo d'article (07/12/2026) : l'adresse vient de photoSure (cerveau.js),
// jamais du modèle ni du client.
export function messageImage(vers, url, legende) {
  return { messaging_product: 'whatsapp', recipient_type: 'individual', to: String(vers), type: 'image', image: { link: String(url), caption: String(legende || '').slice(0, 1000) } };
}

const MSG = {
  vocal: 'Je n\'arrive pas à écouter ce vocal pour l\'instant. Tu peux me l\'écrire, s\'il te plaît ? 🙏',
  inconnu: 'J\'ai bien reçu, mais je ne lis que les messages, les photos et les vocaux. Dis-moi ce que tu cherches 😊',
  pasDeBoutique: 'Ce numéro n\'est lié à aucune boutique MyBoutiQ. Ouvre MyBoutiQ, et mets ce numéro comme numéro du patron dans Réglages.',
  eteint: null,      // boutique non allumée : on se tait (le patron répond lui-même, comme avant)
};

// ═══════════════════════════════════════════════════════════════════
//  TRAITER UN ÉVÈNEMENT
//  services = {
//    numero(numeroId)              → { role: 'boutique'|'myboutiq', code, jeton } | null
//    boutique(code)                → le DB de la boutique (data) | null
//    boutiquesDuPatron(tel)        → [{ code, nom, db }]   (numéro du patron = cfg.tel ; 06/12)
//    boutiqueDuPatron(tel)         → { code, db } | null   (l'ancien, une seule)
//    lireConv(code, tel, canal)    → conv | null
//    ecrireConv(code, tel, canal, conv)
//    politique(code)               → { ok, credit, motif } (recharge.js)
//    compter(code, reponses, images, appels, cout)
//    proposer(code, type, data)    → la caisse verra une commande, une alerte…
//    alerter(code, {type,ref,titre,message}) → le téléphone du patron sonne (facultatif)
//    telecharger(mediaId, jeton)   → { mime, base64, octets } | null
//    transcrire(base64, mime, mots, {pays, devise}) → texte | ''
//    envoyer(numeroId, jeton, message)
//    repondre(args)                → cerveau.repondre
//    repondrePatron(args)          → patron.repondrePatron
//    cout(modele, usage)           → $ estimés
//    maintenant()                  → ms
//  }
//  Rend un petit compte rendu (pour le banc et les journaux).
// ═══════════════════════════════════════════════════════════════════
export async function traiter(ev, S, suivi = {}) {
  const n = await S.numero(ev.numeroId);
  suivi.n = n;
  if (!n) return { fait: 'numero-inconnu' };
  const maintenant = S.maintenant ? S.maintenant() : Date.now();

  // ── Écho : le patron a répondu lui-même → MyVendeur se tait pour ce client ──
  if (ev.type === 'echo') {
    if (n.role !== 'boutique') return { fait: 'ignore' };
    const conv = (await S.lireConv(n.code, ev.vers, 'client')) || { messages: [] };
    conv.patron = maintenant;
    await S.ecrireConv(n.code, ev.vers, 'client', conv);
    return { fait: 'silence' };
  }
  if (ev.type !== 'message') return { fait: 'ignore' };

  const canal = n.role === 'myboutiq' ? 'patron' : 'client';
  let code = n.code, db = null, liste = null;
  if (n.role === 'myboutiq') {
    // ⭐ 06/12/2026 — TOUTES ses boutiques, pas la plus récente. Rangées par
    // nom (puis code) : « boutique 2 » doit toujours désigner la même, même
    // si une autre a été modifiée entre-temps. La conversation vit sous la
    // première (une seule conversation par patron, quel que soit son choix).
    if (S.boutiquesDuPatron) liste = await S.boutiquesDuPatron(ev.de);
    else { const b = await S.boutiqueDuPatron(ev.de); liste = b ? [{ code: b.code, nom: b.db && b.db.cfg && b.db.cfg.nom, db: b.db }] : []; }
    liste = (Array.isArray(liste) ? liste : []).filter(b => b && b.code && b.db).slice(0, 10)
      .map(b => ({ ...b, nom: court(b.nom || (b.db.cfg && b.db.cfg.nom) || b.code, 40) }))
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || (a.code < b.code ? -1 : 1));
    if (!liste.length) { await S.envoyer(ev.numeroId, n.jeton, messageTexte(ev.de, MSG.pasDeBoutique)); return { fait: 'pas-de-boutique' }; }
    code = liste[0].code; db = liste[0].db;
  } else {
    db = await S.boutique(code);
    if (!db) return { fait: 'boutique-absente' };
  }
  const conv = (await S.lireConv(code, ev.de, canal)) || { messages: [] };
  // ⚠️ Meta réessaie : un même message n'est traité qu'une fois.
  conv.vus = Array.isArray(conv.vus) ? conv.vus : [];
  if (conv.vus.includes(ev.id)) return { fait: 'doublon' };
  conv.vus.push(ev.id); if (conv.vus.length > VUS_MAX) conv.vus = conv.vus.slice(-VUS_MAX);
  // Le patron a repris la main il y a moins de 2 h : on garde le message, on se tait.
  if (typeof conv.patron === 'number' && maintenant - conv.patron > SILENCE_PATRON_MS) conv.patron = false;
  // Une conversation se repose après 24 h sans message, ou au-delà de 80
  // messages : on repart d'une page blanche (le prix de chaque réponse
  // grandit avec l'historique). On garde le nom, l'anti-doublon et le silence.
  if ((conv.dernier && maintenant - conv.dernier > 24 * 3600e3) || (Array.isArray(conv.messages) && conv.messages.length > 80)) {
    conv.messages = []; conv.modele = null; conv.accords = {}; conv.contre = {}; conv.commandes = []; conv.main = null;
  }
  conv.dernier = maintenant;

  suivi.code = code; suivi.canal = canal; suivi.db = db;
  const pol = await S.politique(code);
  if (canal === 'client' && pol.motif === 'non_active') {
    // Boutique pas (ou plus) allumée : on n'y touche pas, le patron répond comme avant.
    await S.ecrireConv(code, ev.de, canal, conv);
    return { fait: 'eteinte' };
  }

  // À partir d'ici, ce message DOIT recevoir une réponse (filet : traiterSur).
  suivi.doitRepondre = true;
  // ── Le contenu : texte, photo, vocal ──
  let texte = String(ev.texte || ''), images = [], vocal = false;
  if (ev.media && ev.media.type === 'image' && pol.imagesOk !== false) {
    const f = await S.telecharger(ev.media.id, n.jeton);
    if (f && f.base64) images = [{ type: f.mime || ev.media.mime, base64: f.base64 }];
  } else if (ev.media && ev.media.type === 'audio') {
    vocal = true;
    const f = await S.telecharger(ev.media.id, n.jeton);
    const mots = (db && Array.isArray(db.articles) ? db.articles : []).map(a => a && a.nm).filter(Boolean);
    const lieu = { pays: (db && db.cfg && db.cfg.pays && (db.cfg.pays.n || db.cfg.pays.nm)) || '', devise: (db && db.cfg && (db.cfg.s || (db.cfg.pays && db.cfg.pays.s))) || '' };
    texte = f && f.base64 ? String(await S.transcrire(f.base64, f.mime || ev.media.mime, mots, lieu) || '') : '';
    if (!texte) { await S.envoyer(ev.numeroId, n.jeton, messageTexte(ev.de, MSG.vocal)); await S.ecrireConv(code, ev.de, canal, conv); return { fait: 'vocal-illisible' }; }
  } else if (ev.inconnu) {
    await S.envoyer(ev.numeroId, n.jeton, messageTexte(ev.de, MSG.inconnu)); await S.ecrireConv(code, ev.de, canal, conv); return { fait: 'type-inconnu' };
  }

  // ── Le patron qui écrit au numéro de MyBoutiQ ──
  if (canal === 'patron') {
    let question = texte;
    if (liste.length > 1) {
      // Un chiffre, « boutique 2 … » ou « toutes … » : le choix, sans appel payant.
      const c = lireChoix(texte, liste.length);
      if (c) {
        conv.choix = c.choix === 'toutes' ? 'toutes' : liste[c.choix].code;
        const nomC = conv.choix === 'toutes' ? 'toutes tes boutiques' : liste[c.choix].nom;
        conv.messages = Array.isArray(conv.messages) ? conv.messages : [];
        conv.messages.push({ role: 'system', content: 'Le patron parle maintenant de : ' + nomC + '.' });
        question = c.reste || conv.enAttente || '';
        conv.enAttente = null;
        if (!question) {
          await S.ecrireConv(code, ev.de, canal, conv);
          await S.envoyer(ev.numeroId, n.jeton, messageTexte(ev.de, '✅ ' + nomC + '. Pose ta question : ventes, caisse, stock, dettes…'));
          return { fait: 'choix' };
        }
      }
      // Pas encore de choix (ou la boutique choisie n'existe plus) : on demande,
      // et on garde la question pour y répondre juste après.
      if (!(conv.choix === 'toutes' || liste.some(b => b.code === conv.choix))) {
        conv.enAttente = court(texte, 500) || null;
        await S.ecrireConv(code, ev.de, canal, conv);
        await S.envoyer(ev.numeroId, n.jeton, messageTexte(ev.de, listeBoutiques(liste)));
        return { fait: 'quelle-boutique' };
      }
    }
    const choisies = liste.length === 1 || conv.choix === 'toutes' ? liste : liste.filter(b => b.code === conv.choix);
    const r = await S.repondrePatron({ db: choisies[0].db, boutiques: choisies, conv, tel: ev.de, texte: question });
    await S.ecrireConv(code, ev.de, canal, conv);
    if (r.usage && r.usage.appels) await S.compter(code, 1, 0, r.usage.appels, S.cout ? S.cout('claude-haiku-5-5', r.usage) : 0);
    if (r.texte) await S.envoyer(ev.numeroId, n.jeton, messageTexte(ev.de, r.texte));
    return { fait: 'patron', arret: r.arret };
  }

  // ── Un client qui écrit au numéro de la boutique : MyVendeur ──
  const r = await S.repondre({ db, conv, tel: ev.de, texte, images, credit: pol.credit, consignes: vocal ? ['Le client a envoyé un vocal, transcrit automatiquement : un mot peut être mal entendu. En cas de doute sur un article, une quantité ou un prix, redemande.'] : [] });
  // Le nom WhatsApp du client aide le patron à le reconnaître dans la caisse.
  if (ev.nom && !conv.nom) conv.nom = ev.nom;
  await S.ecrireConv(code, ev.de, canal, conv);
  if (r.unites) await S.compter(code, r.unites - images.length, images.length, r.usage ? r.usage.appels : 0, S.cout ? S.cout(r.modele || '', r.usage) : 0);
  for (const a of r.actions || []) {
    let p = null;
    if (a.type === 'commande') p = { type: 'commande', data: { ...a.commande, nomWhatsApp: conv.nom || null } };
    if (a.type === 'main') p = { type: 'main', data: { tel: ev.de, nom: conv.nom || null, raison: a.raison, resume: a.resume } };
    if (!p) continue;
    // ⚠️ 06/12/2026 : une caisse injoignable ne doit pas priver le client de sa réponse.
    try { await S.proposer(code, p.type, p.data); } catch (_e) { /* la commande reste dans la conversation, et l'alerte ci-dessous part quand même */ }
    // Le téléphone du patron sonne (Web Push) : une commande qui attend la
    // nuit dans un tiroir, c'est un client perdu. Une alerte ratée ne bloque
    // jamais la réponse au client.
    if (S.alerter) { try { await S.alerter(code, alerte(p.type, p.data, db && db.cfg && db.cfg.lang, db && db.cfg && db.cfg.nom)); } catch (_e) { /* push indisponible */ } }
  }
  if (r.texte) await S.envoyer(ev.numeroId, n.jeton, messageTexte(ev.de, r.texte));
  // Les photos demandées (au plus 3), puis les reçus.
  for (const ph of (r.photos || []).slice(0, 3)) await S.envoyer(ev.numeroId, n.jeton, messageImage(ev.de, ph.url, ph.legende));
  for (const x of r.recus || []) await S.envoyer(ev.numeroId, n.jeton, messageTexte(ev.de, x));
  return { fait: r.texte == null ? 'silence-patron' : 'client', arret: r.arret };
}

// ═══════════════════════════════════════════════════════════════════
//  LE FILET : JAMAIS UN CLIENT SANS RÉPONSE (06/12/2026).
//  Testé contre l'agent de Meta (Meta One, le patron) : un client envoie 9
//  questions, l'agent « transfère » TOUTE la conversation au commerçant… et
//  le client ne reçoit RIEN, pas même « on vous répond ». Au marché, il va
//  chez le voisin. Chez nous, le cerveau répondait déjà dans tous ses cas
//  (recharge vide, panne Anthropic, refus, réponse coupée) — mais une erreur
//  AVANT lui (base injoignable une seconde, téléchargement d'un vocal qui
//  casse) perdait le message en silence, exactement comme Meta.
//  Désormais : si le message devait recevoir une réponse et qu'aucune n'est
//  partie, on accuse réception et le téléphone du patron sonne.
//  Rien n'est envoyé quand le silence est voulu (boutique éteinte, doublon,
//  patron qui a repris la main) : `doitRepondre` n'est posé qu'après ces cas.
// ═══════════════════════════════════════════════════════════════════
export const MSG_FILET = {
  // 06/12/2026 — le patron : « prouve que l'agent est compétent » : la phrase
  // dit ce que la boutique fait (attente, cerveau.js), selon le message.
  client: 'Bien reçu 👍 Je vérifie au magasin et je reviens vers toi tout de suite.',
  patron: 'Je n\'arrive pas à lire tes chiffres à l\'instant. Réessaie dans une minute 🙏',
};
export async function traiterSur(ev, S) {
  const suivi = {};
  let envois = 0;
  const S2 = { ...S, envoyer: async (...a) => { const x = await S.envoyer(...a); envois++; return x; } };
  try { return await traiter(ev, S2, suivi); } catch (e) {
    if (!suivi.doitRepondre || envois > 0 || !suivi.n) return { fait: 'erreur', erreur: String(e && e.message || e).slice(0, 200) };
    const patron = suivi.canal === 'patron';
    try { await S.envoyer(ev.numeroId, suivi.n.jeton, messageTexte(ev.de, patron ? MSG_FILET.patron : attente(ev.texte || ''))); } catch (_e) { /* WhatsApp lui-même injoignable */ }
    if (!patron && suivi.code) {
      const data = { tel: ev.de, nom: ev.nom || null, raison: 'autre', resume: 'Message reçu, l\'assistant n\'a pas pu répondre : « ' + court(ev.texte || (ev.media ? 'vocal ou photo' : ''), 120) + ' »' };
      try { await S.proposer(suivi.code, 'main', data); } catch (_e) { /* base injoignable */ }
      if (S.alerter) { try { await S.alerter(suivi.code, alerte('main', data, suivi.db && suivi.db.cfg && suivi.db.cfg.lang, suivi.db && suivi.db.cfg && suivi.db.cfg.nom)); } catch (_e) { /* push indisponible */ } }
    }
    return { fait: 'filet', erreur: String(e && e.message || e).slice(0, 200) };
  }
}

// ── L'alerte sur le téléphone du patron (04/12/2026, « go 1, 2 et 3 ») ──
// Un chiffre d'abord, puis le nom : le patron lit le montant avant le reste.
// ⚠️ Le texte vient du client (nom WhatsApp, résumé) : coupé court, sans
// chevrons. La notification ne passe jamais par innerHTML, mais l'admin
// relit notif_envois.
const court = (s, n) => String(s == null ? '' : s).replace(/[<>"\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const enF = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' F';
// nomBoutique (06/12/2026) : le patron qui a plusieurs boutiques sait tout de
// suite laquelle sonne (« Chic Akwa — Awa : 2 articles »).
export function alerte(type, d, langue, nomBoutique) {
  const en = langue === 'en';
  d = d || {};
  const chez = court(nomBoutique, 30) ? court(nomBoutique, 30) + ' — ' : '';
  const qui = court(d.nom || d.nomWhatsApp, 30) || (en ? 'A customer' : 'Un client');
  if (type === 'commande') {
    const n = Array.isArray(d.lignes) ? d.lignes.reduce((k, l) => k + (Number(l && l.qte) || 0), 0) : 0;
    return {
      type: 'agt-commande', ref: court(d.id, 40) || null,
      titre: en ? '🛒 WhatsApp order · ' + enF(d.total) : '🛒 Commande WhatsApp · ' + enF(d.total),
      message: chez + (en ? qui + ': ' + n + ' item' + (n > 1 ? 's' : '') + '. Open MyBoutiQ to prepare it.'
                  : qui + ' : ' + n + ' article' + (n > 1 ? 's' : '') + '. Ouvre MyBoutiQ pour la préparer.'),
    };
  }
  const pourquoi = court(d.resume, 90);
  return {
    type: 'agt-main', ref: null,
    titre: en ? '🙋 ' + qui + ' wants to talk to you' : '🙋 ' + qui + ' veut te parler',
    message: chez + (pourquoi || (en ? 'Answer in WhatsApp: MySeller waits.' : 'Réponds dans WhatsApp : MyVendeur attend.')),
  };
}

// Le numéro du patron, comparé sur les 9 derniers chiffres (« +237 677… » = « 677… »).
export function memeNumero(a, b) { const x = fin9(a); return x.length >= 8 && x === fin9(b); }
