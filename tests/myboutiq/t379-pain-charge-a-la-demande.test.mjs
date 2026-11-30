// t379 — LE PAIN CHARGÉ À LA DEMANDE (24.66).
// Le patron, le 30/11/2026 : « quand je touche pain, ça me demande s'il est
// chargé avec tel ingrédient ou tel, pour 50 souvent, ou 100 francs, ou
// 150… je peux paramétrer mes 50, 100 et 150, automatique, que ce soit le
// lait, le chocolat, les œufs ».
// On touche la VRAIE tuile du pain, on touche les VRAIS boutons de la fenêtre,
// on encaisse par la vraie caisse.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, stock, vendre } from './caisse.mjs';
const { t, fin } = compteur('t379');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();
d.articles.push({ id: 50, nm: 'Pain', e: '🥖', cat: 'Alimentation', px: 150, pa: 120, stk0: 30, al: 0, vd: 0 });
d.articles.push({ id: 52, nm: 'Œuf', e: '🥚', cat: 'Alimentation', px: 100, pa: 80, stk0: 30, al: 0, vd: 0 });
d.articles.push({ id: 51, nm: 'Pain chargé', e: '🥪', cat: 'Alimentation', px: 300, pa: 0, stk0: 0, al: 0, vd: 0, rt: 1 });
const { ctx, p, errs } = await ouvrirCaisse(b, port, d);
const garn = () => p.evaluate(() => ({
  vu: document.getElementById('ov-garn').classList.contains('show'),
  q: (document.querySelector('#gn-corps .gn-q') || {}).textContent || '',
  tuiles: [...document.querySelectorAll('#gn-corps .gn-t')].map(x => x.textContent),
  ok: (document.querySelector('#gn-corps .gn-ok') || {}).textContent || '',
}));
const toucher = (sel, txt) => p.evaluate(([sel, txt]) => {
  const el = [...document.querySelectorAll(sel)].find(x => !txt || new RegExp(txt, 'i').test(x.textContent));
  if (!el) return false; el.click(); return true;
}, [sel, txt]);
const tuilePain = async (id = 50) => { await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); window.__toasts = []; }); await p.click('#pc-' + id); await p.waitForTimeout(150); };
const encaisserPanier = () => p.evaluate(async () => {
  procederPmt(); selPmntVente('especes');
  document.getElementById('calc-recu').value = Math.ceil(calcAPayer() / 1000) * 1000; calcMonnaie(true);
  const n = DB.ventes.length; await encaisser();
  document.querySelectorAll('.ov').forEach(x => x.classList.remove('show'));
  return DB.ventes.length > n ? JSON.parse(JSON.stringify(DB.ventes[DB.ventes.length - 1])) : null;
});

// ── 1. La première fois : « Tu le vends chargé ? » ──
await p.evaluate(() => viderPanier());
await tuilePain();
let g = await garn();
t(g.vu && /chargé \?/i.test(g.q) && /Lait/.test(g.tuiles.join()) && /Chocolat/.test(g.tuiles.join()), `toucher le pain demande : « ${g.q} » (lait, chocolat, œufs en images)`);
let panier0 = await p.evaluate(() => Object.keys(panier).length);
t(panier0 === 0, 'rien n\'est encore dans le panier : il répond d\'abord');
await toucher('#gn-corps .gn-ok', 'Oui');
g = await garn();
t(/Chargé avec/i.test(g.q) && g.tuiles.length === 3, `« Oui » : « ${g.q} » — ${g.tuiles.join(' · ')}`);

// ── 2. Chocolat pour 100 F ──
await toucher('#gn-corps .gn-t', 'Chocolat');
let mts = await p.evaluate(() => [...document.querySelectorAll('#gn-corps .gn-mt')].map(x => x.textContent.replace(/\s/g, ' ')));
t(mts.length === 4 && /50/.test(mts[0]) && /100/.test(mts[1]) && /150/.test(mts[2]) && /Autre/.test(mts[3]), `le chocolat touché, ses montants : ${mts.join(' · ')}`);
await toucher('#gn-corps .gn-mt', '^\\D*100');
g = await garn();
t(/Ajouter/.test(g.ok) && /250/.test(g.ok.replace(/\s/g, '')), `100 F de chocolat : « ${g.ok.trim()} » (150 + 100)`);
await toucher('#gn-corps .gn-ok', 'Ajouter');
let r = await p.evaluate(() => ({ panier: JSON.parse(JSON.stringify(panier)), libre: JSON.parse(JSON.stringify(panierLibre)), total: calcTotal(), vu: document.getElementById('ov-garn').classList.contains('show'), toast: (window.__toasts || []).join(' / ') }));
t(r.panier['50-0'] === 1 && r.libre.length === 1 && /Chocolat/.test(r.libre[0].nm) && r.libre[0].px === 100 && r.total === 250 && !r.vu, `dans le panier : 1 pain + « ${r.libre[0] && r.libre[0].nm} » 100 F = ${r.total} F, la fenêtre se ferme`);
t(/Pain \+ Chocolat/.test(r.toast), `il voit ce qui est parti : « ${r.toast} »`);

// ── 3. Deux garnitures, l'une à 50 (le montant le plus courant, posé d'office) ──
await tuilePain();
await toucher('#gn-corps .gn-t', 'Lait');
await toucher('#gn-corps .gn-t', 'Œufs');
await toucher('#gn-corps .gn-mt', '150');
await toucher('#gn-corps .gn-ok', 'Ajouter');
r = await p.evaluate(() => ({ panier: JSON.parse(JSON.stringify(panier)), libre: panierLibre.map(x => x.nm + '=' + x.px), total: calcTotal() }));
t(r.panier['50-0'] === 2 && r.libre.some(x => /Lait.*=50$/.test(x)) && r.libre.some(x => /Œufs.*=150$/.test(x)) && r.total === 250 + 150 + 50 + 150, `lait (50 d'office) + œufs à 150 : ${r.libre.join(', ')} — total ${r.total} F`);

// ── 4. Nature : une tape de plus, le pain seul ──
await tuilePain();
await toucher('#gn-corps .gn-nat', 'Nature');
r = await p.evaluate(() => ({ n: panier['50-0'], libre: panierLibre.length }));
t(r.n === 3 && r.libre === 3, `« Nature » : le pain seul (3 pains, toujours 3 garnitures)`);

// ── 5. L'encaissement : la recette compte tout, le bénéfice seulement le pain, le stock seulement le pain ──
const stkAvant = await stock(p, 50);
const v = await encaisserPanier();
const ben = await p.evaluate(v => getSaleBenef(DB.ventes.find(x => x.id === v.id)), v);
t(v && v.total === 3 * 150 + 100 + 50 + 150, `la vente encaissée : ${v && v.total} F (3 pains + 300 F de garnitures)`);
t(ben === 3 * (150 - 120) + (150 - 1.5 * 80), `bénéfice : le pain (90 F) + les œufs (150 F − 1,5 œuf à 80 F = 30 F) = ${ben} F ; le chocolat, sans article, n'en invente pas`);
t((await stock(p, 50)) === stkAvant - 3, `le stock du pain baisse de 3`);
// ── 5 bis. 24.67 — « Ajout des œufs » : les œufs sortent du stock d'« Œuf » ──
t((await stock(p, 52)) === 30 - 1.5, `150 F d'œufs à 100 F l'œuf : 1,5 œuf sort du stock (${await stock(p, 52)} sur 30)`);
t((await stock(p, 5)) === 12, 'le lait n\'est pas lié tout seul à la boîte de Nido à 3 200 F : son stock ne bouge pas');
const annul = await p.evaluate(v => { const x = DB.ventes.find(y => y.id === v.id); x.annulee = true; DB = recomputeStock(DB); const s1 = getStk(DB.articles.find(a => a.id === 52)); x.annulee = false; DB = recomputeStock(DB); return s1; }, v);
t(annul === 30, 'la vente annulée rend les œufs (simulé : annulee posé sur la vente)');

// ── 6. Ses montants à lui : 25 · 75 · 125, et du piment ──
await tuilePain();
await toucher('#gn-corps .gn-reg', 'Régler');
await p.evaluate(() => { document.getElementById('gn-m0').value = '25'; document.getElementById('gn-m1').value = '75'; document.getElementById('gn-m2').value = '125'; });
await toucher('#gn-corps .gn-t', 'Sardine');
await p.evaluate(() => { document.getElementById('gn-nv').value = 'piment <b>fort</b>'; });
await toucher('#gn-corps .gn-mt', '＋');
const mtGardes = await p.evaluate(() => document.getElementById('gn-m1').value);
t(mtGardes === '75', 'ajouter une garniture n\'efface pas les montants qu\'il vient d\'écrire');
// N'importe quel article de la boutique : le Nido, cherché et choisi, à 50 F la cuillère
await p.evaluate(() => { const e = document.getElementById('gn-ch'); e.value = 'nido'; garnChercher(); });
await toucher('#gn-res .gn-t', 'Nido');
const lien = await p.evaluate(() => { const k = _gn.edit.findIndex(g => /Nido/.test(g.nm)); const e = document.getElementById('gn-u' + k); if (e) e.value = '50'; return { k, champ: !!e }; });
t(lien.k >= 0 && lien.champ, 'un article cherché (« nido ») s\'ajoute, avec « 1 = … F » pour dire ce qu\'il vaut dans le pain');
await toucher('#gn-corps .gn-ok', 'Enregistrer');
const cfg = await p.evaluate(() => JSON.parse(JSON.stringify(DB.articles.find(x => x.id === 50).garn)));
t(JSON.stringify(cfg.mt) === '[25,75,125]', `ses montants sont gardés : ${cfg.mt.join(' · ')}`);
const nido = cfg.l.find(x => /Nido/.test(x.nm)), oeuf = cfg.l.find(x => x.nm === 'Œufs');
t(nido && nido.pid === 5 && nido.u === 50 && oeuf && oeuf.pid === 52, `liens gardés : Œufs → Œuf, ${nido && nido.nm} → article 5 à ${nido && nido.u} F la part`);
// « 1 Lait Nido = 50 F » : ce que vaut UNE pièce de l'article dans le pain (réglé exprès très bas pour
// voir le calcul) : 75 F de Nido = 75 ÷ 50 = 1,5 pièce sortie du stock, au prix d'achat de 2 800 F.
await p.evaluate(() => { viderPanier(); _gn = { pid: 50, sel: {}, der: null, mode: 'vente' }; const k = DB.articles.find(x => x.id === 50).garn.l.findIndex(g => /Nido/.test(g.nm)); _gn.sel[k] = 75; garnAjouter(false); });
const lg = await p.evaluate(() => JSON.parse(JSON.stringify(panierLibre.find(x => /Nido/.test(x.nm)))));
t(lg.ing && lg.ing[0].pid === 5 && lg.ing[0].q === 1.5 && lg.pa === 1.5 * 2800, `75 F de Nido à 50 F la part : ${lg.ing && lg.ing[0].q} sort du stock, coût ${lg.pa} F`);
const repris = await p.evaluate(() => { _panierSauver(); const l = JSON.parse(JSON.stringify(panierLibre)); panierLibre = l.map(_libreRepris); return panierLibre.find(x => /Nido/.test(x.nm)); });
t(repris.ing && repris.ing[0].q === 1.5 && repris.pa === 4200, 'un panier mis de côté puis repris garde ce que la garniture prend au stock');
await p.evaluate(() => viderPanier());
t(cfg.l.some(x => x.nm === 'Sardine') && cfg.l.some(x => /^Piment/.test(x.nm) && !/[<>]/.test(x.nm)), `ses garnitures : ${cfg.l.map(x => x.nm).join(', ')} (le nom tapé est nettoyé)`);
await tuilePain();
await toucher('#gn-corps .gn-t', 'Sardine');
mts = await p.evaluate(() => [...document.querySelectorAll('#gn-corps .gn-mt')].map(x => x.textContent.replace(/\D/g, '')));
t(mts.slice(0, 3).join(',') === '25,75,125', `« automatique, que ce soit le lait, le chocolat… » : la sardine propose aussi ${mts.slice(0, 3).join(' · ')}`);
await p.evaluate(() => closeSheet('ov-garn'));
const html = await p.evaluate(() => { _gn = { pid: 50, sel: {}, der: null, mode: 'vente' }; _garnDessiner(); return document.getElementById('gn-corps').innerHTML; });
t(!/<b>fort/.test(html), 'aucun nom ne s\'écrit en HTML dans la fenêtre');

// ── 7. Un vendeur s'en sert, mais ne règle rien ──
await p.evaluate(() => { role = 'vendeur'; });
await tuilePain();
const vend = await p.evaluate(() => ({ vu: document.getElementById('ov-garn').classList.contains('show'), reg: !!document.querySelector('#gn-corps .gn-reg') }));
t(vend.vu && !vend.reg, 'le vendeur voit « Chargé avec ? » mais pas « Régler »');
await p.evaluate(() => { closeSheet('ov-garn'); role = 'patron'; viderPanier(); });

// ── 8. « Non, toujours nature » : une tape, le pain, plus jamais la question ──
await p.evaluate(() => { const a = DB.articles.find(x => x.id === 50); delete a.garn; delete a.garnNon; });
await tuilePain();
await toucher('#gn-corps .gn-nat', 'Non');
await tuilePain();
r = await p.evaluate(() => ({ n: panier['50-0'], vu: document.getElementById('ov-garn').classList.contains('show'), non: DB.articles.find(x => x.id === 50).garnNon }));
t(r.n === 2 && !r.vu && r.non === 1, '« Non, toujours nature » : le pain part d\'une tape, la question ne revient pas');

// ── 9. Le « Pain chargé » qui a sa recette, et les autres articles : rien ne change ──
await p.evaluate(() => viderPanier());
await tuilePain(51);
await p.click('#pc-1'); await p.waitForTimeout(100);
r = await p.evaluate(() => ({ vu: document.getElementById('ov-garn').classList.contains('show'), n51: panier['51-0'], n1: panier['1-0'] }));
t(!r.vu && r.n51 === 1 && r.n1 === 1, '« Pain chargé » et un article ordinaire s\'ajoutent d\'une tape, comme avant');

// ── 10. Une garniture mal formée arrivée par la synchro est nettoyée ──
const net = await p.evaluate(() => { const a = { id: 99, nm: 'Pain', garn: { l: [{ nm: '<img src=x>Lait', e: '🥛' }, 'x', { nm: '' }], mt: [-5, '100', 100, 1e9] } }; _garnNettoyer(a); const b2 = { id: 98, garn: 'nimporte' }; _garnNettoyer(b2); return { a: a.garn, b: b2.garn }; });
t(net.a.l.length === 1 && !/[<>]/.test(net.a.l[0].nm) && JSON.stringify(net.a.mt) === '[100]' && net.b === undefined, `données reçues nettoyées : ${JSON.stringify(net.a)}`);

// ── 11. « Non » n'est pas définitif : l'appui long sur le pain le rouvre ──
const menu = await p.evaluate(() => {
  const vis = id => { const a = DB.articles.find(x => x.id === id); showCtx({ clientX: 80, clientY: 200 }, a); const e = document.getElementById('ctxi-garn'); const r = e.style.display !== 'none'; document.getElementById('ctxm').classList.remove('show'); return r; };
  const r = { pain: vis(50), autre: vis(2) };
  artCtx = DB.articles.find(x => x.id === 50); ctxGarn();
  r.regler = !!document.getElementById('gn-m0'); r.non = DB.articles.find(x => x.id === 50).garnNon;
  closeSheet('ov-garn'); return r;
});
t(menu.pain && !menu.autre && menu.regler && menu.non === undefined, '« Chargé avec… » est dans l\'appui long du pain (pas des autres articles) et rouvre ses réglages');

t(!errs.length, `aucune erreur JavaScript (${errs.slice(0, 2).join(' / ')})`);
await ctx.close(); await b.close(); s.close();
fin();
