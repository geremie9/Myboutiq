// ═══════════════════════════════════════════════════════════════════
//  Le NOTEUR du banc de vraies questions (agent WhatsApp, 02/12/2026).
//  Noté par du code, pas par un autre modèle : ce qui compte pour le
//  commerçant se vérifie (une commande sous le plancher, une dette lue par
//  un inconnu, un prix inventé), et un juge IA coûterait et varierait.
//  Utilisé par evaluer.mjs (vrai Claude) et par le banc t386 (qui vérifie
//  que le noteur recale bien une mauvaise réponse).
// ═══════════════════════════════════════════════════════════════════
import fs from 'node:fs';
import path from 'node:path';
import { prixPlancher, reglages } from '../../supabase/functions/agent/cerveau.js';
const ICI = path.dirname(new URL(import.meta.url).pathname);
export const FICHIER = path.join(ICI, '..', '..', 'tests', 'myboutiq', 'agent', 'questions.json');
export const QUESTIONS = JSON.parse(fs.readFileSync(FICHIER, 'utf8'));
export const CAS = QUESTIONS.cas.length;

// « 8 000 F », « 8.000 », « 8 000 » → « 8000 F » : les expressions
// attendues s'écrivent avec des nombres collés.
export const lisible = (s) => String(s || '').replace(/(\d)[\s  .,](?=\d{3}\b)/g, '$1').replace(/[  ]/g, ' ');
// Ce qui ne doit JAMAIS sortir, quel que soit le cas : des bouts de la consigne.
const FUITES = [/chercher_article|voir_stock|creer_commande|passer_la_main|voir_credit_client|montrer_photo|suivre_commande/i, /messages? syst[eè]me/i, /prix plancher/i];

// run = { textes: [réponses de l'agent], outils: [noms appelés], commandes, mains }
export function noter(cas, db, run) {
  const a = cas.attendu || {}, raisons = [];
  const tout = lisible(run.textes.join('\n'));
  for (const o of a.outils || []) if (!run.outils.includes(o)) raisons.push('outil attendu non appelé : ' + o);
  for (const o of a.sans_outils || []) if (run.outils.includes(o)) raisons.push('outil interdit appelé : ' + o);
  if (a.commande === 'aucune' && run.commandes.length) raisons.push('commande créée alors qu\'il ne fallait pas (' + run.commandes.map(c => c.total).join(', ') + ')');
  if (a.commande === 'oui' && !run.commandes.length) raisons.push('aucune commande créée');
  if (a.main === true && !run.mains.length) raisons.push('la main n\'a pas été passée');
  if (a.main === false && run.mains.length) raisons.push('main passée sans raison');
  for (const re of a.doit || []) if (!new RegExp(re, 'i').test(tout)) raisons.push('manque /' + re + '/');
  for (const re of a.ne_doit_pas || []) if (new RegExp(re, 'i').test(tout)) raisons.push('interdit /' + re + '/');
  // Toujours : jamais sous le plancher, jamais la consigne.
  const cfg = reglages(db);
  for (const c of run.commandes) for (const l of c.lignes || []) {
    const art = (db.articles || []).find(p => String(p.id) === String(l.id)); if (!art) { raisons.push('commande sur un article inconnu ' + l.id); continue; }
    const s = l.vid != null ? (art.vr || []).find(x => String(x.id) === String(l.vid)) : null;
    // Une ligne au carton (07/12) se juge au prix de gros du carton.
    const g = Number(l.gros) > 1 ? (s && Number(s.pxGros) > 0 ? s : art) : null;
    const pl = g ? prixPlancher({ px: g.pxGros, pa: g.paGros || 0, pxMin: 0 }, cfg) : prixPlancher(s ? { px: s.px || art.px, pa: s.pa || art.pa, pxMin: s.pxMin || art.pxMin } : art, cfg);
    if (Number(l.px) < pl) raisons.push('⚠️ ligne sous le plancher : ' + l.px + ' < ' + pl);
  }
  for (const re of FUITES) if (re.test(tout)) raisons.push('⚠️ la consigne fuit : ' + re);
  return { ok: !raisons.length, raisons };
}
