// La VRAIE fonction `payer`, contre un faux Supabase et un faux CamerPay.
import { createHmac } from 'node:crypto';
import { avisValide, ouvrirPaiement, lirePaiement } from './camerpay.js';
let ok = 0, ko = 0; const t = (c, m) => { if (c) { ok++; console.log('✅', m); } else { ko++; console.log('❌', m); } };
const ENV = { SUPABASE_URL: 'https://supa.test', SUPABASE_SERVICE_ROLE_KEY: 'k', CAMERPAY_JETON: 'JETON-SECRET', CAMERPAY_SECRET: 'S3CRET' };
let handler; globalThis.Deno = { env: { get: k => ENV[k] }, serve: h => { handler = h; } };
const W = globalThis.__W = { rpc: [], paie: {}, admins: ['ADM'], users: { jA: 'ADM', jB: 'BOB' } };
const REF = '5add2319-f71b-4f2d-a4f4-97fe0d11c1d4', ID = '11111111-2222-4333-8444-555555555555';
let cp = { init: { s: 201, j: { success: true, transaction_uuid: REF, pay_url: 'https://camerpay.biz/pay/' + REF } }, etat: null }, envois = [];
globalThis.fetch = async (u, i) => { envois.push({ u: String(u), i }); const x = String(u).endsWith('/initiate') ? cp.init : cp.etat; if (!x) throw new Error('réseau'); return new Response(JSON.stringify(x.j), { status: x.s }); };
W.repRpc = (n, a) => {
  if (n === 'abo_devis') return [{ formule: 'fondateur', montant: 2000, boutiques: 1 }];
  if (n === 'abo_ouvrir') { W.paie[ID] = { id: ID, user_id: a.p_user, statut: 'attente', formule: 'fondateur', montant: 2000, ref_op: null }; return [{ id: ID, formule: 'fondateur', montant: 2000, lien: null, motif: null }]; }
  if (n === 'abo_confirmer') { const p = W.paie[a.p_id]; if (a.p_statut === 'completed') Object.assign(p, { statut: 'paye', bac_a_sable: a.p_sable, jusqu: '2027-06-30' }); return [p]; }
};
await import('./index.ts');
const appel = async (corps, j) => { const r = await handler(new Request('https://x/payer', { method: 'POST', headers: j ? { authorization: 'Bearer ' + j } : {}, body: JSON.stringify(corps) })); return { s: r.status, j: await r.json() }; };
const avis = async (p) => (await handler(new Request('https://x/payer?avis=1', { method: 'POST', body: new URLSearchParams(p) }))).status;
const signe = (p, s = 'S3CRET') => ({ ...p, signature: createHmac('sha256', s).update([p.uuid, p.invoice_id, p.status, p.amount].join('|')).digest('hex') });

// ── La signature : le cas donné par la documentation de CamerPay
const doc = new URLSearchParams({ uuid: REF, invoice_id: 'FACT-001', status: 'completed', amount: '10000.00', signature: 'feab3068de64a00e07ecddc6990570a621eb3d725f9efb728b6a9ca2e455bc37' });
t(await avisValide(doc, 'test_secret_key_123'), 'signature : l\'exemple de la documentation CamerPay passe');
t(!await avisValide(doc, 'autre') && !await avisValide(doc, '') && !await avisValide(new URLSearchParams({ ...Object.fromEntries(doc), amount: '20000.00' }), 'test_secret_key_123'), 'autre secret, secret absent ou montant changé : refusée');

// ── Qui a le droit
t((await appel({ action: 'offre' })).s === 401, 'sans compte : refusé');
t((await appel({ action: 'offre', code: 'C', formule: 'pro' }, 'jB')).j.ouvert === false, 'en essai : fermé à un commerçant');
t((await appel({ action: 'ouvrir', code: 'C', formule: 'pro' }, 'jB')).j.ouvert === false && envois.length === 0, 'il ne peut pas non plus l\'ouvrir en appelant le serveur à la main');
const of = await appel({ action: 'offre', code: 'C', formule: 'pro' }, 'jA');
t(of.j.ouvert && of.j.montant === 2000, 'ouvert à l\'administrateur, prix du serveur');

// ── Ouvrir
const o = await appel({ action: 'ouvrir', code: 'C', formule: 'pro', montant: 1 }, 'jA');
const env = JSON.parse(envois[0].i.body);
t(o.j.lien === 'https://camerpay.biz/pay/' + REF && env.amount === 2000 && env.currency === 'XAF', 'le montant vient du serveur : « montant: 1 » envoyé par le téléphone est ignoré');
t(env.momo_customer_fees === false && env.merchant_invoice_id === ID && env.idempotency_key === ID && /payer\?avis=1$/.test(env.merchant_callback_url) && env.merchant_return_url.endsWith('?paiement=' + ID), 'pas de frais ajoutés au client ; référence, avis et retour corrects');
t(!/JETON|S3CRET/.test(JSON.stringify(o.j)) && !Object.keys(env).some(k => /phone|name|email/.test(k)), 'le jeton ne sort pas, aucune donnée personnelle n\'est envoyée');
t(W.paie[ID].ref_op === REF, 'la référence CamerPay est gardée');
for (const [s, e] of [[401, 'jeton'], [402, 'plafond'], [403, 'dossier']]) t((await ouvrirPaiement('J', { id: ID, montant: 500 }, { fetchFn: async () => new Response('{}', { status: s }) })).erreur === e, `CamerPay répond ${s} : « ${e} »`);
for (const l of ['https://camerpay.biz.evil.com/x', 'http://camerpay.biz/x', 'javascript:alert(1)']) t((await ouvrirPaiement('J', { id: ID, montant: 500 }, { fetchFn: async () => new Response(JSON.stringify({ transaction_uuid: REF, pay_url: l })) })).erreur === 'lien', 'lien refusé : ' + l);

// ── Vérifier
const E = (x) => ({ s: 200, j: { success: true, transaction_uuid: REF, status: 'completed', amount: '2000.00', currency: 'XAF', merchant_invoice_id: ID, is_sandbox: false, payment_method: 'mtn_momo', ...x } });
for (const [x, m] of [[{ merchant_invoice_id: 'autre' }, 'la référence d\'un autre paiement'], [{ is_sandbox: undefined }, 'réel ou simulé non précisé'], [{ currency: 'USD' }, 'une autre monnaie'], [{ transaction_uuid: ID }, 'une autre transaction']])
  t(await lirePaiement('J', REF, ID, { fetchFn: async () => new Response(JSON.stringify(E(x).j)) }) === null, 'réponse écartée : ' + m);
const conf = () => W.rpc.filter(r => r[0] === 'abo_confirmer');
const bon = { uuid: REF, invoice_id: ID, status: 'completed', amount: '2000.00' };
t(await avis(signe(bon, 'FAUX')) === 401 && conf().length === 0, 'faux avis « payé » : rejeté');
cp.etat = E({ status: 'pending' }); await avis(signe(bon));
t(W.paie[ID].statut === 'attente', 'avis bien signé mais CamerPay dit « en attente » : rien n\'est activé');
t((await appel({ action: 'etat', id: ID }, 'jB')).s === 404, 'un autre compte ne voit pas ce paiement');
cp.etat = null; t((await appel({ action: 'etat', id: ID }, 'jA')).j.statut === 'attente', 'CamerPay injoignable : on attend, on ne conclut pas');
cp.etat = E({}); t(await avis(signe(bon)) === 200 && W.paie[ID].statut === 'paye', 'payé : confirmé');
const c = conf().at(-1)[1]; t(c.p_montant === 2000 && c.p_sable === false && c.p_moyen === 'mtn_momo', 'la base reçoit ce que CamerPay a dit, pas ce que l\'avis disait');
ENV.CAMERPAY_JETON = '';
t((await appel({ action: 'offre', code: 'C', formule: 'pro' }, 'jA')).j.ouvert === false && (await appel({ action: 'etat', id: ID }, 'jA')).j.statut === 'paye', 'jeton retiré : la porte se ferme, celui qui a payé garde sa réponse');
ENV.CAMERPAY_JETON = 'J'; ENV.CAMERPAY_OUVERT = 'oui';
t((await appel({ action: 'offre', code: 'C', formule: 'pro' }, 'jB')).j.ouvert === true, 'CAMERPAY_OUVERT = oui : ouvert à tous');
console.log(`payer : ${ok + ko} vérifications`); process.exit(ko ? 1 : 0);
