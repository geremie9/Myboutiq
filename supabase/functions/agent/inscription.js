// ═══════════════════════════════════════════════════════════════════
//  agent — L'INSCRIPTION PAR WHATSAPP (25.04, 07/12/2026).
//
//  Le patron : « faciliter les inscriptions à travers l'agent WhatsApp…
//  même si un utilisateur n'installe pas MyBoutiQ… en quelques clics,
//  directement à partir de WhatsApp où il a reçu le lien ». Puis, après la
//  critique (« une conversation est bonne pour une question, mauvaise pour
//  une liste » ; « les planchers à froid, c'est de la friction ») : « je veux
//  avancer » — sur la version MINIMALE.
//
//  Un numéro inconnu écrit au numéro de MyBoutiQ. Trois messages :
//    1. le nom de la boutique ;
//    2. la photo du cahier de prix (ou les prix tapés, ou dits en vocal) ;
//    3. « ✅ C'est bon » → un lien. Il touche, choisit ses 6 chiffres secrets (la règle de la caisse) : sa
//       boutique s'ouvre avec ses articles, dans le navigateur, sans rien
//       installer. Les 3 questions (livraison, paiement, horaires) et la
//       vitrine suivent dans la caisse (25.03).
//
//  ⚠️ POURQUOI UN LIEN, ET PAS LA BOUTIQUE CRÉÉE PAR LE SERVEUR :
//   · « Le serveur n'écrit JAMAIS dans les données de la boutique » (index.ts) :
//     la boutique naît sur le téléphone, par les VRAIES fonctions de création
//     (compte, filet d'identité, une seule boutique — t386), pas par une copie
//     serveur qui dériverait ;
//   · le numéro vient de Meta (vérifié) et voyage avec le lien : la caisse le
//     pose sans qu'il le tape. C'est même MIEUX qu'avant : l'inscription par
//     le site ne vérifie pas le numéro ;
//   · le code secret ne passe jamais par WhatsApp (un historique se lit sur
//     un téléphone prêté) : il le choisit dans la page.
//
//  Écrit par le CODE, sans l'IA, sauf la lecture d'une photo (offres.js),
//  plafonnée pour tout le monde (index.ts) et par numéro (ici).
// ═══════════════════════════════════════════════════════════════════
import { propre } from './cerveau.js';

export const CODE_INSCRIPTION = 'inscription';     // agent_conversations.code (aucune boutique encore)
export const LIEN_HEURES = 48;
export const LECTURES_JOUR = 6;                    // photos ou textes lus par l'IA, par numéro et par jour
export const LIENS_JOUR = 3;                       // liens d'inscription, par numéro et par jour
const VUS_MAX = 40, MONTRES_MAX = 25, ARTICLES_MAX = 80;
const jourDe = (ms) => new Date(ms).toISOString().slice(0, 10);

// « riz 600, savon 250, huile 1 200 » : lu par le CODE (comme vendeur.html).
// ⚠️ Mesuré au banc (t433) : dit en VOCAL, « le riz 600 et le savon 250 »
// arrive SANS virgule — le code en faisait UN article, « Le riz 600 et le
// savon », à 250 F. On coupe aussi sur « et / puis / and », on enlève
// l'article (« le riz » → « Riz »), et dès qu'un nom garde un nombre seul
// (« riz 600 savon », deux prix collés), le code ne devine pas : la phrase
// part entière à l'IA (rien plutôt qu'un faux prix).
export function prixTapes(t) {
  const L = [];
  for (const x of String(t || '').split(/[,;\n]+|\s+(?:et|puis|and)\s+/i)) {
    const m = x.trim().match(/^(.*?[A-Za-zÀ-ÿ].*?)[\s:=]*(\d{1,3}(?:[ . ]\d{3})+|\d+)\s*(k|f|fcfa|frs?|francs?)?\.?$/i);
    if (!m) continue;
    let nm = m[1].replace(/[<>"`]/g, ' ').replace(/\s+(à|a|:|=|-|c'est|est|coûte|coute|fait)$/i, '').replace(/^(le|la|les|l'|du|de la|des|un|une)\s*/i, '').trim().slice(0, 40);
    if (/(^|\s)\d{2,}(\s|$)/.test(nm)) return [];
    nm = nm.charAt(0).toUpperCase() + nm.slice(1);
    const px = Number(m[2].replace(/[ . ]/g, '')) * (/^k$/i.test(m[3] || '') ? 1000 : 1);
    if (nm.length >= 2 && px >= 5 && px <= 10_000_000) L.push({ nom: nm, prix: px, sortes: [] });
  }
  return L.slice(0, ARTICLES_MAX);
}
const cle = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
// Une deuxième page du cahier s'AJOUTE ; « riz 650 » CORRIGE le riz déjà lu.
export function fusionner(liste, nouveaux) {
  const out = (Array.isArray(liste) ? liste : []).map(a => ({ ...a }));
  for (const n of Array.isArray(nouveaux) ? nouveaux : []) {
    if (!n || !n.nom) continue;
    const a = { nom: propre(String(n.nom).replace(/</g, '‹').replace(/>/g, '›').replace(/"/g, '″'), 40), prix: Number(n.prix) > 0 ? Math.round(Number(n.prix)) : null,
      sortes: (Array.isArray(n.sortes) ? n.sortes : []).slice(0, 30).map(s => ({ nom: propre(String(s && s.nom || '').replace(/[<>"]/g, ' '), 30), prix: Number(s && s.prix) > 0 ? Math.round(Number(s.prix)) : null })).filter(s => s.nom) };
    if (cle(a.nom).length < 2) continue;
    const i = out.findIndex(x => cle(x.nom) === cle(a.nom));
    // Une correction change le PRIX ; le nom déjà montré reste (« riz 650 » ne fait pas « riz »).
    if (i >= 0) out[i] = { ...out[i], prix: a.prix != null ? a.prix : out[i].prix, sortes: a.sortes.length ? a.sortes : out[i].sortes };
    else if (out.length < ARTICLES_MAX) out.push(a);
  }
  return out;
}
const F = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' F';
export function recapitulatif(nom, L) {
  const lignes = L.slice(0, MONTRES_MAX).map(a => '• ' + a.nom + ' — ' + (a.prix ? F(a.prix) : '❓ prix ?'));
  const reste = L.length - MONTRES_MAX;
  return '📋 *' + nom + '* — j\'ai lu ' + L.length + ' article' + (L.length > 1 ? 's' : '') + ' :\n' + lignes.join('\n') + (reste > 0 ? '\n… et ' + reste + ' autre' + (reste > 1 ? 's' : '') : '')
    + '\n\nUne autre page du cahier ? Envoie sa photo. Un prix faux ? Écris « riz 650 ».';
}
export const lienInscription = (base, jeton) => String(base || 'https://myboutiq.online').replace(/\/+$/, '') + '/index.html?entrer=nouveau&src=inscriptionwa&i=' + jeton;
export const BOUTONS_LISTE = [{ id: 'ins_ok', titre: '✅ C\'est bon' }, { id: 'ins_mod', titre: '✏️ Corriger' }];

export const MSG_INS = {
  bienvenue: '👋 Bienvenue sur MyBoutiQ ! Je crée ta boutique en 1 minute, ici même.\n\n1️⃣ Comment s\'appelle ta boutique ?\n\n(Tu as déjà une boutique MyBoutiQ ? Mets ce numéro comme numéro du patron dans Réglages.)',
  nomRedemande: '1️⃣ Écris juste le nom de ta boutique (par exemple : « Ets Marie »).',
  prix: (nom) => '✅ *' + nom + '*\n\n2️⃣ Envoie la photo de ton cahier de prix 📷\nOu écris tes prix : riz 600, savon 250, huile 1 200\nOu dis-les en vocal 🎤\n\n(Pas maintenant ? écris « plus tard »)',
  illisible: 'Je n\'ai pas pu lire de prix 🙏 Renvoie une photo plus nette (de près, à la lumière), ou écris : riz 600, savon 250. Ou « plus tard ».',
  lecturesFinies: 'Tu as déjà envoyé beaucoup de photos aujourd\'hui 🙏 Écris tes prix (riz 600, savon 250), ou « plus tard » : tu les ajouteras dans ta caisse.',
  ferme: 'Je ne peux pas lire les photos à l\'instant 🙏 Écris tes prix (riz 600, savon 250), ou « plus tard ».',
  corriger: '✏️ Écris le bon prix (« riz 650 »), ou envoie une autre photo. Je mets la liste à jour.',
  lien: (nom, n, url) => '🎉 Presque fini !\n\nTouche ce lien et choisis tes 6 chiffres secrets : *' + nom + '* s\'ouvre' + (n ? ' avec tes ' + n + ' article' + (n > 1 ? 's' : '') : '') + '.\n👉 ' + url
    + '\n\nRien à installer, ça marche dans ton navigateur. Le lien est à toi seul : ne le transfère pas. Il marche ' + LIEN_HEURES + ' h.',
  rappelLien: (url) => 'Ton lien t\'attend 👇 Touche-le et choisis tes 6 chiffres secrets.\n👉 ' + url + '\n\n(Pour recommencer : écris « recommencer ».)',
  liensFinis: 'Tu as demandé plusieurs liens aujourd\'hui 🙏 Utilise le dernier, ou reviens demain.',
  vocal: 'Je n\'arrive pas à écouter ce vocal 🙏 Écris-le, s\'il te plaît.',
};
const OUI = /^\s*(✅\s*)?(c'?est bon|oui|ok|okay|d'accord|dac|valide[rz]?|go|parfait|yes)\b/i;
const PLUS_TARD = /^\s*(plus tard|passer|pas maintenant|apr[eè]s|later|skip)\b/i;
const RECOMMENCER = /^\s*(recommencer|recommence|restart|annuler)\b/i;
// Ce que le lien wa.me pré-remplit, et les saluts : jamais pris pour un nom.
const PAS_UN_NOM = /^\s*(cr[eé]er ma boutique|bonjour|bonsoir|salut|hello|hi|coucou|slt|bjr|cc|ok|oui)\b[\s!.?🙏👋]*$/i;

function nomSur(t) {
  const s = propre(String(t || '').replace(/[<>"`*_~]/g, ' ').replace(/\s+/g, ' '), 40);
  return /\p{L}/u.test(s) && s.length >= 2 && !PAS_UN_NOM.test(s) ? s : '';
}
function jetonNeuf() {
  const o = new Uint8Array(16); crypto.getRandomValues(o);
  return Array.from(o).map(b => b.toString(16).padStart(2, '0')).join('');
}

// ═══════════════════════════════════════════════════════════════════
//  inscrire(ev, S, n) — appelé par whatsapp.js quand un numéro qui n'a
//  AUCUNE boutique écrit au numéro de MyBoutiQ.
//  S, en plus des services de whatsapp.js :
//    lirePrix({image, texte}) → { articles } | { ferme:true }   (offres.js, plafonné pour tous)
//    creerInscription({jeton, tel, nom, articles}) → true
//    baseSite (facultatif)
// ═══════════════════════════════════════════════════════════════════
export async function inscrire(ev, S, n) {
  const maintenant = S.maintenant ? S.maintenant() : Date.now();
  const conv = (await S.lireConv(CODE_INSCRIPTION, ev.de, 'patron')) || {};
  conv.vus = Array.isArray(conv.vus) ? conv.vus : [];
  if (conv.vus.includes(ev.id)) return { fait: 'doublon' };
  conv.vus.push(ev.id); if (conv.vus.length > VUS_MAX) conv.vus = conv.vus.slice(-VUS_MAX);
  // Le compteur du jour (lectures payantes, liens).
  if (conv.jour !== jourDe(maintenant)) { conv.jour = jourDe(maintenant); conv.lectures = 0; conv.liens = 0; }
  // Une inscription abandonnée depuis plus de 48 h repart de zéro.
  if (conv.dernier && maintenant - conv.dernier > LIEN_HEURES * 3600e3) { conv.etape = null; conv.nom = ''; conv.articles = []; conv.lien = null; }
  conv.dernier = maintenant;
  const dire = async (m, fait) => { await S.ecrireConv(CODE_INSCRIPTION, ev.de, 'patron', conv); await S.envoyer(ev.numeroId, n.jeton, m); return { fait }; };
  const texteA = (t) => ({ messaging_product: 'whatsapp', recipient_type: 'individual', to: String(ev.de), type: 'text', text: { body: String(t).slice(0, 4000), preview_url: false } });
  const boutons = (t, b) => ({ messaging_product: 'whatsapp', recipient_type: 'individual', to: String(ev.de), type: 'interactive',
    interactive: { type: 'button', body: { text: String(t).slice(0, 1024) }, action: { buttons: b.map(x => ({ type: 'reply', reply: { id: x.id, title: x.titre } })) } } });

  // Le contenu : texte, photo, vocal (transcrit, pour qui n'écrit pas).
  let texte = String(ev.texte || '').trim(), image = null;
  if (ev.media && ev.media.type === 'audio') {
    const f = await S.telecharger(ev.media.id, n.jeton);
    texte = f && f.base64 && S.transcrire ? String(await S.transcrire(f.base64, f.mime || ev.media.mime, [], { pays: 'Cameroun', devise: 'F CFA' }) || '').trim() : '';
    if (!texte) return dire(texteA(MSG_INS.vocal), 'ins-vocal-illisible');
  }
  if (RECOMMENCER.test(texte)) { conv.etape = null; conv.nom = ''; conv.articles = []; conv.lien = null; }

  if (!conv.etape) { conv.etape = 'nom'; return dire(texteA(MSG_INS.bienvenue), 'ins-bienvenue'); }

  if (conv.etape === 'nom') {
    const nom = ev.media ? '' : nomSur(texte);
    if (!nom) return dire(texteA(MSG_INS.nomRedemande), 'ins-nom-redemande');
    conv.nom = nom; conv.articles = []; conv.etape = 'prix';
    return dire(texteA(MSG_INS.prix(nom)), 'ins-nom');
  }

  // Le lien est parti : on le redonne (la boutique, une fois créée et
  // synchronisée, est retrouvée par son numéro : whatsapp.js n'arrive plus ici).
  if (conv.etape === 'lien' && conv.lien) {
    if (maintenant - conv.lien.ts < LIEN_HEURES * 3600e3) return dire(texteA(MSG_INS.rappelLien(lienInscription(S.baseSite, conv.lien.jeton))), 'ins-rappel-lien');
    conv.etape = 'liste';
  }

  const donnerLien = async () => {
    if ((conv.liens || 0) >= LIENS_JOUR) return dire(texteA(MSG_INS.liensFinis), 'ins-liens-finis');
    const jeton = jetonNeuf();
    const articles = (conv.articles || []).filter(a => a.prix > 0 || (a.sortes || []).some(s => s.prix > 0)).slice(0, ARTICLES_MAX);
    await S.creerInscription({ jeton, tel: String(ev.de).replace(/\D/g, ''), nom: conv.nom, articles });
    conv.liens = (conv.liens || 0) + 1; conv.lien = { jeton, ts: maintenant }; conv.etape = 'lien';
    return dire(texteA(MSG_INS.lien(conv.nom, articles.length, lienInscription(S.baseSite, jeton))), 'ins-lien');
  };

  // ── 2. Les prix, puis 3. la liste à valider ──
  if (conv.etape === 'liste' && !ev.media && OUI.test(texte)) return donnerLien();
  if (!ev.media && PLUS_TARD.test(texte)) return donnerLien();
  if (conv.etape === 'liste' && !ev.media && /^\s*(✏️\s*)?corriger\b/i.test(texte)) return dire(texteA(MSG_INS.corriger), 'ins-corriger');

  let lus = [];
  if (ev.media && ev.media.type === 'image') {
    if ((conv.lectures || 0) >= LECTURES_JOUR) return dire(texteA(MSG_INS.lecturesFinies), 'ins-lectures-finies');
    const f = await S.telecharger(ev.media.id, n.jeton);
    if (f && f.base64) image = { type: f.mime || ev.media.mime || 'image/jpeg', base64: f.base64 };
    if (!image) return dire(texteA(MSG_INS.illisible), 'ins-illisible');
    conv.lectures = (conv.lectures || 0) + 1;
    const r = await S.lirePrix({ image, texte: '' }).catch(() => ({ articles: [] }));
    if (r && r.ferme) return dire(texteA(MSG_INS.ferme), 'ins-ferme');
    lus = (r && Array.isArray(r.articles) ? r.articles : []).map(a => ({ nom: a.nom, prix: a.prix, sortes: a.sortes || [] }));
  } else if (texte) {
    lus = prixTapes(texte);
    if (!lus.length && /\d/.test(texte) && (conv.lectures || 0) < LECTURES_JOUR) {
      // Une phrase que le code ne sait pas découper (« le savon c'est 250 et l'huile 1200 ») : l'IA la lit.
      conv.lectures = (conv.lectures || 0) + 1;
      const r = await S.lirePrix({ image: null, texte }).catch(() => ({ articles: [] }));
      if (r && r.ferme) return dire(texteA(MSG_INS.ferme), 'ins-ferme');
      lus = (r && Array.isArray(r.articles) ? r.articles : []).map(a => ({ nom: a.nom, prix: a.prix, sortes: a.sortes || [] }));
    }
  }
  if (!lus.length) {
    if (conv.etape === 'liste') return dire(boutons(recapitulatif(conv.nom, conv.articles), BOUTONS_LISTE), 'ins-liste-redite');
    return dire(texteA(MSG_INS.illisible), 'ins-illisible');
  }
  conv.articles = fusionner(conv.articles, lus);
  conv.etape = 'liste';
  return dire(boutons(recapitulatif(conv.nom, conv.articles), BOUTONS_LISTE), 'ins-liste');
}
