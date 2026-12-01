// t385 — « TÉLÉPHONIE, ACCESSOIRES » : LE 3e COMMERCE PROPOSÉ (24.78).
// Le patron, le 01/12/2026 : « nous avons deux types de commerce ; lequel
// ajouter qui respecte les règles de vente sur place, qui ne nous donnera
// pas du travail ? » — puis « Oui » à la téléphonie. Elle existait, cachée
// depuis la 23.71. Mesuré : 10/10 prix courants, 8/10 vraies photos, 10/10
// en anglais ; tout à la pièce, prix fixe, payé et emporté.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre } from './caisse.mjs';
const { t, fin } = compteur('t385');
const { s, port } = await serveur();
const b = await chromium.launch();
const neuve = () => { const d = nouvelleBoutique(); d.articles = []; d.ventes = []; return d; };

for (const L of ['fr', 'en']) {
  const { ctx, p, errs } = await ouvrirCaisse(b, port, neuve());
  await p.evaluate((L) => { if (L === 'en') { lang = 'en'; DB.cfg.lang = 'en'; appliquerLang(); } document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); renderProd(DB.articles); }, L);
  await p.waitForTimeout(400);
  const r = await p.evaluate(() => [...document.querySelectorAll('#pgrid .etg-ray')].map(x => ({ id: x.dataset.rayon, t: x.textContent.trim(), coupe: (e => e.scrollWidth > e.clientWidth + 1)(x.querySelector('.etg-ray-t')) })));
  t(r.length === 3 && r[2].id === 'tel' && !r.some(x => x.coupe), `${L} : trois commerces proposés, aucun nom coupé (${r.map(x => x.t).join(' · ')})`);
  await p.click('.etg-ray[data-rayon=tel]'); await p.waitForTimeout(400);
  const e = await p.evaluate(() => { const tu = [...document.querySelectorAll('#pgrid .pcard.etg')].filter(x => !/^(Autre article|Other item)$/.test(((x.querySelector('.pnm-ov') || {}).textContent || '').trim())); return { n: tu.length, ph: tu.filter(x => x.querySelector('img')).length, prix: tu.filter(x => /\d/.test(x.textContent)).length, noms: tu.map(x => (x.querySelector('.pnm-ov') || {}).textContent).join(',') }; });
  t(e.n === 10 && e.ph >= 8 && e.prix === 10, `${L} : la téléphonie montre ${e.n} articles, ${e.ph} en photo, tous avec leur prix courant (${e.noms})`);
  await p.evaluate(() => etagereToutMettre()); await p.waitForTimeout(400);
  const a = await p.evaluate(() => ({ n: DB.articles.length, mes: DB.articles.filter(x => seVendAuDetail(x)).map(x => x.nm), img: DB.articles.filter(x => x.img).length, px: DB.articles.every(x => x.px > 0), rayon: DB.cfg.rayon }));
  t(a.n === 10 && !a.mes.length && a.img >= 8 && a.px && a.rayon === 'tel', `${L} : « Tout mettre » → ${a.n} articles à la pièce, ${a.img} avec photo, tous à un prix (pesés : ${a.mes.join(',') || 'aucun'})`);
  // Une vente comme au comptoir : un chargeur et deux piles, payés, stock et caisse suivent
  const ids = await p.evaluate(() => ({ ch: DB.articles.find(x => /charg/i.test(x.nm)).id, pile: DB.articles.find(x => /^(pile|battery)$/i.test(x.nm)).id }));
  const c0 = await p.evaluate(() => caisseAttendue());
  const { v } = await vendre(p, { lignes: [[ids.ch, 1], [ids.pile, 2]] });
  const tot = await p.evaluate(ids => { const A = id => DB.articles.find(x => x.id === id); return A(ids.ch).px + 2 * A(ids.pile).px; }, ids);
  const c1 = await p.evaluate(() => caisseAttendue());
  t(v && v.total === tot && c1 - c0 === tot && v.lignes.length === 2, `${L} : 1 chargeur + 2 piles = ${v && v.total} F, deux lignes, en caisse (+${c1 - c0})`);
  t(!errs.length, `${L} : aucune erreur JavaScript (${errs.slice(0, 2).join(' / ')})`);
  await ctx.close();
}
await b.close(); s.close();
fin();
