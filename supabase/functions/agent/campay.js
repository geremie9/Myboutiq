// ═══════════════════════════════════════════════════════════════════
//  agent — LE LIEN DE PAIEMENT MOBILE MONEY (25.01, opérateur recommandé :
//  CamPay — MTN et Orange au Cameroun, une API, des liens de paiement).
//
//  Le client paie par un lien ; l'opérateur prévient notre serveur (webhook
//  signé) ; la commande est marquée PAYÉE par l'opérateur, plus jamais sur la
//  foi d'une capture d'écran (l'arnaque n° 1).
//  ⚠️ FERMÉ tant que le patron n'a pas décidé À QUI l'argent arrive (son
//  compte CamPay à lui, ou celui de MyBoutiQ qui reverse) et posé les
//  Secrets CAMPAY_UTILISATEUR / CAMPAY_MOT_DE_PASSE / CAMPAY_CLE_WEBHOOK, plus
//  PAIEMENT_LIEN_ACTIF = oui. Les adresses de l'API sont celles de la
//  documentation CamPay au 06/12/2026 : à revérifier à l'ouverture du compte.
//  Sans dépendance : testé au banc t428 avec un faux fetch.
// ═══════════════════════════════════════════════════════════════════
export const CAMPAY = { prod: 'https://www.campay.net/api', demo: 'https://demo.campay.net/api' };

export async function jetonCampay(base, utilisateur, motDePasse, { fetchFn = fetch } = {}) {
  if (!utilisateur || !motDePasse) return null;
  try {
    const r = await fetchFn(base + '/token/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: utilisateur, password: motDePasse }) });
    if (!r.ok) return null;
    const j = await r.json();
    return j && typeof j.token === 'string' ? j.token : null;
  } catch { return null; }
}
// Rend l'adresse du lien (https uniquement, chez CamPay) ou null.
export async function lienCampay(base, jeton, { montant, reference, description, retour }, { fetchFn = fetch } = {}) {
  const m = Math.round(Number(montant) || 0);
  if (!jeton || !(m >= 100 && m <= 5000000) || !/^[A-Za-z0-9_-]{6,64}$/.test(String(reference || ''))) return null;
  try {
    const r = await fetchFn(base + '/get_payment_link/', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Token ' + jeton },
      body: JSON.stringify({ amount: String(m), currency: 'XAF', description: String(description || 'Commande').replace(/[<>"]/g, ' ').slice(0, 100), external_reference: reference,
        redirect_url: retour || 'https://myboutiq.online/', failure_redirect_url: retour || 'https://myboutiq.online/', payment_options: 'MOMO' }) });
    if (!r.ok) return null;
    const j = await r.json();
    const l = String((j && (j.link || j.payment_link)) || '');
    return /^https:\/\/([a-z0-9-]+\.)*campay\.net\//.test(l) ? l : null;
  } catch { return null; }
}
// La signature du webhook : un JWT HS256 signé avec la clé webhook CamPay.
const b64url = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function verifierSignatureCampay(jwt, cle) {
  const p = String(jwt || '').split('.');
  if (p.length !== 3 || !cle) return null;
  try {
    const h = JSON.parse(atob(p[0].replace(/-/g, '+').replace(/_/g, '/')));
    if (h.alg !== 'HS256') return null;
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(cle), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = b64url(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(p[0] + '.' + p[1])));
    let d = sig.length ^ p[2].length; for (let i = 0; i < sig.length; i++) d |= sig.charCodeAt(i) ^ (p[2].charCodeAt(i) || 0);
    if (d !== 0) return null;
    return JSON.parse(atob(p[1].replace(/-/g, '+').replace(/_/g, '/'))) || {};
  } catch { return null; }
}
