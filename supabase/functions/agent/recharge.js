// ═══════════════════════════════════════════════════════════════════
//  agent — LA RÈGLE DE PRIX : « gratuit, mais susceptible de changer »
//  (le patron, 04/12/2026).
//
//  Tout est gratuit aujourd'hui. Le jour où MyVendeur devient payant, on
//  change UNE ligne en base (agent_reglages : payant_des), sans republier
//  l'app ni redéployer la fonction. Ce fichier dit, pour une boutique et un
//  instant donnés, si MyVendeur peut répondre, et combien il lui reste.
//
//  Même gratuit, un PLAFOND PAR JOUR : la facture Anthropic est celle du
//  patron, et un numéro qui envoie 10 000 messages ne doit pas la vider.
//  Quand le plafond est atteint, MyVendeur ne se tait pas : il répond « je
//  préviens le commerçant » (cerveau.js, credit = 0).
//
//  L'usage est compté dès le premier jour (agent_usage), payant ou non :
//  c'est ce qui permettra de fixer un prix sur de vrais chiffres.
//  Sans dépendance : pur calcul, testé au banc t386.
// ═══════════════════════════════════════════════════════════════════

// Ce qui vaut si la ligne de réglages manque ou est abîmée : gratuit, prudent.
export const REGLAGES_DEFAUT = Object.freeze({
  payant_des: null,          // 'AAAA-MM-JJ' : à partir de ce jour (heure de Douala), MyVendeur compte la recharge
  offertes_mois: 1000,       // réponses offertes chaque mois quand c'est payant
  plafond_jour: 300,         // anti-abus, même gratuit : réponses par boutique et par jour
  images_jour: 60,           // images lues par boutique et par jour
  message: 'MyVendeur est gratuit pendant le lancement. On te prévient un mois avant tout changement.',
});

const entierPositif = (x, defaut) => { const n = Math.floor(Number(x)); return Number.isFinite(n) && n >= 0 ? n : defaut; };
export function lireReglages(r) {
  const x = r || {};
  return {
    payant_des: /^\d{4}-\d{2}-\d{2}$/.test(String(x.payant_des || '')) ? String(x.payant_des) : null,
    offertes_mois: entierPositif(x.offertes_mois, REGLAGES_DEFAUT.offertes_mois),
    plafond_jour: entierPositif(x.plafond_jour, REGLAGES_DEFAUT.plafond_jour),
    images_jour: entierPositif(x.images_jour, REGLAGES_DEFAUT.images_jour),
    message: String(x.message || REGLAGES_DEFAUT.message).slice(0, 300),
  };
}

export function jourDouala(maintenant = Date.now(), fuseau = 'Africa/Douala') {
  return new Intl.DateTimeFormat('fr-CA', { timeZone: fuseau, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(maintenant));
}

// reglages : la ligne agent_reglages ; boutique : sa ligne agent_boutiques
// ({ actif, recharge }) ; usage : { jour: {reponses, images}, mois: {reponses} }.
// Rend { ok, payant, credit, motif, message } — `credit` est ce que reçoit
// repondre() : null = pas de compteur à afficher, 0 = « je préviens le commerçant ».
export function politique(reglages, boutique, usage, maintenant = Date.now()) {
  const R = lireReglages(reglages);
  const u = usage || {}, j = u.jour || {}, m = u.mois || {};
  if (!boutique || boutique.actif === false) return { ok: false, payant: false, credit: 0, motif: 'non_active', message: R.message };
  const resteJour = Math.max(0, R.plafond_jour - (Number(j.reponses) || 0));
  const imagesOk = (Number(j.images) || 0) < R.images_jour;
  const payant = !!(R.payant_des && jourDouala(maintenant) >= R.payant_des);
  if (!payant) {
    // Gratuit : seul le plafond du jour compte.
    return { ok: resteJour > 0, payant: false, credit: resteJour, imagesOk, motif: resteJour > 0 ? null : 'plafond_jour', message: R.message };
  }
  // Payant : les réponses offertes du mois, puis la recharge achetée.
  const resteMois = Math.max(0, R.offertes_mois - (Number(m.reponses) || 0)) + Math.max(0, Math.floor(Number(boutique.recharge) || 0));
  const credit = Math.min(resteJour, resteMois);
  return { ok: credit > 0, payant: true, credit, imagesOk, motif: credit > 0 ? null : (resteMois <= 0 ? 'recharge' : 'plafond_jour'), message: R.message };
}

// Le coût estimé d'une réponse, d'après les jetons (prix publics de
// novembre 2026, $ par million). Lecture du cache ≈ 0,1× l'entrée, écriture
// ≈ 1,25×. Sert à agent_usage.cout_usd : savoir ce que coûte vraiment une
// boutique avant de fixer un prix.
const PRIX = { 'claude-haiku-5-5': [0.10, 0.50], 'claude-sonnet-5-5': [2, 10] };
export function coutUSD(modele, u) {
  const [pe, ps] = PRIX[modele] || PRIX['claude-sonnet-5-5'];
  const x = u || {};
  return ((Number(x.entree) || 0) * pe + (Number(x.cache_lu) || 0) * pe * 0.1 + (Number(x.cache_ecrit) || 0) * pe * 1.25 + (Number(x.sortie) || 0) * ps) / 1e6;
}
