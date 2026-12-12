// t440 — « COMBIEN JE SERS ? » (25.10).
// Le patron, le 12/12/2026, après la fiche « 100 F de sucre » : « oui fais ».
// Mesuré avant, dans la vraie caisse : 100 F de sucre à 800 F le kilo, puis
// 100 F d'huile à 1 200 F le litre. Le panier disait, pour chacun,
// « 100 FCFA × 1 pour 100 FCFA » — le prix deux fois — et le toast
// « pour 100 FCFA — Sucre · 100 FCFA ». Nulle part les 125 g à mettre dans
// le sachet, la seule chose que le vendeur doit savoir.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre } from './caisse.mjs';
const { t, fin } = compteur('t440');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();
d.articles.push({ id: 80, nm: 'Sucre', e: '', cat: 'Alimentation', px: 800, pa: 650, stk0: 50, al: 0, vd: 0, um: 'kg' });
d.articles.push({ id: 81, nm: 'Huile', e: '', cat: 'Alimentation', px: 1200, pa: 1000, stk0: 40, al: 0, vd: 0, um: 'L' });
d.articles.push({ id: 82, nm: 'Tomates', e: '', cat: 'Alimentation', px: 2000, pa: 1500, stk0: 6, al: 0, vd: 0, umNom: 'cuvette' });
d.articles.push({ id: 83, nm: 'Riz', e: '', cat: 'Alimentation', px: 500, pa: 420, stk0: 50, al: 0, vd: 0, um: 'kg',
  mes: [{ nm: 'tasse', q: 0.2, px: 100 }] });
const { ctx, p, errs } = await ouvrirCaisse(b, port, d);
// Le vrai chemin : la feuille des doses, le bouton « 100 » de « Pour un montant ».
const pour = (id, m, vider = true) => p.evaluate(([id, m, vider]) => {
  window.__toasts = []; if (vider) viderPanier();
  ouvrirQteMesure(DB.articles.find(x => x.id === id));
  const bt = [...document.querySelectorAll('#qte-mt button')].find(x => x.textContent.replace(/\s/g, '') === String(m));
  if (bt) bt.click(); else qtePourMontant(m);
  return { q: panier[id + '-0'] || 0, toast: window.__toasts.join(' / ') };
}, [id, m, vider]);
const ligne = (id) => p.evaluate((id) => {
  ouvrirPanier();
  const l = [...document.querySelectorAll('#pan-lst .pit')].find(x => x.querySelector('.pinm').textContent.trim().startsWith(DB.articles.find(a => a.id === id).nm));
  closeSheet('ov-pan');
  return l ? { sous: l.querySelector('.piun').textContent.trim(), px: l.querySelector('.pisub').textContent.trim() } : null;
}, id);

// ── 1. Le sucre : 125 g ──
let r = await pour(80, 100);
t(r.q === 0.125, `100 F de sucre à 800 F/kg → ${r.q} kg`);
t(/Sucre — 125 g pour 100/.test(r.toast), `le toast dit ce qu'on sert : « ${r.toast} »`);
let l = await ligne(80);
t(l && /^125 g pour 100/.test(l.sous) && !/×/.test(l.sous), `la ligne du panier : « ${l && l.sous} » (avant : « 100 FCFA × 1 pour 100 FCFA »)`);

// ── 2. L'huile : en cl, comme sur les bouteilles ──
r = await pour(81, 100, false);
t(Math.abs(r.q - 0.083) < 1e-9 && /Huile — 8,3 cl pour 100/.test(r.toast), `100 F d'huile à 1 200 F/L → « ${r.toast} »`);
l = await ligne(81);
t(l && /^8,3 cl pour 100/.test(l.sous), `la ligne de l'huile : « ${l && l.sous} »`);

// ── 3. Deux fois 100 F : « 2 × 125 g » ──
r = await pour(80, 100, false);
l = await ligne(80);
t(r.q === 0.25 && l && l.sous === '2 × 125 g pour 100 FCFA', `deux fois 100 F de sucre : « ${l && l.sous} », ${r.q} kg`);
// Trouvé en route : le reste était arrondi au centième de kilo (0,125 → 0,13),
// et 0,01 kg repartait au détail. Le client payait 208 F, puis 416 F pour quatre.
const tots = await p.evaluate(() => { const o = []; for (const n of [2, 3, 4, 5]) { viderPanier(); for (let i = 0; i < n; i++) { ouvrirQteMesure(DB.articles.find(x => x.id === 80)); qtePourMontant(100); } o.push(calcTotal()); } return o; });
t(tots.join(',') === '200,300,400,500', `2 à 5 fois 100 F de sucre coûtent ${tots.join(' / ')} F (avant : 208 / 308 / 416 / 516)`);

// ── 4. Plus d'un kilo : en kg ──
r = await pour(80, 1000);
l = await ligne(80);
t(r.q === 1.25 && l && /^1,25 kg pour 1/.test(l.sous), `pour 1 000 F de sucre : « ${l && l.sous} »`);

// ── 5. Une mesure du patron (la tasse de riz) dit aussi son poids ──
const ts = await p.evaluate(() => { window.__toasts = []; viderPanier(); ouvrirQteMesure(DB.articles.find(x => x.id === 83)); qteMesure(0); return { q: panier['83-0'] || 0, toast: window.__toasts.join(' / ') }; });
l = await ligne(83);
t(ts.q === 0.2 && /Riz — tasse · 200 g/.test(ts.toast) && l && /^tasse · 200 g/.test(l.sous), `la tasse de riz : toast « ${ts.toast} », ligne « ${l && l.sous} »`);

// ── 6. La cuvette : rien à peser, la ligne reste comme avant ──
r = await pour(82, 100);
l = await ligne(82);
t(r.q === 0.05 && l && !/\bg\b|cl/.test(l.sous) && /pour 100/.test(l.sous), `pour 100 F de tomates à la cuvette : « ${l && l.sous} » (aucun poids inventé)`);

// ── 7. Le prix, l'encaissement et le stock n'ont pas bougé ──
const v = await p.evaluate(async () => {
  viderPanier(); ouvrirQteMesure(DB.articles.find(x => x.id === 80)); qtePourMontant(100);
  ouvrirQteMesure(DB.articles.find(x => x.id === 81)); qtePourMontant(100);
  ouvrirQteMesure(DB.articles.find(x => x.id === 80)); qtePourMontant(100);
  const tot = calcTotal();
  procederPmt(); selPmntVente('especes'); document.getElementById('calc-recu').value = 300; calcMonnaie(true); await encaisser(); fermerSucces();
  const x = DB.ventes[DB.ventes.length - 1];
  return { tot, total: x.total, s: getStk(DB.articles.find(a => a.id === 80)), h: getStk(DB.articles.find(a => a.id === 81)) };
});
t(v.tot === 300 && v.total === 300, `2 × 100 F de sucre + 100 F d'huile : 300 F au panier et à la vente (${v.tot} / ${v.total})`);
t(Math.abs(v.s - 49.75) < 1e-6 && Math.abs(v.h - 39.917) < 1e-6, `le stock baisse de 250 g de sucre (${v.s}) et 8,3 cl d'huile (${v.h})`);
t(errs.length === 0, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
