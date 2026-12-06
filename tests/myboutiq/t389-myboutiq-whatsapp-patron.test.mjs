// t389 — MYBOUTIQ SUR WHATSAPP, CÔTÉ PATRON (24.86).
// Le patron, 04/12/2026 : « étant commerçant, est-ce possible que je parle à
// MyBoutiQ dans mon WhatsApp à travers l'agent ? » — « go pour tout ».
// La règle : le chiffre de WhatsApp est CELUI DE L'APP. Le serveur ne
// recalcule rien, il lit DB.resume fait par l'app (_resumeDuJour). Ce banc
// encaisse pour de vrai (espèces, Orange, crédit avec avance, une vente du
// vendeur, une dépense du tiroir), puis compare le résumé aux fonctions de
// la clôture et de Rapports, et fait répondre l'assistant (supabase/
// functions/agent/patron.js) sur CE DB, avec un faux Claude.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre } from './caisse.mjs';
import { fauxClaude, texte, outil, reponse, resultats } from './agent/faux-claude.mjs';
import { estPatron, fraicheur, executerPatron, repondrePatron, OUTILS_PATRON } from '../../supabase/functions/agent/patron.js';
const { t, fin } = compteur('t389');
const J = (x) => JSON.stringify(x);
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();
d.clients.push({ id: 2, nm: 'Bertin', tel: '699222222', credit: 0, points: 0, hist: [] });
const { p, errs } = await ouvrirCaisse(b, port, d);

await vendre(p, { lignes: [[2, 2]], mode: 'especes' });                 // 1 200 espèces
await vendre(p, { lignes: [[5, 1]], mode: 'orange' });                  // 3 200 Orange
await vendre(p, { lignes: [[4, 2]], mode: 'credit', client: 1, avance: 1000 });   // 2 600, 1 000 d'avance
// Une vente du vendeur Ibrahim, par le vrai encaissement (le rôle est posé dans la page, comme une connexion vendeur).
await p.evaluate(() => { role = 'vendeur'; nomVendeur = 'Ibrahim'; });
await vendre(p, { lignes: [[3, 1]], mode: 'especes' });                 // 650 espèces
await p.evaluate(() => { role = 'patron'; nomVendeur = ''; });
// Une dépense payée avec l'argent du tiroir, par le vrai formulaire.
await p.evaluate(() => { document.getElementById('dep-nm').value = 'Transport'; document.getElementById('dep-amt').value = '500'; saveDep(); });

// ⚠️ 07/12/2026 — test instable (1 fois sur 4) depuis la 24.95 : la vente
// part d'abord, la copie complète du téléphone (persistDB) suit un peu
// après. On attend que la copie gardée soit celle de la mémoire, au lieu de
// comparer au milieu.
await p.waitForFunction(() => { try { const x = JSON.parse(localStorage.getItem('myboutiq_v6')).resume; return !!x && !!DB.resume && x.ts === DB.resume.ts; } catch (e) { return false; } }, null, { timeout: 5000 }).catch(() => {});
const app = await p.evaluate(() => ({ resume: DB.resume, caisse: caisseAttendue(), nb: getTodaySales().length,
  total: getTodaySales().reduce((s, v) => s + v.total, 0), modes: paiementBreakdown(getTodaySales()), dep: totalDepJour(),
  stocke: JSON.parse(localStorage.getItem('myboutiq_v6')).resume, db: JSON.parse(JSON.stringify(DB)) }));
const r = app.resume;
t(r && r.v === 1 && r.ventes.n === 4 && app.nb === 4, 'le résumé du jour existe et compte les 4 ventes (' + (r && r.ventes.n) + ')');
t(r.ventes.total === app.total && r.ventes.total === 1200 + 3200 + 2600 + 650, 'total du résumé = total des ventes de l\'app : ' + r.ventes.total);
t(r.caisse === app.caisse, '⚠️ espèces du tiroir = caisseAttendue() de la clôture, au franc : ' + r.caisse + ' / ' + app.caisse);
t(r.caisse === 1200 + 1000 + 650 - 500, 'et ce chiffre est juste : 1 200 + 1 000 d\'avance + 650 − 500 de dépense = 2 350');
t(r.modes.orange === app.modes.orange && r.modes.credit === app.modes.credit && r.modes.especes === app.modes.especes && r.depenses === app.dep && r.depenses === 500,
  'moyens de paiement et dépenses = paiementBreakdown / totalDepJour de Rapports');
t(J(r.vendeurs.map(v => [v.nm, v.n, v.total])) === J([['Patron', 3, 7000], ['Ibrahim', 1, 650]]), 'ventes par vendeur : ' + J(r.vendeurs));
t(r.dettes.total === 1600 && r.dettes.top[0].nm === 'Awa', 'dettes : Awa doit 1 600 (2 600 − 1 000 d\'avance)');
t(J(app.stocke) === J(r), 'le résumé est enregistré dans le téléphone (il partira avec la synchro)');

// ── L'assistant du patron, sur CE DB ──
const db = app.db, maint = r.ts + 60000;
t(estPatron(db, '+237 677 000 000') && !estPatron(db, '699222222') && !estPatron(db, ''), 'seul le numéro du patron (cfg.tel) est reconnu');
// 06/12/2026 : + hier/7 jours, meilleures ventes, stock d'un article, rappel de dette (t424).
t(J(OUTILS_PATRON.map(o => o.name).slice(0, 5)) === '["ventes_du_jour","caisse_du_jour","ventes_par_vendeur","stock_bas","dettes"]' && OUTILS_PATRON.every(o => o.strict)
  && !OUTILS_PATRON.some(o => /enregistr|ajout|modifi|supprim/i.test(o.name)),
  'étape 1 : des outils en lecture seule, stricts (' + OUTILS_PATRON.length + ')');
const ex = (n, e) => executerPatron(n, e || {}, { db, maintenant: maint });
const v1 = ex('ventes_du_jour').contenu, c1 = ex('caisse_du_jour').contenu;
t(v1.total === '7 650 FCFA' && v1.ventes === 4 && v1.orange_money === '3 200 FCFA' && v1.depenses === '500 FCFA' && /Chiffres de \d\d:\d\d/.test(v1.quand), 'ventes_du_jour : les chiffres de l\'app, avec leur heure : ' + J(v1));
t(c1.especes_dans_le_tiroir === '2 350 FCFA', 'caisse_du_jour : 2 350 F, comme la clôture');
t(v1.myvendeur_7_jours === undefined, 'sans commande WhatsApp : pas de ligne MyVendeur (rien à vanter)');
const dbMv = { ...db, resume: { ...db.resume, myvendeur: { n: 3, total: 87000 } } };
const vMv = executerPatron('ventes_du_jour', {}, { db: dbMv, maintenant: maint }).contenu;
t(vMv.myvendeur_7_jours && vMv.myvendeur_7_jours.total === '87 000 FCFA' && vMv.myvendeur_7_jours.commandes === 3, 'avec des commandes WhatsApp : « MyVendeur t\'a fait vendre 87 000 F en 7 jours » ' + J(vMv.myvendeur_7_jours));
const dA = ex('dettes', { nom: 'awa' }).contenu, dT = ex('dettes', { nom: null }).contenu;
t(dA[0].doit === '1 600 FCFA' && dT.total === '1 600 FCFA' && dT.clients === 1, 'dettes : Awa 1 600 F ; total 1 600 F');
t(ex('ventes_par_vendeur').contenu.vendeurs[1].nom === 'Ibrahim', 'ventes_par_vendeur : Ibrahim y est');
// Des chiffres d'hier : il le dit au lieu de les faire passer pour ceux du jour.
const hier = ex('ventes_du_jour', {}); const vieux = executerPatron('ventes_du_jour', {}, { db, maintenant: r.ts + 2 * 86400000 });
t(typeof vieux.contenu === 'string' && /datent du/.test(vieux.contenu) && typeof hier.contenu === 'object', 'chiffres trop vieux : « les derniers chiffres reçus datent du … », jamais présentés comme ceux d\'aujourd\'hui');
t(fraicheur(null).ok === false, 'aucun résumé : il demande d\'ouvrir l\'app une fois avec internet');

// La boucle, avec un faux Claude.
const fc = fauxClaude((c, i) => i === 0 ? reponse([outil('caisse_du_jour', {})]) : reponse([texte('Tu dois avoir 2 350 F dans le tiroir.')]));
const rp = await repondrePatron({ client: fc, db, conv: {}, tel: '677000000', texte: 'combien dans la caisse ?', maintenant: maint });
t(rp.texte.includes('2 350') && JSON.parse(resultats(fc.appels[1].corps)[0].content).especes_dans_le_tiroir === '2 350 FCFA' && fc.appels[0].corps.model === 'claude-haiku-5-5',
  'le patron demande la caisse sur WhatsApp : 2 350 F (Haiku, l\'outil a lu le résumé)');
const fx = fauxClaude(() => reponse([texte('ne doit pas parler')]));
const ri = await repondrePatron({ client: fx, db, conv: {}, tel: '699222222', texte: 'combien dans la caisse ?', maintenant: maint });
t(ri.arret === 'inconnu' && fx.appels.length === 0 && !/2 350/.test(ri.texte), '⚠️ un autre numéro (Bertin) : refusé, aucun appel au modèle, aucun chiffre');
// La démo ne fabrique pas de résumé (elle ne se synchronise jamais).
const demo = await p.evaluate(() => { const r0 = DB.resume; DB.cfg.demo = true; delete DB.resume; persistDB(false); const ok = !DB.resume; delete DB.cfg.demo; return ok; });
t(demo, 'la boutique de démo ne fabrique pas de résumé');
t(!errs.length, 'aucune erreur dans la page' + (errs.length ? ' : ' + errs[0] : ''));
await b.close(); s.close();
fin();
