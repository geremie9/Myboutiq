// t384 — EN ANGLAIS AUSSI LES PHOTOS ; LA PESÉE EN UNE QUESTION ; LA BULLE SUR UN ARTICLE D'UNE TAPE (24.77).
// Le patron, le 01/12/2026, deux captures d'une boutique en anglais : Soap,
// Milk, Bread, Soft drink, Beer, Mineral water en dessin ; la feuille de
// pesée du sucre avec cinq zones à lire et « Ajouter au panier » en français.
// Mesuré avant : « Tout mettre » en anglais → 3 articles sur 22 avec photo
// (21 en français) ; et la bulle « Touche un article » d'une boutique neuve
// désignait le Riz, vendu au kilo — son premier toucher ouvrait la pesée.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t384');
const { s, port } = await serveur();
const b = await chromium.launch();
const neuve = () => { const d = nouvelleBoutique(); d.articles = []; d.ventes = []; return d; };

// ── 1. Une boutique neuve en anglais : ses photos, ses unités ──
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, neuve());
  await p.evaluate(() => { lang = 'en'; DB.cfg.lang = 'en'; appliquerLang(); document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); renderProd(DB.articles); });
  await p.waitForTimeout(500);
  const etg = await p.evaluate(() => { const tu = [...document.querySelectorAll('#pgrid .pcard.etg')]; return { n: tu.length, avec: tu.filter(x => x.querySelector('img')).length }; });
  t(etg.n >= 20 && etg.avec >= 20, `« What do you sell? » en anglais : ${etg.avec} tuiles sur ${etg.n} avec leur vraie photo`);
  await p.evaluate(() => etagereToutMettre()); await p.waitForTimeout(300);
  const a = await p.evaluate(() => { const A = n => DB.articles.find(x => x.nm === n) || {}; return { n: DB.articles.length, img: DB.articles.filter(x => x.img).length, milk: A('Milk').img, soap: A('Soap').img, beer: A('Beer').img, sugar: A('Sugar').um, rice: A('Rice').um, oil: A('Oil').um }; });
  t(a.img >= 20, `« Put everything in my till » : ${a.img} articles sur ${a.n} avec leur photo (avant : 3)`);
  t(/^\/photos-off\//.test(a.milk || '') && /^\/photos-off\//.test(a.soap || '') && /^\/photos-off\//.test(a.beer || ''), `Milk, Soap, Beer ont la photo du lait, du savon, de la bière (${a.milk} · ${a.soap} · ${a.beer})`);
  t(a.sugar === 'kg' && a.rice === 'kg' && a.oil === 'L', `Sugar et Rice au kilo, Oil au litre, comme en français (${a.sugar} · ${a.rice} · ${a.oil})`);
  // La feuille de pesée parle anglais jusqu'au bout
  const sugar = await p.evaluate(() => DB.articles.find(x => x.nm === 'Sugar').id);
  await p.evaluate(() => document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')));
  // 25.08 — la tuile pose 1 kg ; avant sa 1re vente la barre attend (24.77), le badge « ⚖ » ouvre la pesée.
  await p.click('#pc-' + sugar); await p.waitForTimeout(400);
  await p.evaluate(id => changerQteMesure(DB.articles.find(x => x.id === id)), sugar); await p.waitForTimeout(300);
  const f = await p.evaluate(() => ({ vu: document.getElementById('ov-qte').classList.contains('show'), add: document.getElementById('qte-add').textContent, autre: document.getElementById('qte-autre-t').textContent }));
  t(f.vu && f.add === 'Add to basket' && f.autre === 'Other', `la pesée en anglais : « ${f.add} », « ${f.autre} » (avant : « Ajouter au panier »)`);
  t(!errs.length, `aucune erreur JavaScript (${errs.slice(0, 2).join(' / ')})`);
  await ctx.close();
}

// ── 2. Une boutique en anglais déjà installée, sans photo : réparée ──
{
  const d = neuve();
  d.cfg.lang = 'en';
  d.articles = [['Milk', 150], ['Bread', 150], ['Soap', 400], ['Mineral water', 500], ['My own soap', 300]].map(([nm, px], i) => ({ id: 300 + i, nm, e: '📦', cat: 'Food', px, pa: 0, stk: 0, stk0: 0, al: 0, vd: 0, vr: [], rt: true }));
  const { ctx, p, errs } = await ouvrirCaisse(b, port, d);
  await p.evaluate(() => { try { poserPhotosToutSeul(); } catch (e) {} });
  await p.waitForTimeout(800);
  const r = await p.evaluate(() => DB.articles.map(a => a.nm + '=' + (a.img || '')));
  t(r.slice(0, 4).every(x => /=\/photos-off\//.test(x)), `ses articles anglais reçoivent leur photo toute seule (${r.slice(0, 4).map(x => x.split('=')[0] + (/=\//.test(x) ? ' ✓' : ' ✗')).join(', ')})`);
  t(/=$/.test(r[4]), `« My own soap », un nom à lui, n'est pas deviné (${r[4]})`);
  t(!errs.length, `aucune erreur JavaScript (${errs.slice(0, 2).join(' / ')})`);
  await ctx.close();
}

// ── 3. La pesée : une question à la fois ; « Autre » pour taper ──
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, neuve());
  await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); renderProd(DB.articles); etagereToutMettre(); });
  await p.waitForTimeout(4500);
  // 25.08 — la carte « retail AND wholesale » passe d'abord (t438).
  await p.evaluate(() => { const b = document.querySelector('#ov-facon.show #fq-det'); if (b) b.click(); }); await p.waitForTimeout(900);
  // La bulle désigne un article d'une tape, pas le riz au kilo
  const c = await p.evaluate(() => { const el = document.querySelector('.demo-cible'); const a = el && DB.articles.find(x => 'pc-' + x.id === el.id); return a ? { nm: a.nm, mes: seVendAuDetail(a), premier: DB.articles[0].nm } : null; });
  t(c && !c.mes && c.premier === 'Riz', `la bulle « Touche un article » désigne « ${c && c.nm} », qui part d'une tape (avant : le Riz, au kilo)`);
  const cid = await p.evaluate(() => document.querySelector('.demo-cible').id);
  await p.click('#' + cid); await p.waitForTimeout(400);
  const un = await p.evaluate(() => ({ ov: [...document.querySelectorAll('.ov.show')].length, panier: Object.values(panier).reduce((s, q) => s + q, 0) }));
  t(un.ov === 0 && un.panier === 1, 'un toucher : l\'article est au panier, aucune fenêtre');
  await p.evaluate(() => viderPanier());
  const riz = await p.evaluate(() => DB.articles.find(x => x.nm === 'Riz').id);
  await p.evaluate(() => document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')));
  await p.click('#pc-' + riz); await p.waitForTimeout(400);
  // 25.08 — une touche pose 1 kg (plus de feuille d'office) ; le badge « ⚖ » ouvre la pesée, qui remplace.
  t(await p.evaluate(r => panier[r + '-0'] === 1 && !document.getElementById('ov-qte').classList.contains('show'), riz), 'le riz : une touche pose 1 kg, sans feuille (25.08)');
  await p.evaluate(r => changerQteMesure(DB.articles.find(x => x.id === r)), riz); await p.waitForTimeout(300);
  const vis = sel => p.evaluate(sel => { const e = document.querySelector(sel); return !!e && !!e.offsetParent; }, sel);
  t(await vis('#ov-qte .qte-b') && await vis('#qte-mt .qte-mt-ch button') && await vis('#qte-autre-b'), 'la pesée montre les montants, les poids et « ✏️ Autre »');
  t(!(await vis('#qte-inp')) && !(await vis('#qte-mt-i')) && !(await vis('#qte-add')), 'les deux champs à taper et « Ajouter au panier » attendent « Autre » (avant : cinq zones)');
  const bulle = await p.evaluate(() => { const e = document.getElementById('demo-bulle'); return e.style.display !== 'none' && e.style.visibility !== 'hidden'; });
  t(!bulle, 'la bulle du guide ne se pose pas sur la feuille de pesée');
  // Un poids d'un toucher, sans « Ajouter »
  await p.locator('#ov-qte .qte-b', { hasText: /^1$/ }).click(); await p.waitForTimeout(300);
  let k = await p.evaluate(r => ({ q: panier[r + '-0'], ov: document.getElementById('ov-qte').classList.contains('show') }), riz);
  t(k.q === 1 && !k.ov, `« 1 » : 1 kg au panier d'un toucher, la feuille se ferme (${k.q})`);
  // « Autre » : il tape 1,5 kg
  await p.evaluate(() => viderPanier());
  await p.click('#pc-' + riz); await p.waitForTimeout(400);
  await p.evaluate(r => changerQteMesure(DB.articles.find(x => x.id === r)), riz); await p.waitForTimeout(300);
  await p.locator('#qte-autre-b').click(); await p.waitForTimeout(200);
  t(await vis('#qte-inp') && await vis('#qte-mt-i') && await vis('#qte-add') && !(await vis('#qte-autre-b')), '« ✏️ Autre » ouvre les deux champs et « Ajouter au panier »');
  await p.locator('#qte-inp').fill('1.5'); await p.locator('#qte-add').click(); await p.waitForTimeout(300);
  k = await p.evaluate(r => panier[r + '-0'], riz);
  t(k === 1.5, `il tape 1,5 kg et ajoute : ${k} kg au panier`);
  // Rouverte, la feuille revient à sa forme courte
  await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); ouvrirQteMesure(DB.articles.find(x => x.nm === 'Riz'), true); });
  t(!(await vis('#qte-inp')) && await vis('#qte-autre-b'), 'rouverte, la feuille revient courte');
  t(!errs.length, `aucune erreur JavaScript (${errs.slice(0, 2).join(' / ')})`);
  await ctx.close();
}
await b.close(); s.close();
fin();
