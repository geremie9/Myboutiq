// t456 — 25.28 : LA PRISE EN MAIN D'UN NOUVEL UTILISATEUR.
// Bilan du 27/12/2026 (la boutique d'exemple, testée comme un nouveau
// venu) : vendre est facile, mais il ne trouve pas tout et ne comprend pas
// tout. Le patron : « faire les 5 corrections », « et publie ».
//  1. « Aide » ouvre l'aide : le WhatsApp du support, le guide pas à pas.
//  2. Orange, MTN et Crédit en grosses tuiles (t245) ; Dettes vide dit
//     comment naît une dette.
//  3. Après l'exemple, « Ouvrir ma caisse » mène droit à la création.
//  4. Réglages : l'aide en tête, la vitrine et le relevé à part, les photos
//     sur une seule ligne, la facture et la langue sorties du mode expert.
//  5. Des mots simples : « Fermer ma journée », « Prix protégés »,
//     « Taper un montant ».
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t456');
const { s, port } = await serveur();
const B = `http://127.0.0.1:${port}`;
const b = await chromium.launch();
const vu = (p, sel) => p.evaluate(sel => { const e = document.querySelector(sel); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0; }, sel);

// ── 1, 2, 4, 5 dans une vraie boutique ──────────────────────────────────
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique(), { tactile: true });
  await p.setViewportSize({ width: 360, height: 740 }); await p.waitForTimeout(500);
  // 1) Aide
  await p.locator('#btn-aide').tap(); await p.waitForTimeout(500);
  const a = await p.evaluate(() => ({ ouvert: document.getElementById('ov-asst').classList.contains('show'), wa: document.getElementById('asst-wa').textContent,
    taches: document.querySelectorAll('#asst-grille .asst-t').length, mode: _asstMode }));
  t(a.ouvert && /WhatsApp/.test(a.wa) && a.taches >= 3 && !a.mode, `« Aide » ouvre l'aide : « ${a.wa.trim().slice(0, 40)}… » et ${a.taches} tâches pas à pas, sans rien allumer`);
  const ouvre = await p.evaluate(() => { let u = ''; const w = window.open; window.open = x => { u = x; return null; }; document.getElementById('asst-wa').click(); window.open = w; return { u, ferme: !document.getElementById('ov-asst').classList.contains('show') }; });
  t(/^https:\/\/wa\.me\/237689335389\?text=/.test(ouvre.u) && ouvre.ferme, 'le WhatsApp du support s\'ouvre, la feuille se ferme');
  // 2) Dettes vide
  const dettes = await p.evaluate(() => { DB.clients = []; renderClients(); return document.getElementById('s-clients').textContent; });
  t(/vends, puis touche « Crédit »/.test(dettes), 'Dettes vide : « Pour noter une dette : vends, puis touche « Crédit » »');
  // 5) Les mots
  const mots = await p.evaluate(() => { majBoutonVerrou(); return { verrou: document.querySelector('#btn-verrou .hl').textContent, clot: document.querySelector('#btn-clot .hl').textContent, libre: document.querySelector('#btn-libre span').textContent }; });
  t(mots.verrou === 'Prix protégés' && mots.clot === 'Fermer ma journée' && mots.libre === 'Taper un montant', `des mots simples : « ${mots.verrou} », « ${mots.clot} », « ${mots.libre} »`);
  t(await p.evaluate(() => { const e = document.getElementById('btn-exp-stk'); return e.tagName === 'BUTTON' && !e.classList.contains('bpay') && e.previousElementSibling && e.previousElementSibling.id === 'stk-lst'; }),
    '« Exporter le stock (Excel) » est une petite ligne sous la liste, plus le gros bouton vert');
  // 4) Réglages
  await p.evaluate(() => goSt()); await p.waitForTimeout(400);
  const r = await p.evaluate(() => { document.querySelectorAll('.set-tab')[0].click(); const pane = document.querySelector('.set-pane.on');
    const vus = [...pane.querySelectorAll('.stit2')].filter(x => x.offsetParent).map(x => (x.querySelector('.stitl') || x).textContent.trim());
    const sections = [...pane.querySelectorAll('.stsc')].filter(x => x.offsetParent).map(x => (x.querySelector('.sttit') || {}).textContent || '');
    return { vus, sections, tva: document.getElementById('tog-tva').className }; });
  t(r.sections[0] === '🙋 Aide' && r.vus.slice(0, 3).join('|') === 'Montre-moi comment faire|Écrire à MyBoutiQ sur WhatsApp|Questions et réponses', `l'aide en tête des Réglages : ${r.vus.slice(0, 3).join(' · ')}`);
  t(/prêteur/.test(r.sections[1] || '') && r.vus.includes('Ma vitrine en ligne') && r.vus.includes('Relevé pour un prêteur'), `la vitrine et le relevé ont leur place (« ${r.sections[1]} »)`);
  t(r.vus.includes('Langue & Pays'), 'Langue & Pays se voit sans « Afficher tous les réglages »');
  const ventes = await p.evaluate(() => { document.querySelectorAll('.set-tab')[3].click(); return [...document.querySelector('.set-pane.on').querySelectorAll('.stit2')].filter(x => x.offsetParent).map(x => (x.querySelector('.stitl') || x).textContent.trim()); });
  t(['Logo du reçu', 'N° d\'identifiant boutique', 'Je facture la TVA', 'Format du reçu', 'Imprimante thermique'].every(x => ventes.includes(x)), 'la facture se règle sans mode expert : logo, identifiant, TVA, format, imprimante');
  t(/\btog\b/.test(r.tva) && /\b(on|off)\b/.test(r.tva), `l'interrupteur de la TVA a sa forme (« ${r.tva} »)`);
  const art = await p.evaluate(() => { document.querySelectorAll('.set-tab')[2].click(); return [...document.querySelector('.set-pane.on').querySelectorAll('.stit2')].filter(x => x.offsetParent).map(x => (x.querySelector('.stitl') || x).textContent.trim()); });
  t(art.includes('Mes prix et mes quantités') && !art.includes('Tout configurer') && !art.includes('Modifier les prix') && !art.includes('Entrée de stock'), `une ligne pour les prix et les quantités (Articles : ${art.join(' · ')})`);
  t(art.filter(x => /^Photo/.test(x)).length === 1 && !art.includes('Photographier mes articles'), 'une seule ligne de photos');
  await p.evaluate(() => ouvrirChoixPhotos()); await p.waitForTimeout(300);
  t(await vu(p, '#chph-moi') && await vu(p, '#chph-cat'), 'elle demande : « Je les prends moi-même » ou « Poser celles du catalogue »');
  t(errs.length === 0, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

// ── 3) « Ouvrir ma caisse » après la boutique d'exemple ──────────────────
async function page() {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 140)));
  await p.route('**', r => r.request().url().includes('127.0.0.1') ? r.continue() : r.abort());
  return { ctx, p, errs };
}
const ecran = p => p.evaluate(() => ({ e: (document.querySelector('.scr.on') || {}).id || '', ob: (document.querySelector('.ob-step.on') || {}).id || '', demo: (() => { try { return estDemo(); } catch (e) { return null; } })(),
  bandeau: (document.getElementById('bandeau-demo') || {}).style ? document.getElementById('bandeau-demo').style.display : '', v6: localStorage.getItem('myboutiq_v6') }));
{
  const { ctx, p, errs } = await page();
  await p.goto(B + '/index.html?entrer=demo'); await p.waitForTimeout(2600);
  t((await ecran(p)).demo === true, 'la boutique d\'exemple s\'ouvre');
  await p.goto(B + '/index.html?entrer=nouveau'); await p.waitForTimeout(2600);
  const e = await ecran(p);
  t(e.e !== 's-login' && e.e !== 's-caisse' && e.ob === 'obs5' && !e.demo && e.bandeau !== 'flex', `après l'exemple, « Ouvrir ma caisse » ouvre la création (« ${e.e} › ${e.ob} »), plus « Se connecter » ni le bandeau EXEMPLE`);
  t(!e.v6 || !/"demo":true/.test(e.v6), 'l\'exemple est oublié du téléphone (il était faux)');
  t(errs.length === 0, 'aucune erreur JS (exemple → création)' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}
{
  const { ctx, p, errs } = await page();
  await p.goto(B + '/index.html?entrer=demo'); await p.waitForTimeout(2600);
  t(await p.evaluate(() => document.getElementById('bandeau-demo-q').textContent) === 'Créer ma boutique', 'dans l\'exemple, le bandeau dit « Créer ma boutique »');
  let dialogue = false; p.on('dialog', d => { dialogue = true; d.dismiss(); });
  await p.evaluate(() => document.getElementById('bandeau-demo-q').click()); await p.waitForTimeout(3400);
  const e = await ecran(p);
  t(!dialogue && e.ob === 'obs5' && !e.demo, `« Créer ma boutique » : droit à la création, sans question (« ${e.e} › ${e.ob} »)`);
  t(errs.length === 0, 'aucune erreur JS (bandeau)' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}
// Une vraie boutique derrière l'exemple : elle garde sa porte.
{
  const { ctx, p } = await page();
  await p.goto(B + '/politique-confidentialite.html');
  await p.evaluate(() => { localStorage.setItem('myboutiq_v6', JSON.stringify({ cfg: { nom: 'Exemple', code: '0000000000', demo: true, lang: 'fr' }, articles: [], ventes: [], clients: [] }));
    localStorage.setItem('myboutiq_v6_avant_demo', JSON.stringify({ cfg: { nom: 'Chez Awa', code: 'AWAA0001', lang: 'fr' }, articles: [], ventes: [], clients: [] })); });
  await p.goto(B + '/index.html?entrer=nouveau'); await p.waitForTimeout(2600);
  const e = await ecran(p);
  t(e.ob !== 'obs5' && !!(await p.evaluate(() => localStorage.getItem('myboutiq_v6_avant_demo'))), `avec une vraie boutique mise de côté, rien n'est effacé et on ne l'envoie pas créer une autre boutique (${e.e})`);
  await ctx.close();
}

await b.close(); s.close();
fin();
