// t381 — CHAQUE SORTE DE PAIN SE CHARGE, AU DÉTAIL (24.72).
// Le patron, le 30/11/2026 : « je mets mes [pains] en gros surtout et/ou en
// détail, je peux charger chaque type de pain que je vends ».
// Avant : seul un article « Pain… » seul se chargeait. Une famille « Pain »
// (Baguette · De mie · Petit pain) ne demandait jamais rien, le pain de mie
// était écarté exprès, et une « Baguette » seule n'était pas un pain.
// On touche la vraie sorte (son vrai gestionnaire), les vrais boutons de la
// fenêtre, et on encaisse par la vraie caisse.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, stock } from './caisse.mjs';
const { t, fin } = compteur('t381');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();
d.articles.push({ id: 60, nm: 'Pain', e: '🥖', cat: 'Alimentation', px: 0, pa: 0, stk0: 0, al: 0, vd: 0, vr: [
  { id: 1, nm: 'Baguette', px: 150, pa: 120, stk: 0, stk0: 30, qBase: 1 },
  { id: 2, nm: 'De mie', px: 700, pa: 550, stk: 0, stk0: 10, qBase: 1 },
  { id: 3, nm: 'Petit pain', px: 50, pa: 35, stk: 0, stk0: 40, qBase: 1 },
  { id: 4, nm: 'Pain au chocolat', px: 200, pa: 150, stk: 0, stk0: 10, qBase: 1 }] });
d.articles.push({ id: 52, nm: 'Œuf', e: '🥚', cat: 'Alimentation', px: 100, pa: 80, stk0: 30, al: 0, vd: 0 });
// Une baguette achetée au sac de 30, vendue surtout à la pièce.
d.articles.push({ id: 70, nm: 'Baguette', e: '🥖', cat: 'Alimentation', px: 150, pa: 110, stk0: 60, al: 0, vd: 0, umSac: 30, umCont: 'sac', pxGros: 4000, paGros: 3300 });
const { ctx, p, errs } = await ouvrirCaisse(b, port, d);
const garn = () => p.evaluate(() => ({
  vu: document.getElementById('ov-garn').classList.contains('show'),
  tit: (document.getElementById('gn-tit') || {}).textContent || '',
  q: (document.querySelector('#gn-corps .gn-q') || {}).textContent || '',
  ok: (document.querySelector('#gn-corps .gn-ok') || {}).textContent || '',
  nat: (document.querySelector('#gn-corps .gn-nat') || {}).textContent || '',
}));
const toucher = (sel, txt) => p.evaluate(([sel, txt]) => {
  const el = [...document.querySelectorAll(sel)].find(x => !txt || new RegExp(txt, 'i').test(x.textContent));
  if (!el) return false; el.click(); return true;
}, [sel, txt]);
const fermer = () => p.evaluate(() => { try { fermerVarInline(); } catch (e) {} document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); window.__toasts = []; });
// La sorte touchée, par le gestionnaire que la caisse pose sur chaque sorte.
const sorte = (vid) => p.evaluate((vid) => {
  const f = DB.articles.find(a => a.id === 60), v = f.vr.find(x => x.id === vid);
  const el = document.createElement('div'); document.body.appendChild(el);
  _brancherVar(el, f, v); el.click(); el.remove();
}, vid);

// ── 1. Qui est un pain ──
const qui = await p.evaluate(() => {
  const f = DB.articles.find(a => a.id === 60), V = id => f.vr.find(x => x.id === id);
  return { bag: _estPain(f, V(1)), mie: _estPain(f, V(2)), petit: _estPain(f, V(3)), choco: _estPain(f, V(4)), fam: _famillePain(f),
    seule: _estPain(DB.articles.find(a => a.id === 70)), oeuf: _estPain(DB.articles.find(a => a.id === 52)) };
});
t(qui.bag && qui.mie && qui.petit, 'dans la famille « Pain » : baguette, pain de mie, petit pain se chargent');
t(!qui.choco, 'pas le pain au chocolat : une viennoiserie ne se charge pas');
t(qui.seule && !qui.oeuf, 'une « Baguette » seule est un pain (avant : non) ; l\'œuf, non');

// ── 2. La baguette de la famille : « Tu le vends chargé ? » ──
await p.evaluate(() => viderPanier()); await fermer();
await sorte(1);
let g = await garn();
t(g.vu && /chargé \?/i.test(g.q) && /baguette/i.test(g.tit) && /150/.test(g.tit), `toucher la baguette de la famille demande : « ${g.q} » (${g.tit.replace(/\s/g, ' ')})`);
await toucher('#gn-corps .gn-ok', 'Oui');
await toucher('#gn-corps .gn-t', 'Chocolat');
await toucher('#gn-corps .gn-mt', '^\\D*100');
g = await garn();
t(/Ajouter/.test(g.ok) && /250/.test(g.ok.replace(/\s/g, '')), `chocolat 100 F sur la baguette : « ${g.ok.trim()} »`);
await toucher('#gn-corps .gn-ok', 'Ajouter');
let r = await p.evaluate(() => ({ k: panier['60-1'], vq: varQtys[1], libre: panierLibre.map(x => x.nm + '=' + x.px), total: calcTotal(), toast: (window.__toasts || []).join(' / ') }));
t(r.k === 1 && r.vq === 1 && r.libre.length === 1 && /Chocolat.*=100/.test(r.libre[0]) && r.total === 250, `au panier : 1 baguette + ${r.libre[0]} = ${r.total} F, le compteur de la famille suit (${r.vq})`);
t(/baguette/i.test(r.toast) && /Chocolat/.test(r.toast), `il voit : « ${r.toast} »`);

// ── 3. Le pain de mie : les garnitures de la famille, sans redemander ──
await fermer(); await sorte(2);
g = await garn();
t(g.vu && /Chargé avec/i.test(g.q) && /mie/i.test(g.tit) && /700/.test(g.nat.replace(/\s/g, '')), `le pain de mie demande directement « ${g.q} », nature à 700 F`);
await toucher('#gn-corps .gn-t', 'Œufs');
await toucher('#gn-corps .gn-mt', '150');
await toucher('#gn-corps .gn-ok', 'Ajouter');
r = await p.evaluate(() => ({ k: panier['60-2'], libre: JSON.parse(JSON.stringify(panierLibre)), total: calcTotal() }));
const oeufs = r.libre.find(x => /Œufs/.test(x.nm));
t(r.k === 1 && oeufs && oeufs.px === 150 && oeufs.ing && oeufs.ing[0].pid === 52 && oeufs.ing[0].q === 1.5 && r.total === 250 + 850, `pain de mie + 150 F d'œufs (1,5 œuf du stock) : total ${r.total} F`);

// ── 4. Le pain au chocolat se vend comme avant ──
await fermer(); await sorte(4);
g = await garn();
r = await p.evaluate(() => varQtys[4] || 0);
t(!g.vu && r === 1, 'le pain au chocolat ne demande rien : il part tout de suite');

// ── 5. L'encaissement : recette, stock de chaque sorte, bénéfice ──
await p.evaluate(() => { varQtys[4] = 0; delete panier['60-4']; });
const v = await p.evaluate(async () => {
  procederPmt(); selPmntVente('especes');
  document.getElementById('calc-recu').value = 2000; calcMonnaie(true);
  const n = DB.ventes.length; await encaisser();
  document.querySelectorAll('.ov').forEach(x => x.classList.remove('show'));
  return DB.ventes.length > n ? JSON.parse(JSON.stringify(DB.ventes[DB.ventes.length - 1])) : null;
});
const st = await p.evaluate(() => { recomputeStock(); const f = DB.articles.find(a => a.id === 60); return { bag: f.vr[0].stk, mie: f.vr[1].stk, oeuf: DB.articles.find(a => a.id === 52).stk }; });
const ben = await p.evaluate(v => getSaleBenef(DB.ventes.find(x => x.id === v.id)), v);
t(v && v.total === 1100, `la vente : ${v && v.total} F (baguette 150 + chocolat 100 + pain de mie 700 + œufs 150)`);
t(st.bag === 29 && st.mie === 9 && st.oeuf === 28.5, `stock : baguettes 30 → ${st.bag}, pains de mie 10 → ${st.mie}, œufs 30 → ${st.oeuf}`);
t(ben === 30 + 150 + (150 - 1.5 * 80), `bénéfice : baguette 30 + pain de mie 150 + œufs 30 = ${ben} F (le chocolat, sans article, n'en invente pas)`);

// ── 6. En gros ou au détail : la pièce se charge, le sac non ──
await fermer(); await p.evaluate(() => viderPanier());
await p.click('#pc-70'); await p.waitForTimeout(150);
g = await garn();
t(g.vu && /chargé \?/i.test(g.q), `la baguette achetée au sac : toucher la pièce demande « ${g.q} »`);
await toucher('#gn-corps .gn-nat', 'Non');
r = await p.evaluate(() => ({ k: panier['70-0'] || 0, non: DB.articles.find(a => a.id === 70).garnNon }));
t(r.k === 1 && r.non === 1, '« Non, toujours nature » : la pièce part, et la question ne revient plus');
await fermer();
await p.evaluate(() => { vendreGros(null, 70); });
g = await garn();
r = await p.evaluate(() => ({ k: panier['70-0'] || 0, libre: panierLibre.length }));
t(!g.vu && r.k === 31 && r.libre === 0, `vendre le sac de 30 ne demande jamais de garniture (${r.k} baguettes au panier)`);

// ── 7. Le réglage se trouve aussi sur la famille, et pas pour le vendeur ──
const menu = await p.evaluate(() => {
  const f = DB.articles.find(a => a.id === 60);
  try { showCtx({ clientX: 100, clientY: 200 }, f); } catch (e) { return 'err ' + e.message; }
  const vu = document.getElementById('ctxi-garn').style.display !== 'none';
  document.getElementById('ctxm').classList.remove('show');
  return vu;
});
t(menu === true, 'appui long sur la famille « Pain » : « Chargé avec… » est dans le menu');
const vend = await p.evaluate(() => { const f = DB.articles.find(a => a.id === 60); const g0 = f.garn; delete f.garn; role = 'vendeur'; const r = _garnAQuestion(f, f.vr[2]); role = 'patron'; f.garn = g0; return r; });
t(vend === false, 'un vendeur n\'a jamais la question « Tu le vends chargé ? » (c\'est au patron de décider)');

t(!errs.length, `aucune erreur JavaScript (${errs.slice(0, 2).join(' / ')})`);
await ctx.close(); await b.close(); s.close();
fin();
