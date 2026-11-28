// t369 — AU KILO, AU LITRE : PAR SAC OU EN DÉTAIL (24.52).
// Le patron, le 28/11/2026, sa capture : « Ajouter au stock », Riz (kg),
// « Quantité reçue (kg) » et les puces 5 · 10 · 25 · 50 kg — « moi je veux
// ajouter par gros par exemple ou en détail ». La question « Tu l'as acheté
// comment ? » était coupée pour tout ce qui se mesure.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, stock } from './caisse.mjs';
const { t, fin } = compteur('t369');
const { s, port } = await serveur();
const b = await chromium.launch();
const db = nouvelleBoutique(); db.cfg.facon = 'detail';
db.articles.push({ id: 60, nm: 'Riz', e: '', cat: 'Alimentation', px: 800, pa: 440, stk0: 3.75, al: 0, vd: 0, um: 'kg' });
db.articles.push({ id: 61, nm: 'Huile de palme', e: '', cat: 'Alimentation', px: 1300, pa: 1000, stk0: 4, al: 0, vd: 0, um: 'L' });
db.articles.push({ id: 62, nm: 'Arachide', e: '', cat: 'Alimentation', px: 900, pa: 600, stk0: 2, al: 0, vd: 0, um: 'kg' });
const { p, errs } = await ouvrirCaisse(b, port, db, { tactile: true });
await p.setViewportSize({ width: 360, height: 760 });
const ouvrir = id => p.evaluate(id => { document.querySelectorAll('.ov').forEach(x => x.classList.remove('show')); ouvrirStk(DB.articles.find(a => a.id === id)); }, id).then(() => p.waitForTimeout(400));
const etat = () => p.evaluate(() => { const z = document.getElementById('stk-comment');
  return { vu: !!z && z.style.display !== 'none' && !!z.innerHTML, t: (z.querySelector('.stc-t') || {}).textContent || '', b: [...z.querySelectorAll('.stc-b')].map(x => x.textContent.trim()),
    lbl: document.getElementById('lbl-qte-recu').textContent, puces: [...document.querySelectorAll('#stk-shcts .shct')].map(x => x.textContent.trim()),
    modes: [...document.querySelectorAll('#stk-qmode-row .abtn')].filter(x => getComputedStyle(document.getElementById('stk-qmode-row')).display !== 'none').map(x => x.textContent.trim()) }; });

// ── 1. Le riz au kilo, sac inconnu : la question vient d'abord ──
await ouvrir(60);
let e = await etat();
t(e.vu && /acheté comment/.test(e.t), `riz au kilo, sac inconnu : « ${e.t} » (avant : seulement 5 · 10 · 25 · 50 kg)`);
t(e.b[0] === 'Par sac' && e.b.includes('Par carton') && e.b.includes('Par seau') && e.b.includes('Au kilo') && !e.b.includes('À la pièce'), `les mots du kilo : ${e.b.join(' · ')}`);
await p.evaluate(() => stcChoisir('sac')); await p.waitForTimeout(150);
const q = await p.evaluate(() => ({ t: document.getElementById('stc-n').textContent }));
t(/Combien de kg dans 1 sac/.test(q.t) && /50 kg/.test(q.t) && /25 kg/.test(q.t), `« ${q.t.slice(0, 60)}… » avec les tailles en kg`);
await p.evaluate(() => stcPoser(50)); await p.waitForTimeout(300);
const a = await p.evaluate(() => { const a = DB.articles.find(x => x.id === 60); return { umSac: a.umSac, umCont: a.umCont, lbl: document.getElementById('lbl-qte-recu').textContent, mode: _stkPaMode, pa: document.getElementById('inp-spa').value }; });
t(a.umSac === 50 && a.umCont === 'sac' && /Combien de sacs/.test(a.lbl), `retenu : 1 sac = 50 kg ; la question devient « ${a.lbl} »`);
t(a.mode === 'c' && a.pa === '22000', `il paie au sac : pré-rempli ${a.pa} F (440 × 50)`);
// 2 sacs à 21 000 le sac.
const s0 = await stock(p, 60);
await p.fill('#inp-scont', '2'); await p.locator('#inp-scont').dispatchEvent('input');
await p.fill('#inp-spa', '21000'); await p.locator('#inp-spa').dispatchEvent('input');
await p.locator('#btn-save-stk').tap(); await p.waitForTimeout(500);
const r1 = await p.evaluate(() => DB.articles.find(x => x.id === 60).pa);
t(Math.abs((await stock(p, 60)) - (s0 + 100)) < 1e-9, `2 sacs reçus : le stock passe de ${s0} à ${await stock(p, 60)} kg`);
t(r1 === 420, `le prix d'achat devient 420 F le kg (21 000 ÷ 50) — ${r1}`);

// ── 2. Il revient : « Par sac » ou « En kg », au choix ──
await ouvrir(60);
e = await etat();
t(!e.vu && /Combien de sacs/.test(e.lbl) && e.modes.join('|') === 'Par sac|En kg', `la fois suivante, plus de question : « ${e.lbl} », et le choix ${e.modes.join(' / ')}`);
await p.evaluate(() => stkQMode('u')); await p.waitForTimeout(100);
e = await etat();
t(/Quantité reçue \(kg\)/.test(e.lbl) && e.puces.some(x => /1 sac = 50 kg/.test(x)), `« En kg » : le détail se tape en kilos, les puces disent « ${e.puces[0]} »`);
const s1 = await stock(p, 60);
await p.fill('#inp-sqte', '12.5'); await p.locator('#inp-sqte').dispatchEvent('input');
await p.evaluate(() => stkPaMode('u')); await p.fill('#inp-spa', '440'); await p.locator('#inp-spa').dispatchEvent('input');
await p.locator('#btn-save-stk').tap(); await p.waitForTimeout(500);
t(Math.abs((await stock(p, 60)) - (s1 + 12.5)) < 1e-9, `en détail : 12,5 kg reçus (${s1} → ${await stock(p, 60)} kg)`);

// ── 3. L'huile au litre : par bidon ──
await ouvrir(61);
e = await etat();
t(e.vu && e.b[0] === 'Par bidon' && e.b.includes('Au litre') && !e.b.includes('Par sac'), `huile au litre : ${e.b.join(' · ')}`);
await p.evaluate(() => stcChoisir('bidon')); await p.waitForTimeout(150);
t(await p.evaluate(() => /Combien de L dans 1 bidon/.test(document.getElementById('stc-n').textContent) && /20 L/.test(document.getElementById('stc-n').textContent)), '« Combien de L dans 1 bidon ? » avec 5 · 10 · 20 · 25 L');

// ── 4. « Au kilo » : il achète en vrac, la question ne revient plus ──
await ouvrir(62);
await p.evaluate(() => stcPiece()); await p.waitForTimeout(200);
e = await etat();
t(!e.vu && e.puces.join('|') === '5 kg|10 kg|25 kg|50 kg', `« Au kilo » : les puces en kilos (${e.puces.join(' · ')})`);
await ouvrir(62);
e = await etat();
t(!e.vu && /Quantité reçue \(kg\)/.test(e.lbl), 'la question ne revient pas : il a dit qu\'il achète au kilo');

// ── 5. La feuille tient dans un écran de 360 × 760 avec la question ──
await p.evaluate(() => { const a = DB.articles.find(x => x.id === 61); delete a.umSac; delete a.umCont; delete a.achatPiece; });
await ouvrir(61);
const tient = await p.evaluate(() => { const z = document.getElementById('stk-comment').getBoundingClientRect(), bt = document.getElementById('btn-save-stk').getBoundingClientRect(); return z.bottom <= bt.top + 2 && z.top > 0; });
t(tient, 'la question et le bouton tiennent ensemble à l\'écran (360 × 760)');
t(!errs.length, `aucune erreur JavaScript (${errs.slice(0, 2).join(' / ')})`);
await b.close(); s.close();
fin();
