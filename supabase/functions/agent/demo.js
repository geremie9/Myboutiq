// ═══════════════════════════════════════════════════════════════════
//  agent — LE LIEN PUBLIC ET LE NOM DANS TOUTES LES LANGUES (06/12/2026).
//
//  Le patron : « à travers juste un lien, n'importe qui arrive à tester ;
//  mais l'agent te prévient : pour des réponses fluides, crée ta boutique
//  sur MyBoutiQ avec tes données » — puis « 10 messages par jour et 2000
//  tous, go ». Et : « le nom de l'assistant doit être transformable en
//  langue de l'utilisateur ».
//
//  · La boutique d'exemple : fictive (aucun vrai commerçant), avec de vrais
//    prix du marché de Douala, des sortes, du stock, des infos de livraison
//    et de paiement — pour que l'essai montre ce que fait le vendeur.
//  · Le nom : « My » reste (la marque), suivi du mot « vendeur » de la
//    langue. Le vendeur parle de toute façon la langue du client.
//  · Les rappels sont écrits par le CODE (pas par le modèle) : ils arrivent
//    toujours, au bon moment, sans coûter une réponse.
//  Sans dépendance, comme cerveau.js : testé au banc t401.
// ═══════════════════════════════════════════════════════════════════

export const DEMO_CODE = 'DEMO-VENDEUR';   // pas une boutique : la purge de nuit efface ses conversations

// La langue du téléphone (« fr-CM », « zh-Hans-CN », « en ») → le nom.
export const NOMS = {
  fr: 'MyVendeur', en: 'MySeller', es: 'MyVendedor', pt: 'MyVendedor', it: 'MyVenditore', de: 'MyVerkäufer',
  nl: 'MyVerkoper', tr: 'MySatıcı', ru: 'MyПродавец', ar: 'My بائع', zh: 'My店员', ja: 'My店員', ko: 'My판매원',
  hi: 'Myविक्रेता', sw: 'MyMuuzaji', ha: 'MyƊanKasuwa', ln: 'MyMoteki', wo: 'MyJaaykat', yo: 'MyOníṣòwò',
  ig: 'MyOnyeAhịa', am: 'Myሻጭ',
};
export function langueDe(l) { return String(l || '').toLowerCase().replace(/[^a-z]/g, ' ').trim().split(' ')[0].slice(0, 3); }
export function nomVendeur(l) { const k = langueDe(l); return NOMS[k] || NOMS[k.slice(0, 2)] || NOMS.fr; }
const en = (l) => { const k = langueDe(l); return k && k !== 'fr' && !['wo', 'ln'].includes(k); };

// La boutique d'exemple. `prenom` = le nom du vendeur dans la langue de
// celui qui essaie : c'est ainsi qu'il se présente.
export function boutiqueDemo(langue) {
  return {
    cfg: {
      nom: 'Chic Akwa (boutique d\'exemple)', code: DEMO_CODE, lang: en(langue) ? 'en' : 'fr',
      agent: {
        prenom: nomVendeur(langue), remiseMax: 10,
        livraison: 'Akwa et Bonanjo 1 000 F, Bonamoussadi et Makepe 1 500 F, le reste de Douala 2 000 F. Livré le jour même avant 16 h',
        paiement: ['orange', 'mtn', 'livraison'],
        horaires: '8 h – 20 h, fermé le dimanche',
        missions: ['repondre', 'commandes', 'bilan'], metier: 'mode',
      },
    },
    articles: [
      { id: 1, nm: 'Robe pagne wax', cat: 'Vêtements', px: 8000, pa: 5500, stk: 9, vr: [
        { id: 11, nm: 'Rouge, taille M', px: 8000, stk: 3 }, { id: 12, nm: 'Rouge, taille L', px: 8000, stk: 2 },
        { id: 13, nm: 'Bleue, taille M', px: 8000, stk: 4 }] },
      { id: 2, nm: 'Pagne wax 6 yards', cat: 'Tissus', px: 12000, pa: 8500, stk: 15 },
      { id: 3, nm: 'Sac à main simili cuir', cat: 'Sacs', px: 15000, pa: 9000, stk: 6, vr: [
        { id: 31, nm: 'Noir', px: 15000, stk: 4 }, { id: 32, nm: 'Marron', px: 15000, stk: 2 }] },
      { id: 4, nm: 'Sandales femme', cat: 'Chaussures', px: 6500, pa: 4000, stk: 12, vr: [
        { id: 41, nm: 'Pointure 38', px: 6500, stk: 4 }, { id: 42, nm: 'Pointure 39', px: 6500, stk: 5 }, { id: 43, nm: 'Pointure 40', px: 6500, stk: 3 }] },
      { id: 5, nm: 'Crème karité 250 ml', cat: 'Beauté', px: 2500, pa: 1500, stk: 30 },
      { id: 6, nm: 'Perruque lisse 20 pouces', cat: 'Beauté', px: 18000, pa: 13500, stk: 3 },
      { id: 7, nm: 'Boucles d\'oreilles dorées', cat: 'Bijoux', px: 3000, pa: 1200, stk: 0 },
      { id: 8, nm: 'Chemise homme manches courtes', cat: 'Vêtements', px: 7000, pa: 4500, stk: 8 },
    ],
    clients: [],
  };
}

// Dit une fois, au premier message, au vendeur (message système) : il est en
// démonstration, et il ne prétend pas qu'une vraie commande partira.
export const CONSIGNE_DEMO = 'Démonstration publique : la boutique est un EXEMPLE. Une commande créée ici ne part chez personne : dis-le simplement si on te demande de livrer pour de vrai. Réponds comme un vrai vendeur, dans la langue de la personne.';

// Les rappels écrits par le code : au 5e message, puis quand il en reste 1.
export function rappel(n, reste, langue) {
  const E = en(langue);
  if (reste === 1) return E
    ? '\n\n⏳ 1 message left today. With YOUR shop on MyBoutiQ, I answer with your items and prices, every day: myboutiq.online'
    : '\n\n⏳ Il te reste 1 message aujourd\'hui. Avec TA boutique sur MyBoutiQ, je réponds avec tes articles et tes prix, tous les jours : myboutiq.online';
  if (n === 5) return E
    ? '\n\n💡 This is a sample shop. With YOUR shop on MyBoutiQ (free, 2 minutes), I know your stock, your prices and your deliveries.'
    : '\n\n💡 Ici, c\'est une boutique d\'exemple. Avec TA boutique sur MyBoutiQ (gratuit, 2 minutes), je connais ton stock, tes prix et tes livraisons.';
  return '';
}
export function messageRefus(motif, langue) {
  const E = en(langue);
  if (motif === 'global') return E ? 'Lots of people are trying today: come back tomorrow, or create your shop to try with your own prices.' : 'Beaucoup de monde essaie aujourd\'hui : reviens demain, ou crée ta boutique pour essayer avec tes prix.';
  return E ? 'That\'s 10 messages for today. Come back tomorrow, or create your shop on MyBoutiQ to try with your own items.' : 'C\'est fini pour aujourd\'hui (10 messages). Reviens demain, ou crée ta boutique sur MyBoutiQ pour essayer avec tes articles.';
}

// ═══════════════════════════════════════════════════════════════════
//  ⭐ 25.02 — GOÛTER AVEC TES PRIX (le patron : « un seul : le commerçant
//  goûte notre agent et on le convainc, doucement, à travers ses peurs, de
//  créer son compte » ; « la simplicité et l'acquisition sont primordiales »).
//  Sur myboutiq.online/vendeur, le commerçant prend en photo son cahier de
//  prix (action demo_prix, offres.js) ; la démo continue avec SES articles.
//  ⚠️ Rien n'est gardé au serveur : les articles vivent dans SON téléphone
//  et reviennent à chaque message, nettoyés ici comme un texte d'ailleurs.
//  Le stock n'est jamais connu : le vendeur dit « disponible sous réserve ».
// ═══════════════════════════════════════════════════════════════════
export const ARTICLES_VISITEUR_MAX = 80;
export function boutiqueVisiteur(articles, langue) {
  const net = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>"`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const px = (x) => { const n = Math.round(Number(x)); return Number.isFinite(n) && n >= 5 && n <= 10000000 ? n : 0; };
  const out = [];
  for (const a of (Array.isArray(articles) ? articles : []).slice(0, 200)) {
    if (out.length >= ARTICLES_VISITEUR_MAX) break;
    const nm = net(a && a.nom, 40); if (nm.length < 2) continue;
    const id = out.length + 1, p = px(a.prix);
    const vr = (Array.isArray(a.sortes) ? a.sortes : []).slice(0, 12).map((s, i) => ({ id: id * 100 + i + 1, nm: net(s && s.nom, 30), px: px(s && s.prix) || p })).filter(s => s.nm && s.px);
    if (!p && !vr.length) continue;
    out.push({ id, nm, cat: net(a.categorie, 24), px: p || Math.min(...vr.map(s => s.px)), vr });
  }
  if (!out.length) return null;
  return { cfg: { nom: en(langue) ? 'Your shop (trial)' : 'Ta boutique (essai)', code: DEMO_CODE, lang: en(langue) ? 'en' : 'fr',
    agent: { prenom: nomVendeur(langue), remiseMax: 10, missions: ['repondre', 'commandes', 'bilan'] } }, articles: out, clients: [] };
}
// Ses peurs, avec des réponses VRAIES (rien qui ne soit déjà dans l'app).
export const CONSIGNE_VISITEUR = 'Démonstration : la personne est un COMMERÇANT qui essaie son futur vendeur avec SES prix, lus sur sa photo. Joue son vendeur face à un client. Le stock n\'est pas connu : dis « disponible, je confirme ». S\'il parle en commerçant (prix, c\'est compliqué, internet, ses données, il ne lit pas bien), réponds en une ou deux phrases, vrai et rassurant : la caisse MyBoutiQ est gratuite pour commencer ; elle marche même sans internet ; il peut parler au téléphone au lieu d\'écrire ; ses prix et ses ventes restent à lui, aucune autre boutique ne les voit ; pour garder ces prix, il appuie sur « Garde ta boutique », il n\'a que son nom de boutique et son numéro à donner. Ne promets rien d\'autre : ni date, ni prix pour le vendeur WhatsApp.';
export function rappelVisiteur(reste, langue) {
  if (reste !== 1) return '';
  return en(langue) ? '\n\n⏳ 1 message left today. Tap « Keep my shop »: your prices are already in.' : '\n\n⏳ Il te reste 1 message aujourd\'hui. Appuie sur « Garde ta boutique » : tes prix sont déjà dedans.';
}
