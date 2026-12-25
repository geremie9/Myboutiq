// t455 — PAYER SON ABONNEMENT PAR ORANGE MONEY OU MTN (25.27, CamerPay, en essai).
// Le patron, 25/12 : « Essayons CamerPay ». Deux moitiés : la vraie fonction
// serveur contre un faux CamerPay (payer/scenario.mjs), puis l'écran.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { chromium, serveur, compteur, RACINE, ICI } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t455');
{
  const D = path.join(RACINE, 'supabase/functions/payer'), F = fs.mkdtempSync(path.join(os.tmpdir(), 'myboutiq-payer-'));
  fs.copyFileSync(path.join(D, 'camerpay.js'), path.join(F, 'camerpay.js'));
  for (const f of ['faux-supa.mjs', 'scenario.mjs']) fs.copyFileSync(path.join(ICI, 'payer', f), path.join(F, f));
  const src = fs.readFileSync(path.join(D, 'index.ts'), 'utf8'), imp = "from 'jsr:@supabase/supabase-js@2'";
  t(src.includes(imp), 'import supabase-js trouvé');
  fs.writeFileSync(path.join(F, 'index.ts'), src.replace(imp, "from './faux-supa.mjs'"));
  const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', 'scenario.mjs'], { encoding: 'utf8', cwd: F });
  process.stdout.write(r.stdout || ''); fs.rmSync(F, { recursive: true, force: true });
  t(r.status === 0, 'la fonction serveur : tout passe ' + (r.stderr || '').slice(0, 300));
}
// Les dates et les prix sont écrits à deux endroits : ils doivent rester les mêmes.
const sql = fs.readFileSync(path.join(RACINE, 'base-de-donnees/2026-12-25-paiement-abonnement.sql'), 'utf8');
const { s, port } = await serveur(); const b = await chromium.launch();
const { p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique());
const K = await p.evaluate(() => ({ av: ABO_FONDATEURS_AVANT, ju: ABO_FONDATEURS_JUSQU, pay: ABO_PAYANT_DES, es: ABO_ESSAI_JOURS, F: FORMULES }));
t(sql.includes(`<= date '${K.av}'`) && sql.includes(`then date '${K.ju}'`) && sql.includes(`date '${K.pay}'`) && sql.includes(`::date + ${K.es})`), `le serveur et l'app ont les mêmes dates (${K.av}, ${K.pay}, ${K.ju})`);
t(sql.includes(`'fondateur', ${K.F.fondateur.mois},`) && sql.includes(`'pro', ${K.F.pro.mois},`) && sql.includes(`${K.F.grossiste.mois} + greatest(n - ${K.F.grossiste.boutiques}, 0) * ${K.F.grossiste.parBoutique}`), 'et les mêmes prix');

const ID = '11111111-2222-4333-8444-555555555555';
await p.evaluate(() => { window.__app = []; window.__rep = {}; _payPause = 20; window._allerPayer = l => { window.__parti = l; };
  supa = { functions: { invoke: async (n, x) => { window.__app.push([n, x.body]); const r = window.__rep[x.body.action]; return { data: typeof r === 'function' ? r(x.body) : r, error: r ? null : { message: 'x' } }; } } }; });
const ecran = () => p.evaluate(() => document.getElementById('abo-corps').innerText.replace(/\s+/g, ' '));
await p.evaluate(() => payerAbonnement('pro')); await p.waitForTimeout(80);
t(/Demander le numéro/.test(await ecran()), 'serveur muet : l\'écran WhatsApp reste');
await p.evaluate(() => { __rep.offre = { ok: true, ouvert: false }; payerAbonnement('pro'); }); await p.waitForTimeout(80);
t(/Demander le numéro/.test(await ecran()), 'fermé à ce compte : l\'écran WhatsApp reste');
await p.evaluate(() => { __rep.offre = { ok: true, ouvert: true, formule: 'fondateur', montant: 2000, boutiques: 1 }; payerAbonnement('pro'); }); await p.waitForTimeout(80);
let e = await ecran();
t(/Fondateur/.test(e) && /2 000 FCFA/.test(e) && /Payer par Orange Money ou MTN/.test(e) && !/numéro/.test(e), `ouvert : « ${e.slice(0, 90)} »`);
await p.evaluate(async () => { __rep.ouvrir = { ok: true, id: 'x', lien: 'https://camerpay.biz.evil.com/' }; await payerIci('pro'); });
t(!await p.evaluate(() => window.__parti) && /Rien n’a été débité/.test(await p.evaluate(() => __toasts.at(-1))), 'un lien qui ne mène pas chez CamerPay ne s\'ouvre pas');
await p.evaluate(async ID => { __rep.ouvrir = { ok: true, id: ID, lien: 'https://camerpay.biz/pay/abc' }; __app.length = 0; const b = document.getElementById('abo-payer-ici'); b.click(); b.click(); await new Promise(r => setTimeout(r, 80)); }, ID);
const o = await p.evaluate(() => ({ l: window.__parti, n: __app.length, f: __app[0][1].formule, g: JSON.parse(localStorage.getItem('myboutiq_paiement')).id }));
t(o.l === 'https://camerpay.biz/pay/abc' && o.n === 1 && o.f === 'fondateur' && o.g === ID, 'le vrai bouton, touché deux fois : un seul paiement, la bonne formule, gardé sur le téléphone');

await p.evaluate(async () => { __rep.etat = { statut: 'attente' }; __app.length = 0; _paiementRevenu(); await new Promise(r => setTimeout(r, 60)); });
t(await p.evaluate(() => !document.getElementById('abo-payer-ici').disabled && __app.length === 1 && __app[0][1].action === 'etat'), 'il revient par la flèche : le bouton remarche, et on regarde si c\'est payé');
const porte = await p.evaluate(async ID => { closeSheet('ov-abo'); localStorage.removeItem('myboutiq_paiement'); goScreen('s-login'); __app.length = 0; __rep.etat = { statut: 'paye', formule: 'essai', montant: 500, sable: true }; _suivreUneFoisEntre(ID, true, 0); await new Promise(r => setTimeout(r, 200));
  const avant = [__app.length, document.getElementById('ov-abo').classList.contains('show')]; goScreen('s-caisse'); await new Promise(r => setTimeout(r, 1700)); localStorage.setItem('myboutiq_paiement', JSON.stringify({ id: ID, t: Date.now() })); return { avant, qui: __app.map(x => x[0] + ':' + JSON.stringify(x[1]).slice(0, 60)), apres: [__app.filter(x => x[0] === 'payer').length, document.getElementById('ov-abo').classList.contains('show')] }; }, ID);
t(porte.avant[0] === 0 && !porte.avant[1] && porte.apres[0] === 1 && porte.apres[1], 'devant la porte (PIN) : on attend ; une fois entré, il voit sa réponse ' + JSON.stringify(porte));

// Le retour
const retour = (rep, insiste = true) => p.evaluate(async ([rep, i, ID]) => { let n = 0; __rep.etat = () => rep[Math.min(n++, rep.length - 1)]; closeSheet('ov-abo'); await suivrePaiement(ID, i); return { k: (document.getElementById('abo-retour') || { dataset: {} }).dataset.k, n, vu: document.getElementById('ov-abo').classList.contains('show'), g: localStorage.getItem('myboutiq_paiement') }; }, [rep, insiste, ID]);
let q = await retour([{ statut: 'attente' }]);
t(q.k === 'tard' && q.n === 12 && q.g && /ne paie pas une deuxième fois/.test(await ecran()), 'pas de réponse : « ne paie pas une deuxième fois », et on redemandera');
q = await retour([{ statut: 'echec' }]); t(q.k === 'echec' && /caisse continue/.test(await ecran()), 'refusé : il le sait, la caisse continue');
q = await retour([{ statut: 'attente' }], false); t(!q.vu, 'à l\'ouverture suivante, toujours rien : on ne le dérange pas');
q = await retour([{ statut: 'paye', formule: 'pro', montant: 3000, sable: true }]); t(/SIMULÉ/.test(await ecran()), 'paiement simulé : l\'écran le dit');
q = await retour([{ statut: 'attente' }, { statut: 'paye', formule: 'fondateur', montant: 2000, jusqu: '2027-06-30', sable: false }]);
e = await ecran(); t(q.k === 'paye' && !q.g && /C’est payé.*2 000 FCFA.*Fondateur jusqu’au 30 juin 2027/.test(e), `payé : « ${e.slice(0, 80)} »`);
const v = await p.evaluate(async ID => { role = 'vendeur'; localStorage.setItem('myboutiq_paiement', JSON.stringify({ id: ID, t: Date.now() })); __app.length = 0; _retourPaiement(); await new Promise(r => setTimeout(r, 60)); role = 'patron'; localStorage.removeItem('myboutiq_paiement'); return __app.length; }, ID);
t(v === 0, 'le téléphone d\'un vendeur ne demande rien');
await p.evaluate(() => { document.getElementById('ov-abonnes').classList.add('show'); payerEssai(); });
t(/500 FCFA/.test(await ecran()) && !await p.evaluate(() => document.getElementById('ov-abonnes').classList.contains('show')), 'l\'exploitant a son paiement d\'essai de 500 F');
t(errs.length === 0, `aucune erreur JS ${errs.slice(0, 2).join(' | ')}`);
await b.close(); s.close(); fin();
