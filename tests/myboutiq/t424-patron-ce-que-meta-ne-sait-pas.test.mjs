// t424 — CE QUE L'AGENT DE META NE SAIT PAS (06/12/2026).
// Le patron a interrogé l'agent de Meta (Meta One) : « quel article se vend
// le mieux cette semaine ? », « laquelle de mes boutiques a le mieux vendu
// hier ? », « combien de Castel il me reste ? », « relance un client qui me
// doit ». Ses réponses : « dites-moi vos ventes chaque soir », « je ne peux
// pas envoyer de message à votre client ». La caisse sait tout ça.
// Ce banc encaisse pour de vrai, compare le résumé (hier, 7 jours, meilleurs
// articles) aux fonctions de Rapports, puis fait répondre les outils patron.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre } from './caisse.mjs';
import { executerPatron, executerToutes, numeroWa, texteRappel, OUTILS_PATRON } from '../../supabase/functions/agent/patron.js';
const { t, fin } = compteur('t424');
const J = (x) => JSON.stringify(x);
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();
d.clients.push({ id: 2, nm: 'Bertin Kamga', tel: '6 99 22 22 22', credit: 0, points: 0, hist: [] });
d.clients.push({ id: 3, nm: 'Sans Numéro', tel: 'N/A', credit: 0, points: 0, hist: [] });
const { p, errs } = await ouvrirCaisse(b, port, d);

// Aujourd'hui : 3 bières + 1 carton de savon, et une vente à crédit pour Bertin.
await vendre(p, { lignes: [[1, 3]], mode: 'especes' });                       // 1 950
await vendre(p, { lots: [[6, 24]], mode: 'especes' });                        // 13 000 (le carton de 24)
await vendre(p, { lignes: [[4, 2]], mode: 'credit', client: 2, avance: 0 });  // 2 600 à crédit
// « Hier » : une vente encaissée pour de vrai, puis datée d'hier — SIMULATION
// d'une donnée de la veille (la caisse ne sait pas encaisser dans le passé).
await vendre(p, { lignes: [[2, 5]], mode: 'especes' });                       // 3 000
await p.evaluate(() => { const v = DB.ventes[DB.ventes.length - 1]; const h = new Date(); h.setDate(h.getDate() - 1); v.date = h.toLocaleDateString('fr-FR'); save(); });
await p.waitForFunction(() => DB.resume && DB.resume.hier && DB.resume.hier.n === 1, null, { timeout: 5000 }).catch(() => {});
const app = await p.evaluate(() => {
  _rptPer = 'semaine'; const semaine = _rptVentes();
  return { r: DB.resume, semV: semaine.reduce((a, v) => a + Number(v.total || 0), 0), semN: semaine.filter(v => !_horsVente(v)).length,
    q7: qteVendueParArticle(7), db: JSON.parse(JSON.stringify(DB)) };
});
const r = app.r;
t(r.hier && r.hier.n === 1 && r.hier.total === 3000, 'le résumé connaît HIER : 1 vente, 3 000 F (' + J(r.hier) + ')');
t(r.sem && r.sem.total === app.semV && r.sem.n === app.semN && r.sem.total === 1950 + 13000 + 2600 + 3000, '⚠️ les 7 jours = Rapports « Semaine », au franc : ' + r.sem.total + ' / ' + app.semV);
t(r.top7[0].nm === 'Savon Mont Claire' && r.top7[0].q === 24 && r.top7[0].q === app.q7[6], 'meilleur article des 7 jours : le carton compte 24 pièces, comme Rapports (' + J(r.top7[0]) + ')');
t(J(r.top7.map(x => x.nm)) === J(['Savon Mont Claire', 'Riz', 'Bière 65 cl', 'Huile']), 'le classement complet : ' + J(r.top7.map(x => x.nm + ' ' + x.q)));

// ── Les outils, sur CE DB ──
const db = app.db, maint = r.ts + 60000;
const ex = (n, e) => executerPatron(n, e || {}, { db, maintenant: maint });
t(OUTILS_PATRON.some(o => o.name === 'ventes_periode') && OUTILS_PATRON.some(o => o.name === 'rappel_dette') && OUTILS_PATRON.every(o => o.strict), 'les nouveaux outils existent, stricts');
let x = ex('ventes_periode', { periode: 'hier' }).contenu;
t(x.total === '3 000 FCFA' && x.ventes === 1 && /hier/.test(x.periode) && /Chiffres de/.test(x.quand), '« combien hier ? » → 3 000 F, avec l\'heure des chiffres : ' + J(x));
x = ex('ventes_periode', { periode: '7_jours' }).contenu;
t(x.total === '20 550 FCFA' && x.ventes === 4, '« et cette semaine ? » → 20 550 F');
x = ex('meilleures_ventes').contenu;
t(x.sept_derniers_jours[0].nom === 'Savon Mont Claire' && x.sept_derniers_jours[0].vendus === 24, '« quel article se vend le mieux ? » → Savon Mont Claire, 24');
x = ex('stock_article', { nom: 'biere' }).contenu;
t(Array.isArray(x) && x[0].article === 'Bière 65 cl' && x[0].reste === 45, '« combien de bières il me reste ? » → 45 (48 − 3 vendues), lu sans accent : ' + J(x));
x = ex('stock_article', { nom: 'champagne' }).contenu;
t(typeof x === 'string' && /Aucun article/.test(x), 'un article qui n\'existe pas : dit, jamais inventé');

// ── Le rappel de dette ──
x = ex('rappel_dette', { nom: 'bertin' }).contenu;
const c = x.clients[0];
t(c.doit === '2 600 FCFA' && /2 600 FCFA/.test(c.message) && /Ets Marie/.test(c.message), 'le rappel porte le montant EXACT de la caisse et le nom de la boutique : ' + c.message);
t(c.lien && c.lien.startsWith('https://wa.me/237699222222?text=') && decodeURIComponent(c.lien.split('text=')[1]) === c.message, 'le lien ouvre WhatsApp vers SON numéro (indicatif du pays ajouté), message prêt');
t(/TEL QUEL/.test(x.consigne), 'le modèle a la consigne de recopier le lien sans le toucher');
x = ex('rappel_dette', { nom: 'awa' }).contenu;
t(x.clients[0].note === 'Ne doit rien.' && !x.clients[0].lien, 'un client qui ne doit rien : pas de rappel');
const db2 = JSON.parse(JSON.stringify(db)); db2.clients.find(k => k.id === 3).credit = 500;
x = executerPatron('rappel_dette', { nom: 'sans' }, { db: db2, maintenant: maint }).contenu;
t(!x.clients[0].lien && /Pas de numéro/.test(x.clients[0].note) && x.clients[0].message, 'sans numéro dans la fiche : le message, à envoyer soi-même');
t(typeof ex('rappel_dette', { nom: 'personne' }).contenu === 'string', 'un nom inconnu : dit');
t(numeroWa('677 11 22 33', '237') === '237677112233' && numeroWa('+237 677112233', '237') === '237677112233' && numeroWa('00237677112233', '237') === '237677112233'
  && numeroWa('08031234567', '234') === '2348031234567' && numeroWa('N/A', '237') === '' && numeroWa('123', '237') === '', 'numéros : indicatif ajouté, 00 et + compris, numéro du Nigeria avec son 0, « N/A » refusé');
t(/^Hello Ada/.test(texteRappel('Ada', '₦ 5,000', 'Ada Fabrics', true)), 'boutique en anglais : rappel en anglais');
const db3 = JSON.parse(JSON.stringify(db)); db3.clients.find(k => k.id === 2).nm = 'Bertin <b>"x"</b>';
x = executerPatron('rappel_dette', { nom: 'bertin' }, { db: db3, maintenant: maint }).contenu;
t(!/[<>"]/.test(x.clients[0].message), 'un nom de client avec des balises : nettoyé dans le message');

// ── Trois boutiques : « laquelle a le mieux vendu hier ? » ──
const autre = JSON.parse(JSON.stringify(db)); autre.cfg.nom = 'Ets Marie Bonabéri'; autre.resume = { ...autre.resume, hier: { du: r.hier.du, n: 3, total: 9000 } };
x = executerToutes('ventes_periode', { periode: 'hier' }, { boutiques: [{ nom: 'Akwa', db }, { nom: 'Bonabéri', db: autre }], maintenant: maint }).contenu;
t(x.total === '12 000 FCFA' && x.par_boutique[1].total === '9 000 FCFA' && x.par_boutique[0].total === '3 000 FCFA', 'deux boutiques : le total d\'hier et le chiffre de chacune (' + x.total + ')');

// ── Un téléphone pas encore à jour (résumé sans « hier ») : il le dit ──
const vieux = JSON.parse(JSON.stringify(db)); delete vieux.resume.hier; delete vieux.resume.top7;
t(/prochaine mise à jour/.test(executerPatron('ventes_periode', { periode: 'hier' }, { db: vieux, maintenant: maint }).contenu)
  && /prochaine mise à jour/.test(executerPatron('meilleures_ventes', {}, { db: vieux, maintenant: maint }).contenu), 'téléphone pas encore mis à jour : il le dit, n\'invente rien');
t(errs.length === 0, 'aucune erreur dans la page' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await b.close(); s.close();
fin();
