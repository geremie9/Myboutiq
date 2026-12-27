// t458 — 25.30 : LA BARRE DU BAS SE PRÉSENTE ET SE LIT.
// Le regard du 27/12 sur la 25.29, puis le patron : « Faire ces corrections ».
//   1. après la première vente, une bulle par onglet (Stock, Ma journée,
//      Dettes), une seule fois, jamais chez celui qui vendait déjà ;
//   2. des pastilles lisibles : « 3 à racheter », « 25 300 F » ;
//   3. Dettes a un carnet pour dessin, plus deux personnes ;
//   4. « Aide » allumée reste lisible (plus de jaune sur jaune).
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre } from './caisse.mjs';
const { t, fin } = compteur('t458');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();
d.articles.find(a => a.id === 3).stk0 = 1; d.articles.find(a => a.id === 3).al = 5;
const { ctx, p, errs } = await ouvrirCaisse(b, port, d, { tactile: true });
await p.setViewportSize({ width: 360, height: 640 });
await p.evaluate(() => { localStorage.removeItem('mb_onglets_vus'); });

// 2. Les pastilles
await vendre(p, { lignes: [[1, 2]] }); await p.evaluate(() => fermerSucces());
await p.waitForTimeout(1600);
const past = await p.evaluate(() => { const o = {}; document.querySelectorAll('#s-caisse .bnav .ni').forEach(b => { const m = (b.getAttribute('onclick') || '').match(/navTo\('(\w+)'/); const x = b.querySelector('.nnum'); if (m && x) { const r = x.getBoundingClientRect(), n = b.getBoundingClientRect(); o[m[1]] = { t: x.textContent, dedans: r.left >= n.left - 6 && r.right <= n.right + 6 }; } }); return o; });
t(past.stock && /^\d+ à racheter$/.test(past.stock.t), `Stock dit « ${past.stock && past.stock.t} »`);
t(past.rapports && /\d\sF$/.test(past.rapports.t), `Ma journée dit « ${past.rapports && past.rapports.t} », avec sa monnaie`);
t(past.stock && past.stock.dedans && past.rapports.dedans, 'les pastilles tiennent au-dessus de leur onglet à 360 px');

// 1. La bulle des onglets, après la première vente (une fois « Annuler la vente » parti)
await p.waitForFunction(() => !document.querySelector('#annul-chip.show'), null, { timeout: 25000 }).catch(() => {});
await p.waitForTimeout(1200);
const b1 = await p.evaluate(() => { const b = document.getElementById('onglet-bulle'); return { vis: getComputedStyle(b).display !== 'none', t: b.textContent, cible: (document.querySelector('#s-caisse .ob-cible') || {}).getAttribute ? document.querySelector('#s-caisse .ob-cible').getAttribute('onclick') : '' }; });
t(b1.vis && /Stock/.test(b1.t) && /stock/.test(b1.cible), `première bulle sur Stock : « ${b1.t.slice(0, 70)} »`);
await p.evaluate(() => _ongletsSuivant());
const bA = await p.evaluate(() => [document.getElementById('onglet-bulle-t').textContent, !!document.querySelector('#s-caisse .nadd.ob-cible')]);
t(/Ajouter/.test(bA[0]) && /dépense/.test(bA[0]) && bA[1], `puis « + Ajouter », qui dit où noter une dépense : « ${bA[0]} »`);
await p.evaluate(() => _ongletsSuivant());
const b2 = await p.evaluate(() => document.getElementById('onglet-bulle-t').textContent);
t(/Ma journée/.test(b2), `puis Ma journée : « ${b2.slice(0, 60)} »`);
await p.evaluate(() => _ongletsSuivant());
const b3 = await p.evaluate(() => [document.getElementById('onglet-bulle-t').textContent, document.getElementById('onglet-bulle-s').textContent]);
t(/Dettes/.test(b3[0]) && /te doit/.test(b3[0]) && b3[1] === 'Compris', `puis Dettes, et « Compris » : « ${b3[0]} »`);
await p.evaluate(() => _ongletsSuivant());
t(await p.evaluate(() => getComputedStyle(document.getElementById('onglet-bulle')).display === 'none' && !document.querySelector('.ob-cible')), 'Compris : la bulle s\'en va');
await vendre(p, { lignes: [[2, 1]] }); await p.evaluate(() => fermerSucces()); await p.waitForTimeout(2600);
t(await p.evaluate(() => getComputedStyle(document.getElementById('onglet-bulle')).display === 'none'), 'une seule fois : la vente suivante ne la remontre pas');
// Celui qui vendait déjà : jamais.
await p.evaluate(() => { localStorage.removeItem('mb_onglets_vus'); for (let i = 0; i < 4; i++) DB.ventes.push(Object.assign({}, DB.ventes[0], { id: 'x' + i })); _ongletsTourPeutEtre(); });
await p.waitForTimeout(900);
t(await p.evaluate(() => getComputedStyle(document.getElementById('onglet-bulle')).display === 'none' && localStorage.getItem('mb_onglets_vus') === '1'), 'déjà plus de 3 ventes : pas de bulle');

// 3. Le carnet
t(await p.evaluate(() => [...document.querySelectorAll('.bnav .ni-cli svg')].every(s => s.querySelector('rect') && !s.querySelector('circle'))), 'Dettes : un carnet sur les quatre barres');

// 5. Dépenses : visible sur Ma journée, et « Montre-moi » montre « + Ajouter »
await p.evaluate(() => navTo('rapports', null)); await p.waitForTimeout(300);
t(await p.evaluate(() => { const b = document.getElementById('btn-dep-jour'); const r = b.getBoundingClientRect(); return r.height > 40 && /dépense/.test(b.textContent); }), 'Ma journée : « Noter une dépense » visible en haut');
await p.evaluate(() => navTo('caisse', null)); await p.waitForTimeout(300);
const dep = await p.evaluate(() => { demarrerAssistant('depense'); return new Promise(r => setTimeout(() => { const t = document.getElementById('asst-bulle-t').textContent, b = document.getElementById('asst-bulle').getBoundingClientRect(), nav = _obBarre().getBoundingClientRect(); arreterAssistant(); r({ t, bas: b.bottom <= nav.top + 2 && b.top > innerHeight * 0.5 }); }, 600)); });
t(/Ajouter/.test(dep.t) && !/ce bouton en haut/.test(dep.t), `« Noter une dépense » dit : « ${dep.t} »`);
t(dep.bas, 'sa bulle se pose juste au-dessus de la barre du bas, pas sur les prix');

// 4. « Aide » allumée
const aide = await p.evaluate(() => { const b = document.querySelector('#s-caisse .hbtn-aide'); b.classList.add('on'); const c = getComputedStyle(b.querySelector('.hl')).color, f = getComputedStyle(b).backgroundColor; b.classList.remove('on'); return { c, f }; });
t(aide.c !== aide.f && /46, 16, 101/.test(aide.c), `« Aide » allumée : mot ${aide.c} sur ${aide.f}`);
t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
