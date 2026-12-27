// ═══════════════════════════════════════════════════════════════════
//  payer — l'abonnement par Orange Money ou MTN, avec CamerPay (25.27).
//
//  offre  : ce compte peut-il payer ici, et combien ?
//  ouvrir : crée le paiement, rend le lien de la page CamerPay
//  etat   : au retour, redemande à CamerPay et active la formule
//  ?avis=1 : CamerPay prévient (webhook signé)
//
//  ⚠️ EN ESSAI : tant que le Secret CAMERPAY_OUVERT ne vaut pas « oui »,
//  seuls les administrateurs (app_admins) y ont accès. Les autres gardent
//  « Demander le numéro » sur WhatsApp.
//  ⚠️ verify_jwt est coupé : CamerPay n'a pas de jeton. Chaque action
//  vérifie donc le compte elle-même, et l'avis sa signature.
//  Secrets : CAMERPAY_JETON, CAMERPAY_SECRET (l'avis), CAMERPAY_OUVERT.
// ═══════════════════════════════════════════════════════════════════
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { ouvrirPaiement, lirePaiement, avisValide, estUuid } from './camerpay.js';

const URL_SUPA = Deno.env.get('SUPABASE_URL')!;
const db = createClient(URL_SUPA, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } });
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const rep = (corps: unknown, statut = 200) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...CORS, 'Content-Type': 'application/json' } });
const jeton = () => Deno.env.get('CAMERPAY_JETON') || '';

async function compteDe(req: Request) {
  const j = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!j) return null;
  const { data } = await db.auth.getUser(j);
  return data && data.user ? data.user : null;
}
async function permis(uid: string) {
  if (!jeton()) return false;
  if (Deno.env.get('CAMERPAY_OUVERT') === 'oui') return true;
  const { data } = await db.from('app_admins').select('user_id').eq('user_id', uid).maybeSingle();
  return !!data;
}
// Redemande à CamerPay, puis laisse la base décider (une seule fois).
async function verifier(p: { id: string; ref_op: string | null }) {
  const e = p.ref_op ? await lirePaiement(jeton(), p.ref_op, p.id) : null;
  if (!e) return null;
  const { data, error } = await db.rpc('abo_confirmer',
    { p_id: p.id, p_statut: e.statut, p_montant: e.montant, p_sable: e.sable, p_moyen: e.moyen });
  if (error) throw new Error(error.message);
  return (data && data[0]) || null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return rep({ erreur: 'methode' }, 405);
  try {
    if (new URL(req.url).searchParams.get('avis') === '1') {
      const brut = await req.text();
      if (brut.length > 20000) return new Response('trop gros', { status: 413 });
      const p = new URLSearchParams(brut);
      if (!(await avisValide(p, Deno.env.get('CAMERPAY_SECRET') || ''))) return new Response('signature', { status: 401 });
      const id = String(p.get('invoice_id') || '');
      if (!estUuid(id)) return new Response('ok');
      const { data } = await db.from('abo_paiements').select('id, ref_op').eq('id', id).maybeSingle();
      if (data && data.ref_op === p.get('uuid')) await verifier(data);
      return new Response('ok');
    }

    const u = await compteDe(req);
    if (!u) return rep({ erreur: 'non-connecte' }, 401);
    let c: any = {};
    try { c = await req.json(); } catch (_) { /* corps vide */ }
    const action = String(c.action || '');

    // L'état d'un paiement reste lisible même si la porte s'est refermée :
    // celui qui a payé doit toujours recevoir ce qu'il a payé.
    if (action === 'etat') {
      if (!estUuid(c.id)) return rep({ erreur: 'id' }, 400);
      const { data: p } = await db.from('abo_paiements').select('id, ref_op, user_id, statut, formule, montant, jusqu, bac_a_sable')
        .eq('id', c.id).eq('user_id', u.id).maybeSingle();
      if (!p) return rep({ erreur: 'inconnu' }, 404);
      const v = p.statut === 'paye' ? p : (await verifier(p)) || p;
      return rep({ ok: true, statut: v.statut, formule: v.formule, montant: v.montant, jusqu: v.jusqu, sable: v.bac_a_sable });
    }

    if (action === 'offre' || action === 'ouvrir') {
      if (!(await permis(u.id))) return rep({ ok: true, ouvert: false });
      const code = String(c.code || '').slice(0, 20), formule = String(c.formule || '').slice(0, 20);
      // 25.36 — la semaine passe par ses propres fonctions ; le mois ne change pas.
      const semaine = c.duree === 'semaine';
      if (action === 'offre') {
        const { data } = semaine
          ? await db.rpc('abo_devis_duree', { p_user: u.id, p_code: code, p_formule: formule, p_duree: 'semaine' })
          : await db.rpc('abo_devis', { p_user: u.id, p_code: code, p_formule: formule });
        const d = data && data[0];
        return rep(d ? { ok: true, ouvert: true, formule: d.formule, montant: d.montant, boutiques: d.boutiques, duree: semaine ? 'semaine' : 'mois' } : { ok: true, ouvert: false });
      }
      const { data, error } = semaine
        ? await db.rpc('abo_ouvrir_duree', { p_user: u.id, p_code: code, p_formule: formule, p_duree: 'semaine' })
        : await db.rpc('abo_ouvrir', { p_user: u.id, p_code: code, p_formule: formule });
      if (error) throw new Error(error.message);
      const p = data && data[0];
      if (!p || !p.id) return rep({ ok: false, erreur: (p && p.motif) || 'refuse' });
      if (p.lien) return rep({ ok: true, id: p.id, montant: p.montant, lien: p.lien });
      const o: any = await ouvrirPaiement(jeton(), { id: p.id, montant: p.montant,
        retour: 'https://myboutiq.online/index.html?paiement=' + p.id, avis: URL_SUPA + '/functions/v1/payer?avis=1' });
      if (o.erreur) {
        await db.from('abo_paiements').update({ statut: 'echec' }).eq('id', p.id);
        return rep({ ok: false, erreur: o.erreur });
      }
      const { error: e2 } = await db.from('abo_paiements').update({ ref_op: o.ref, lien: o.lien }).eq('id', p.id);
      // Sans la référence gardée, un paiement serait introuvable : pas de lien.
      if (e2) throw new Error(e2.message);
      return rep({ ok: true, id: p.id, montant: p.montant, lien: o.lien });
    }
    return rep({ erreur: 'action-inconnue' }, 400);
  } catch (e) {
    console.error('payer', String((e as Error)?.message || e).slice(0, 200));
    return rep({ erreur: 'serveur' }, 500);
  }
});
