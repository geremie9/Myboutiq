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

import { lireChoix, listeBoutiques, opExpiree } from './patron.js';
import { attente, noter } from './cerveau.js';
import { inscrire } from './inscription.js';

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

// Des boutons (06/12/2026) : gratuits dans la fenêtre de 24 h, et la réponse
// revient comme un texte (lireWebhook, button_reply) : « ✅ Confirmer ».
export function messageBoutons(vers, texte, boutons) {
  return { messaging_product: 'whatsapp', recipient_type: 'individual', to: String(vers), type: 'interactive',
    interactive: { type: 'button', body: { text: String(texte).slice(0, 1024) },
      action: { buttons: boutons.slice(0, 3).map(b => ({ type: 'reply', reply: { id: String(b.id).slice(0, 256), title: String(b.titre).slice(0, 20) } })) } } };
}
export const BOUTONS_RECU = [{ id: 'cmd_ok', titre: '✅ C\'est bon' }, { id: 'cmd_mod', titre: '✏️ Modifier' }];
export const BOUTONS_OP = [{ id: 'op_ok', titre: '✅ Confirmer' }, { id: 'op_non', titre: '❌ Annuler' }];
// Le vocal compris, redit au client (« 🎤 J'ai entendu : … ») : écrit par le
// CODE avec la transcription exacte, jamais reformulé par le modèle.
// Un vocal (25.01) : le fichier est d'abord déposé chez Meta (index.ts), puis envoyé par son identifiant.
export function messageAudio(vers, mediaId) {
  return { messaging_product: 'whatsapp', recipient_type: 'individual', to: String(vers), type: 'audio', audio: { id: String(mediaId) } };
}
export const echoVocal = (t) => '🎤 J\'ai entendu : « ' + court(t, 200) + ' »\n\n';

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
    if (!liste.length) {
      // ⭐ 25.04 — UN NUMÉRO SANS BOUTIQUE : on la lui crée, ici même
      // (inscription.js : le nom, la photo des prix, puis un lien).
      if (S.creerInscription && S.lirePrix) { suivi.doitRepondre = true; suivi.canal = 'inscription'; return await inscrire(ev, S, n); }
      await S.envoyer(ev.numeroId, n.jeton, messageTexte(ev.de, MSG.pasDeBoutique)); return { fait: 'pas-de-boutique' };
    }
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
    conv.messages = []; conv.modele = null; conv.accords = {}; conv.contre = {}; conv.commandes = []; conv.main = null; conv.demandes = {}; conv.credit = null; conv.demandeCredit = null;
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
    // Les écritures : boutons et code WhatsApp, traités par le CODE. Le code
    // n'est jamais gardé dans la conversation ni montré au modèle.
    // ⭐ 25.04 — sa réponse à « un client veut X à tel prix, tu acceptes ? ».
    const dem = await gererDemande(ev, S, n, conv, code, texte, maintenant);
    if (dem) return dem;
    const ecr = await gererEcriture(ev, S, n, conv, code, texte, maintenant);
    if (ecr) return ecr;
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
    const commandes = choisies.length === 1 && S.commandesEnAttente ? await S.commandesEnAttente(choisies[0].code).catch(() => []) : [];
    const r = await S.repondrePatron({ db: choisies[0].db, boutiques: choisies, conv, tel: ev.de, texte: question, commandes });
    let sortie = r.texte ? messageTexte(ev.de, (vocal ? echoVocal(texte) : '') + r.texte) : null;
    if (r.op && choisies.length === 1) {
      // Le récapitulatif écrit par le CODE, avec ✅ / ❌ : rien n'est enregistré avant le code.
      conv.op = { ...r.op, code: choisies[0].code, attendCode: false };
      sortie = messageBoutons(ev.de, (vocal ? echoVocal(texte) : '') + r.op.resume + '\n\nOn enregistre ?', BOUTONS_OP);
    } else if (r.annuler) {
      sortie = messageTexte(ev.de, await annulerOperation(S, conv));
    }
    await S.ecrireConv(code, ev.de, canal, conv);
    if (r.usage && r.usage.appels) await S.compter(code, 1, 0, r.usage.appels, S.cout ? S.cout('claude-haiku-5-5', r.usage) : 0);
    if (sortie) await S.envoyer(ev.numeroId, n.jeton, sortie);
    return { fait: r.op ? 'op-preparee' : 'patron', arret: r.arret };
  }

  // ── Un client qui écrit au numéro de la boutique : MyVendeur ──
  const reserve = S.reservations ? await S.reservations(code).catch(() => null) : null;
  const options = { paiementLien: !!(S.paiementActif && await S.paiementActif(code, db)) };
  // ⭐ 25.04 — les planchers appris, et le patron joignable GRATUITEMENT ?
  const pl = await preparerDemande(S, code, db, maintenant).catch(() => ({ appris: null, peut: false }));
  const r = await S.repondre({ db, conv, tel: ev.de, texte, images, credit: pol.credit, reserve, options, appris: pl.appris, peutDemander: pl.peut, consignes: vocal ? ['Le client a envoyé un vocal, transcrit automatiquement : un mot peut être mal entendu. En cas de doute sur un article, une quantité ou un prix, redemande.'] : [] });
  // Le nom WhatsApp du client aide le patron à le reconnaître dans la caisse.
  if (ev.nom && !conv.nom) conv.nom = ev.nom;
  await S.ecrireConv(code, ev.de, canal, conv);
  if (r.unites) await S.compter(code, r.unites - images.length, images.length, r.usage ? r.usage.appels : 0, S.cout ? S.cout(r.modele || '', r.usage) : 0);
  const ids = {};   // l'identifiant de chaque commande dans la caisse (pour le lien de paiement)
  for (const a of r.actions || []) {
    let p = null;
    if (a.type === 'commande') p = { type: 'commande', data: { ...a.commande, nomWhatsApp: conv.nom || null } };
    if (a.type === 'main') p = { type: 'main', data: { tel: ev.de, nom: conv.nom || null, raison: a.raison, resume: a.resume } };
    if (!p) continue;
    // ⚠️ 06/12/2026 : une caisse injoignable ne doit pas priver le client de sa réponse.
    try { const pid = await S.proposer(code, p.type, p.data); if (a.type === 'commande' && pid) ids[a.commande.id] = pid; } catch (_e) { /* la commande reste dans la conversation, et l'alerte ci-dessous part quand même */ }
    // Le téléphone du patron sonne (Web Push) : une commande qui attend la
    // nuit dans un tiroir, c'est un client perdu. Une alerte ratée ne bloque
    // jamais la réponse au client.
    if (S.alerter) { try { await S.alerter(code, alerte(p.type, p.data, db && db.cfg && db.cfg.lang, db && db.cfg && db.cfg.nom)); } catch (_e) { /* push indisponible */ } }
  }
  if (r.texte) await S.envoyer(ev.numeroId, n.jeton, messageTexte(ev.de, (vocal ? echoVocal(texte) : '') + r.texte));
  // La question part au patron APRÈS la réponse au client (« je demande au patron »).
  if (r.demande && pl.peut) { try { await envoyerDemande(S, code, pl, r.demande, ev.de, conv.nom || ev.nom || '', maintenant); } catch (_e) { /* le client a sa réponse ; le patron verra le journal */ } }
  // ⭐ 25.01 — la réponse aussi en vocal, SEULEMENT si le client a parlé (coût, et
  // celui qui parle préfère écouter). Sans clé de voix : rien, le texte suffit.
  if (vocal && r.texte && S.synthese) { try { const mid = await S.synthese(ev.numeroId, n.jeton, r.texte); if (mid) await S.envoyer(ev.numeroId, n.jeton, messageAudio(ev.de, mid)); } catch (_e) { /* voix indisponible : le texte est parti */ } }
  // Les photos demandées (au plus 3), puis les reçus — avec deux boutons :
  // « ✅ C'est bon » (réponse gratuite, sans l'IA) et « ✏️ Modifier ».
  for (const ph of (r.photos || []).slice(0, 3)) await S.envoyer(ev.numeroId, n.jeton, messageImage(ev.de, ph.url, ph.legende));
  for (const x of r.recus || []) await S.envoyer(ev.numeroId, n.jeton, x.length <= 1000 ? messageBoutons(ev.de, x, BOUTONS_RECU) : messageTexte(ev.de, x));
  // ⭐ 25.01 — le lien de paiement demandé par le vendeur (lien_paiement) : créé
  // ICI par l'opérateur, jamais écrit par le modèle.
  if (r.lien && S.creerLienPaiement) {
    const c = (conv.commandes || []).find(x => x.id === r.lien.commande);
    let url = null; try { url = c ? await S.creerLienPaiement(code, ids[c.id] || null, c, db) : null; } catch (_e) { url = null; }
    await S.envoyer(ev.numeroId, n.jeton, messageTexte(ev.de, url ? '💳 Pour payer ' + enF(c.total) + ' par Orange Money ou MTN MoMo : ' + url + '\nLa boutique est prévenue dès que l\'argent arrive.'
      : 'Le paiement en ligne ne marche pas à l\'instant : paie comme indiqué par la boutique, elle confirme à réception.'));
  }
  return { fait: r.texte == null ? 'silence-patron' : 'client', arret: r.arret };
}

// ═══════════════════════════════════════════════════════════════════
//  LES ÉCRITURES DU PATRON (06/12/2026, « tout enregistrer depuis mon
//  WhatsApp, mais avec un mot de passe » — « go pour tout »).
//  1. Le modèle PRÉPARE une opération (patron.js) → récapitulatif + ✅ / ❌.
//  2. ✅ → « tape ton code WhatsApp ». 3. Le code est vérifié par le serveur
//  (haché, 3 essais faux = 1 h de blocage, le téléphone du patron sonne).
//  4. L'opération part à la caisse (proposition « op »), que l'APP applique
//  avec ses vraies fonctions. Une confirmation de commande prévient le client.
//  ⚠️ Un message de 4 à 6 chiffres n'est JAMAIS gardé ni envoyé au modèle.
// ═══════════════════════════════════════════════════════════════════
// ⚠️ \b ne marche pas après un émoji (« ✅ Confirmer » : pas de frontière de
// mot entre ✅ et l'espace) : l'émoji se teste à part.
const OUI_MOT = /^(oui|ok|okay|d accord|confirmer|confirme|je confirme|vas y|go|yes)\b/i;
const NON_MOT = /^(non|annuler|annule|stop|no)\b/i;
const OUI = { test: (x) => /^\s*✅/.test(x) || OUI_MOT.test(x) };
const NON = { test: (x) => /^\s*❌/.test(x) || NON_MOT.test(x) };
const sansAcc = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/'/g, ' ').trim();
async function gererEcriture(ev, S, n, conv, code, texte, maintenant) {
  const fini = async (msg, fait) => { await S.ecrireConv(code, ev.de, 'patron', conv); await S.envoyer(ev.numeroId, n.jeton, messageTexte(ev.de, msg)); return { fait }; };
  if (conv.op && opExpiree(conv.op, maintenant)) conv.op = null;
  const t = String(texte || '').trim(), u = sansAcc(t).replace(/^[^a-z0-9❌✅]+/, '');
  const chiffres = (t.match(/(?:^|\D)(\d{4,6})(?:\D|$)/) || [])[1];
  if (conv.op && conv.op.attendCode && chiffres) return verifierEtAppliquer(ev, S, n, conv, code, chiffres, maintenant, fini);
  if (/^\d{4,6}$/.test(t)) return fini('Aucune opération à confirmer. Dis-moi d\'abord ce que tu veux enregistrer (arrivage, dépense, remboursement…).', 'code-sans-op');
  if (conv.op && (OUI.test(t) || OUI.test(u))) { conv.op.attendCode = true; conv.op.ts = maintenant; return fini('🔒 Tape ton code WhatsApp (4 à 6 chiffres). Il n\'est jamais gardé.', 'demande-code'); }
  if (conv.op && (NON.test(t) || NON.test(u))) { conv.op = null; return fini('❌ Annulé : rien n\'est enregistré.', 'op-annulee'); }
  return null;
}
// ═══════════════════════════════════════════════════════════════════
//  ⭐ 25.04 — LES PLANCHERS APPRIS AU MARCHANDAGE.
//  Le patron, après la critique : on ne lui demande pas ses prix planchers
//  à l'inscription (à froid, il n'y pense pas, et chaque question de plus
//  en perd un). On les apprend au VRAI moment : un client propose 500 F
//  pour le riz affiché 600, sous la limite → « 💬 Awa veut Riz à 500 F…
//  Tu acceptes ? ✅ / ❌ » sur le numéro de MyBoutiQ. Sa réponse part au
//  client, et devient la limite de cet article pour la suite.
//  ⚠️ Seulement si le patron a écrit au numéro de MyBoutiQ il y a moins de
//  23 h 30 : hors de la fenêtre de 24 h, Meta exige un message modèle
//  payant (et validé). Sans fenêtre : la contre-offre habituelle, comme avant.
//  ⚠️ Un patron à plusieurs boutiques a SA conversation sous sa première
//  boutique (traiter) : pour les autres, on ne la trouve pas → pas de
//  question, la contre-offre habituelle. Rien n'est cassé, rien n'est payé.
//  ⚠️ Les planchers appris vivent côté serveur (agent_conversations, tel
//  « planchers ») : le serveur n'écrit toujours rien dans la boutique, et le
//  modèle ne les voit jamais (cerveau.js).
// ═══════════════════════════════════════════════════════════════════
export const PLANCHERS_TEL = 'planchers';
export const DEMANDE_MS = 2 * 3600e3;
export const BOUTONS_PLANCHER = [{ id: 'pl_ok', titre: '✅ J\'accepte' }, { id: 'pl_non', titre: '❌ Non' }];
// Le numéro du patron tel que WhatsApp l'écrit (indicatif compris).
export function telPatron(db) {
  // « +237 699… » garde son indicatif ; « 699… » ou « 0803… » (écrit à la
  // locale) le reçoit — même règle de longueur que normalizePhone (index.html).
  const brut = String((db && db.cfg && db.cfg.tel) || '').trim();
  let d = brut.replace(/\D/g, '');
  const cc = String((db && db.cfg && db.cfg.pays && db.cfg.pays.cc) || '237').replace(/\D/g, '');
  const avecIndicatif = /^(\+|00)/.test(brut) || (cc && d.indexOf(cc) === 0 && d.length >= cc.length + 8);
  if (d && !avecIndicatif && cc) d = cc + d.replace(/^0+/, '');
  if (/^00/.test(brut)) d = d.replace(/^00/, '');
  return /^\d{8,15}$/.test(d) ? d : '';
}
async function preparerDemande(S, code, db, maintenant) {
  const appris = S.lireConv ? await S.lireConv(code, PLANCHERS_TEL, 'patron') : null;
  const tel = telPatron(db);
  if (!tel || !S.numeroMyBoutiQ || !S.numeroBoutique) return { appris, peut: false };
  const cp = await S.lireConv(code, tel, 'patron');
  const peut = !!(cp && Number(cp.dernier) && maintenant - Number(cp.dernier) < 23.5 * 3600e3);
  return { appris, peut, tel, cp };
}
async function envoyerDemande(S, code, pl, d, client, nomClient, maintenant) {
  const mb = await S.numeroMyBoutiQ();
  if (!mb) return;
  const cp = pl.cp;
  cp.demandes = (Array.isArray(cp.demandes) ? cp.demandes : []).filter(x => maintenant - x.ts < DEMANDE_MS).slice(-4);
  const credit = d.type === 'credit';
  cp.demandes.push({ type: credit ? 'credit' : 'prix', client: String(client), nomClient: court(nomClient, 30), cle: d.cle, nom: court(d.nom, 50), prop: d.prop, affiche: d.affiche, plancher: d.plancher,
    ...(credit ? { montant: d.montant, echeance: d.echeance, clientId: d.clientId } : {}), ts: maintenant });
  await S.ecrireConv(code, pl.tel, 'patron', cp);
  // ⭐ 25.05 — le crédit : ce que la caisse sait de ce client, en une ligne.
  const texte = credit
    ? '💳 ' + court(d.nom, 30) + ' veut payer plus tard : *' + enF(d.montant) + '*, avant le ' + String(d.echeance).split('-').reverse().join('/') + '.\n(' + (d.dette > 0 ? 'Il te doit déjà ' + enF(d.dette) : 'Il ne te doit rien') + (d.niveau === 'bon' ? ' · il rembourse bien' : d.niveau === 'moyen' ? ' · peu d\'historique' : '') + ')\n\nTu acceptes ?'
    : '💬 ' + (court(nomClient, 30) || 'Un client') + ' veut *' + court(d.nom, 50) + '* à ' + enF(d.prop) + '\n(affiché ' + enF(d.affiche) + ', ta limite ' + enF(d.plancher) + ')\n\nTu acceptes ?';
  await S.envoyer(mb.numeroId, mb.jeton, messageBoutons(pl.tel, texte, BOUTONS_PLANCHER));
}
const OUI_PL = (x) => /^\s*✅/.test(x) || /^\s*(oui|ok|j accepte|accepte|d accord|vas y|yes)\b/i.test(sansAcc(x));
const NON_PL = (x) => /^\s*❌/.test(x) || /^\s*(non|refuse|no)\b/i.test(sansAcc(x));
async function gererDemande(ev, S, n, conv, code, texte, maintenant) {
  const att = (Array.isArray(conv.demandes) ? conv.demandes : []).filter(x => maintenant - x.ts < DEMANDE_MS);
  // Une écriture en cours (✅ / ❌ d'un récapitulatif) passe d'abord.
  if (!att.length || conv.op) return null;
  const t = String(texte || '').trim();
  const oui = OUI_PL(t), non = !oui && NON_PL(t);
  if (!oui && !non) return null;
  const d = att[att.length - 1];
  conv.demandes = att.filter(x => x !== d);
  if (d.type === 'credit') return repondreCredit(ev, S, n, conv, code, d, oui, maintenant);
  const appris = (S.lireConv && await S.lireConv(code, PLANCHERS_TEL, 'patron')) || {};
  appris.px = appris.px || {}; appris.refus = appris.refus || {};
  if (oui) { appris.px[d.cle] = Math.min(Number(appris.px[d.cle]) || Infinity, d.prop); }
  else { appris.refus[d.cle] = Math.max(Number(appris.refus[d.cle]) || 0, d.prop); }
  await S.ecrireConv(code, PLANCHERS_TEL, 'patron', appris);
  // Le client : sa conversation garde l'accord (la commande passera à ce prix).
  const cc = (await S.lireConv(code, d.client, 'client')) || { messages: [] };
  cc.accords = cc.accords || {}; cc.messages = Array.isArray(cc.messages) ? cc.messages : [];
  const prix = oui ? d.prop : d.plancher;
  cc.accords[d.cle] = Math.min(Number(cc.accords[d.cle]) || Infinity, prix);
  if (!oui) { cc.contre = cc.contre || {}; cc.contre[d.cle] = d.plancher; }
  cc.messages.push({ role: 'system', content: oui ? 'Le patron accepte ' + d.nom + ' à ' + enF(d.prop) + ' pour ce client : la commande peut passer à ce prix.' : 'Le patron refuse ' + enF(d.prop) + ' pour ' + d.nom + ' : son dernier prix est ' + enF(d.plancher) + '.' });
  noter(cc, oui ? 'remise' : 'contre', oui ? 'Le patron a accepté ' + d.nom + ' à ' + enF(d.prop) + ' (affiché ' + enF(d.affiche) + ')' : 'Le patron a refusé ' + d.nom + ' à ' + enF(d.prop) + ' : dernier prix ' + enF(d.plancher), maintenant);
  await S.ecrireConv(code, d.client, 'client', cc);
  const nb = await S.numeroBoutique(code);
  if (nb) await S.envoyer(nb.numeroId, nb.jeton, messageTexte(d.client, oui
    ? '✅ Bonne nouvelle : le patron accepte ' + d.nom + ' à ' + enF(d.prop) + '. Je te le prépare ?'
    : '🙏 Le patron ne peut pas descendre à ' + enF(d.prop) + ' pour ' + d.nom + '. Son meilleur prix : ' + enF(d.plancher) + '. Je te le mets ?'));
  await S.ecrireConv(code, ev.de, 'patron', conv);
  await S.envoyer(ev.numeroId, n.jeton, messageTexte(ev.de, oui
    ? '✅ Noté : ' + d.nom + ' à ' + enF(d.prop) + '. Je le dis au client, et la prochaine fois j\'accepte ce prix sans te déranger.'
    : '❌ Noté : je reste à ' + enF(d.plancher) + ' minimum pour ' + d.nom + ', et je ne te redemande pas pour ' + enF(d.prop) + '.'));
  return { fait: oui ? 'plancher-accepte' : 'plancher-refuse' };
}
// ⭐ 25.05 — sa réponse à « Awa veut payer plus tard : tu acceptes ? ».
// ✅ : le crédit vaut pour UNE commande de ce client, jusqu'au montant ; la
// vente arrive dans « Commandes WhatsApp » avec « Enregistrer la vente à
// crédit » (la vraie caisse : reçu, stock, dette, échéance).
async function repondreCredit(ev, S, n, conv, code, d, oui, maintenant) {
  const ech = String(d.echeance).split('-').reverse().join('/');
  const cc = (await S.lireConv(code, d.client, 'client')) || { messages: [] };
  cc.messages = Array.isArray(cc.messages) ? cc.messages : [];
  cc.credit = oui ? { ok: true, max: d.montant, echeance: d.echeance, clientId: d.clientId } : null;
  cc.messages.push({ role: 'system', content: oui ? 'Le patron accepte le crédit : ' + enF(d.montant) + ' à payer avant le ' + ech + '. Crée la commande avec creer_commande.' : 'Le patron refuse le crédit cette fois : propose de payer à la commande ou à la livraison.' });
  noter(cc, oui ? 'credit' : 'refus', oui ? 'Le patron a accordé un crédit de ' + enF(d.montant) + ' à ' + d.nom + ', avant le ' + ech : 'Le patron a refusé un crédit de ' + enF(d.montant) + ' à ' + d.nom, maintenant);
  await S.ecrireConv(code, d.client, 'client', cc);
  const nb = await S.numeroBoutique(code);
  if (nb) await S.envoyer(nb.numeroId, nb.jeton, messageTexte(d.client, oui
    ? '✅ Bonne nouvelle : le patron accepte. Tu pourras payer ' + enF(d.montant) + ' avant le ' + ech + '. Je prépare ta commande ?'
    : '🙏 Le patron ne peut pas faire crédit cette fois. Tu peux payer à la commande ou à la livraison.'));
  await S.ecrireConv(code, ev.de, 'patron', conv);
  await S.envoyer(ev.numeroId, n.jeton, messageTexte(ev.de, oui
    ? '✅ Noté : crédit de ' + enF(d.montant) + ' pour ' + d.nom + ', à payer avant le ' + ech + '. La vente arrivera dans Commandes WhatsApp.'
    : '❌ Noté : pas de crédit pour ' + d.nom + '.'));
  return { fait: oui ? 'credit-accepte' : 'credit-refuse' };
}
async function verifierEtAppliquer(ev, S, n, conv, code, saisi, maintenant, fini) {
  const op = conv.op;
  const v = S.verifierCodeWa ? await S.verifierCodeWa(op.code, saisi) : { ok: false, motif: 'absent' };
  if (!v.ok) {
    if (v.motif === 'absent') { conv.op = null; return fini('Tu n\'as pas encore choisi ton code WhatsApp : ouvre MyBoutiQ → Régler mon vendeur → « Code WhatsApp ». Rien n\'est enregistré.', 'code-absent'); }
    if (v.vientDeBloquer && S.alerter) { try { await S.alerter(op.code, { type: 'agt-main', ref: 'code-' + maintenant, titre: '🔒 Code WhatsApp : 3 essais faux', message: 'Ton code WhatsApp est bloqué 1 h. Si ce n\'est pas toi, change-le dans MyBoutiQ.' }); } catch (_e) { /* push indisponible */ } }
    if (v.motif === 'bloque') { conv.op = null; return fini('🔒 Trop d\'essais : le code WhatsApp est bloqué pendant 1 h. Rien n\'est enregistré.', 'code-bloque'); }
    return fini('Code faux. ' + (v.reste > 0 ? 'Encore ' + v.reste + ' essai' + (v.reste > 1 ? 's' : '') + '.' : ''), 'code-faux');
  }
  let msg;
  if (op.type === 'confirmer') {
    const c = S.confirmerCommande ? await S.confirmerCommande(op.code, op.data) : { envoye: false };
    msg = c.envoye ? '✅ Commande confirmée : ' + op.data.nom + ' a reçu le message.'
      : '✅ Commande marquée confirmée.' + (c.motif === 'hors24h' ? ' ⚠️ Le client a écrit il y a plus de 24 h : WhatsApp ne permet pas de lui écrire gratuitement. Appelle-le, ou écris-lui depuis ton WhatsApp.' : '');
  } else if (op.type === 'vente_credit') {
    // Une vente passe par la vraie caisse : elle attend dans « Commandes WhatsApp ».
    await S.proposer(op.code, 'commande', { id: 'wacred_' + op.id, source: 'patron', credit: { clientId: op.data.clientId, echeance: op.data.echeance }, nom: op.data.nom, lignes: op.data.lignes, total: op.data.total, resume: op.resume });
    msg = '✅ Préparée. Dans MyBoutiQ → Commandes WhatsApp → « 🧾 Enregistrer la vente à crédit » : un appui sur Encaisser et c\'est fait (reçu, stock et dette).';
  } else {
    await S.proposer(op.code, 'op', { ...op.data, id: op.id, resume: op.resume, par: 'whatsapp' });
    msg = '✅ Enregistré. La caisse l\'applique dès que MyBoutiQ s\'ouvre avec internet sur le téléphone du patron.';
  }
  noter(conv, 'op', 'Par WhatsApp : ' + op.resume.split('\n')[0], maintenant);
  conv.dernierOp = { id: op.id, code: op.code, type: op.type, ts: maintenant };
  conv.op = null;
  return fini(msg, 'op-appliquee');
}
async function annulerOperation(S, conv) {
  if (conv.op) { conv.op = null; return '❌ Annulé : rien n\'est enregistré.'; }
  const d = conv.dernierOp;
  if (!d || d.type === 'confirmer') return 'Rien à annuler depuis WhatsApp. Pour défaire une opération déjà appliquée, fais-le dans l\'app MyBoutiQ.';
  const r = S.annulerOp ? await S.annulerOp(d.code, d.id) : 'introuvable';
  conv.dernierOp = null;
  return r === 'annulee' ? '❌ Dernière opération annulée avant que la caisse l\'applique.' : 'La caisse a déjà appliqué cette opération : défais-la dans l\'app MyBoutiQ (Stock, Dépenses ou Clients).';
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
  inscription: 'Bien reçu 👍 Petit souci de mon côté : renvoie ton message dans une minute 🙏',
};
export async function traiterSur(ev, S) {
  const suivi = {};
  let envois = 0;
  const S2 = { ...S, envoyer: async (...a) => { const x = await S.envoyer(...a); envois++; return x; } };
  try { return await traiter(ev, S2, suivi); } catch (e) {
    if (!suivi.doitRepondre || envois > 0 || !suivi.n) return { fait: 'erreur', erreur: String(e && e.message || e).slice(0, 200) };
    const patron = suivi.canal === 'patron';
    try { await S.envoyer(ev.numeroId, suivi.n.jeton, messageTexte(ev.de, patron ? MSG_FILET.patron : suivi.canal === 'inscription' ? MSG_FILET.inscription : attente(ev.texte || ''))); } catch (_e) { /* WhatsApp lui-même injoignable */ }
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
