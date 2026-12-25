// ═══════════════════════════════════════════════════════════════════
//  payer — CE QUI PARLE À CAMERPAY (camerpay.biz, lu le 25/12/2026).
//  ⚠️ Pas CamPay (campay.net), que `agent/campay.js` connaît : deux sociétés.
//  Sans dépendance : testé au banc t455 avec un faux fetch.
// ═══════════════════════════════════════════════════════════════════
export const API = 'https://camerpay.biz/api';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const estUuid = (x) => UUID.test(String(x || ''));

async function appel(chemin, jeton, corps, fetchFn) {
  const arret = AbortSignal.timeout(20000);
  const r = await fetchFn(API + chemin, { method: corps ? 'POST' : 'GET', signal: arret, redirect: 'error',
    headers: { Authorization: 'Bearer ' + jeton, Accept: 'application/json', 'Content-Type': 'application/json' },
    ...(corps ? { body: JSON.stringify(corps) } : {}) });
  let j = null; try { j = await r.json(); } catch { /* pas du JSON */ }
  return { statut: r.status, j };
}

// Rend {ref, lien} ou {erreur}. Le lien ne peut mener que chez CamerPay.
export async function ouvrirPaiement(jeton, { id, montant, retour, avis }, { fetchFn = fetch } = {}) {
  if (!jeton) return { erreur: 'ferme' };
  try {
    const { statut, j } = await appel('/payment/initiate', jeton, {
      amount: montant, currency: 'XAF', merchant_invoice_id: id, idempotency_key: id, source: 'myboutiq',
      merchant_callback_url: avis, merchant_return_url: retour,
      // Il paie EXACTEMENT le prix affiché : jamais de frais ajoutés sur sa ligne.
      momo_customer_fees: false,
    }, fetchFn);
    if (statut === 401) return { erreur: 'jeton' };
    if (statut === 402) return { erreur: 'plafond' };
    if (statut === 403) return { erreur: 'dossier' };          // pièce d'identité ou contrat pas validés
    const ref = j && j.transaction_uuid, lien = String((j && (j.pay_url || j.redirect_url)) || '');
    if ((statut !== 200 && statut !== 201) || !estUuid(ref)) return { erreur: 'refus-' + statut };
    let u = null; try { u = new URL(lien); } catch { /* lien illisible */ }
    if (!u || u.protocol !== 'https:' || u.hostname !== 'camerpay.biz') return { erreur: 'lien' };
    return { ref, lien: u.href };
  } catch { return { erreur: 'reseau' }; }
}

// ⚠️ LA SEULE RÉPONSE QUI FAIT FOI. L'avis (webhook) ne signe pas `is_sandbox`,
// et il se perd si notre serveur répond mal : on redemande toujours à CamerPay.
export async function lirePaiement(jeton, ref, id, { fetchFn = fetch } = {}) {
  if (!jeton || !estUuid(ref)) return null;
  try {
    const { statut, j } = await appel('/payment/' + ref + '/status', jeton, null, fetchFn);
    if (statut !== 200 || !j || j.success === false) return null;
    if (String(j.transaction_uuid) !== ref || String(j.merchant_invoice_id) !== id) return null;
    if (j.currency !== 'XAF' || typeof j.is_sandbox !== 'boolean') return null;
    const montant = Number(j.amount);
    if (!Number.isFinite(montant)) return null;
    return { statut: String(j.status || ''), montant, sable: j.is_sandbox, moyen: String(j.payment_method || '') };
  } catch { return null; }
}

// L'avis : HMAC-SHA256 de « uuid|invoice_id|status|amount », PAS du corps brut.
export async function avisValide(p, secret) {
  if (!secret) return false;
  const recu = String(p.get('signature') || '');
  if (!/^[0-9a-f]{64}$/.test(recu)) return false;
  const texte = ['uuid', 'invoice_id', 'status', 'amount'].map((k) => p.get(k) || '').join('|');
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = [...new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(texte)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  let d = 0; for (let i = 0; i < 64; i++) d |= s.charCodeAt(i) ^ recu.charCodeAt(i);
  return d === 0;
}
