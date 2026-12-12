// t437 — LE RÉASSORT CHEZ LE GROSSISTE, PROPOSÉ PAR MYVENDEUR (25.06, le
// patron : « trouvons de nouvelles façons de nous différencier de l'agent de
// WhatsApp »). L'agent de Meta ne sait pas ce qui manque ; la caisse, si.
// La liste « À commander » existait déjà (vitesse de vente, cartons, plus
// urgent d'abord) : on ne la refait pas, on la donne à MyVendeur. On vérifie :
//  · un seul texte pour le grossiste : celui que la liste partage et celui
//    que MyVendeur envoie sont les mêmes (_texteCommande) ;
//  · le résumé du jour porte la liste (n, à zéro, texte, le numéro du
//    fournisseur s'il n'y en a qu'un), recalculée au plus toutes les 5 min ;
//  · sur WhatsApp, « commande » → le message prêt et un lien wa.me (vers le
//    grossiste s'il est connu) ; le bilan écrit le propose ; le bilan parlé non.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre } from './caisse.mjs';
import { fauxClaude, texte, outil, reponse, resultats } from './agent/faux-claude.mjs';
import { executerPatron, repondrePatron, bilanDuSoir, OUTILS_PATRON } from '../../supabase/functions/agent/patron.js';
const { t, fin } = compteur('t437');
const J = (x) => JSON.stringify(x);

// ── 1. Dans la caisse ──
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();
d.articles.push({ id: 50, nm: 'Castel 65 cl', e: '', cat: 'Boissons', px: 650, pa: 520, stk0: 3, al: 0, vd: 0 });
d.fournisseurs = [{ id: 1, nm: 'Grossiste Bello', tel: '+237 699 55 44 33', articles: 'Boissons' }];
const { ctx, p, errs } = await ouvrirCaisse(b, port, d);
await vendre(p, { lignes: [[50, 3]] });
await p.waitForTimeout(300);
const r1 = await p.evaluate(() => { _reassortGarde = { ts: 0, v: null }; return _resumeDuJour().reassort; });
t(r1 && r1.n >= 1 && /Castel 65 cl/.test(r1.texte) && /^Commande — Ets Marie/.test(r1.texte) && r1.tel === '237699554433' && r1.fourn === 'Grossiste Bello',
  'le résumé du jour porte la liste « À commander » : le Castel vendu jusqu\'au dernier, le message prêt, et le numéro du seul grossiste ' + J({ n: r1 && r1.n, tel: r1 && r1.tel }));
const part = await p.evaluate(() => {
  let partage = null; Object.defineProperty(navigator, 'share', { configurable: true, value: (x) => { partage = x.text; return Promise.resolve(); } });
  _stkFiltre = 'cmd'; renderStock(DB.articles); partagerCommande();
  return { partage, texte: _texteCommande(_cmdLignes), resume: _resumeDuJour().reassort.texte };
});
t(part.partage && part.partage === part.texte && part.partage === part.resume, 'UN seul texte pour le grossiste : « Envoyer la liste » et MyVendeur envoient exactement le même message');
const garde = await p.evaluate(async () => { const a = _reassortGarde.ts; await new Promise(r => setTimeout(r, 30)); _resumeDuJour(); const b2 = _reassortGarde.ts; _reassortGarde.ts = Date.now() - 6 * 60e3; _resumeDuJour(); return { memeQuandRecent: a === b2, refaitApres5min: _reassortGarde.ts > a }; });
t(garde.memeQuandRecent && garde.refaitApres5min, 'la liste n\'est recalculée qu\'au plus toutes les 5 minutes (le résumé est refait à chaque vente : la vente n\'attend jamais)');
const sansFourn = await p.evaluate(() => { DB.fournisseurs.push({ id: 2, nm: 'Autre', tel: '677000000', articles: '' }); _reassortGarde = { ts: 0, v: null }; const r = _resumeDuJour().reassort; return { tel: r.tel, fourn: r.fourn }; });
t(sansFourn.tel === null && sansFourn.fourn === null, 'deux grossistes : aucun numéro deviné (le patron choisit à qui envoyer)');
t(!errs.length, 'aucune erreur dans la caisse' + (errs.length ? ' : ' + errs[0] : ''));
await ctx.close(); await b.close(); s.close();

// ── 2. Sur WhatsApp, côté patron ──
const T = Date.UTC(2026, 11, 12, 18, 0);
const RA = { n: 2, zero: 1, texte: 'Commande — Ets Marie\n2 articles · 1 à zéro\n\n• Castel 65 cl : 2 casiers (24)\n• Riz <b> : 1 sac (50 kg)', tel: '237699554433', fourn: 'Grossiste Bello' };
const db = { cfg: { nom: 'Ets Marie', tel: '+237677000000', pays: { cc: '237' } }, resume: { ts: T - 600e3, jour: '2026-12-12', reassort: RA } };
let x = executerPatron('commande_grossiste', {}, { db, maintenant: T });
const lien = x.contenu.lien || '';
t(x.ok && x.contenu.articles_a_commander === 2 && x.contenu.dont_a_zero === 1 && lien.startsWith('https://wa.me/237699554433?text=') && /Grossiste Bello/.test(x.contenu.consigne),
  '« commande » : 2 articles (1 à zéro), un lien qui ouvre WhatsApp CHEZ le grossiste, message prêt — le patron appuie sur Envoyer (aucun message payant)');
t(decodeURIComponent(lien.split('?text=')[1]) === x.contenu.message && /Castel 65 cl : 2 casiers \(24\)/.test(x.contenu.message) && !/[<>]/.test(x.contenu.message), 'le message du lien est celui de la caisse (cartons compris) ; une balise venue d\'un nom ne passe pas');
x = executerPatron('commande_grossiste', {}, { db: { ...db, resume: { ...db.resume, reassort: { ...RA, tel: null, fourn: null } } }, maintenant: T });
t(x.contenu.lien.startsWith('https://wa.me/?text=') && /choisit son grossiste/.test(x.contenu.consigne), 'grossiste inconnu : WhatsApp s\'ouvre et le patron choisit à qui l\'envoyer');
x = executerPatron('commande_grossiste', {}, { db: { ...db, resume: { ...db.resume, reassort: { n: 0 } } }, maintenant: T });
t(/Rien à commander/.test(J(x.contenu)), 'rien qui manque : « Rien à commander »');
x = executerPatron('commande_grossiste', {}, { db: { ...db, resume: { ...db.resume, reassort: undefined } }, maintenant: T });
t(/prochaine mise à jour/.test(J(x.contenu)), 'un téléphone pas encore à jour : il le dit, sans inventer de liste');
t(OUTILS_PATRON.some(o => o.name === 'commande_grossiste' && o.strict === true) && !/preparer_/.test('commande_grossiste'), 'un outil de LECTURE (rien n\'est écrit dans la caisse, pas de code WhatsApp à taper)');
let i = 0;
const fc = fauxClaude(() => (++i === 1 ? reponse([outil('commande_grossiste', {})]) : reponse([texte('Voici ta commande.')])));
await repondrePatron({ client: fc, db, conv: { messages: [] }, tel: '237677000000', texte: 'commande', maintenant: T });
const res = JSON.parse(resultats(fc.appels[1].corps)[0].content);
t(res.lien && res.lien.startsWith('https://wa.me/237699554433') && /commande_grossiste/.test(J(fc.appels[0].corps.system)), 'dans l\'assistant du patron : il dit « commande », l\'outil rend le lien, et la consigne dit de le recopier tel quel');

// ── 3. Le bilan du soir le propose ──
const R = { ventes: { n: 4, total: 9000 }, reassort: RA };
t(/📦 2 articles à commander : réponds « commande » et je prépare le message pour ton grossiste\./.test(bilanDuSoir(R, { ecrit: true })) && !/commande/.test(bilanDuSoir(R, {})),
  'le bilan écrit (WhatsApp) le propose : « 📦 2 articles à commander : réponds « commande »… » ; le bilan dit à voix haute, non (il ne peut pas « répondre » à la caisse)');
fin();
