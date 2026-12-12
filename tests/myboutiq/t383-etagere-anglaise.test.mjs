// t383 — LA BOUTIQUE EN ANGLAIS SE COMPORTE COMME LA BOUTIQUE EN FRANÇAIS (24.76).
// Le patron, le 30/11, capture de « KG TECH STORE » (boutique en anglais) :
// « les articles doivent avoir presque les mêmes comportements ; dans certaines
// boutiques comme KG Tech Store, certains riz ne se vendent pas en 100 F ou
// 0,5 kg… et les articles en litres ». Sur sa capture : Soap, Rice, Oil, Sugar,
// Milk, Bread sans photo (Sardines et Spaghetti, même nom dans les deux
// langues, l'avaient).
// Mesuré au banc avant : l'étagère de départ en anglais créait « Rice » et
// « Oil » SANS unité (vendus à la pièce, sans la feuille des mesures), la
// réparation de la 24.08 ne les reprenait pas, et _photoOff('Rice') rendait ∅ :
// tout passait par le nom FRANÇAIS de l'étagère (_ETAGERE_PRIX['Riz']).
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t383');
const { s, port } = await serveur();
const b = await chromium.launch();

// ── 1) L'ÉTAGÈRE EN ANGLAIS CRÉE AU KILO ET AU LITRE, AVEC LA PHOTO ─────
{
  const d = nouvelleBoutique({ articles: [], clients: [] }); d.cfg.venteDeverrouillee = true;
  const { ctx, p, errs } = await ouvrirCaisse(b, port, d, { tactile: true });
  const r = await p.evaluate(() => { lang = 'en'; const L = (_ETAGERE[_rayonCourant()] || _ETAGERE.boutique), o = {};
    for (const nm of ['Riz', 'Sucre', 'Huile', 'Lait', 'Savon', 'Pain', 'Farine']) { const i = L.findIndex(x => x[0] === nm); if (i >= 0) { etagereChoisir(i); } }
    document.querySelectorAll('.ov.show').forEach(x => x.classList.remove('show'));
    appliquerPhotosCatalogue(DB.articles);
    DB.articles.forEach(a => { o[a.nm] = { um: a.um || null, img: (a.img || '').replace('/photos-off/', '').replace('.jpg', '') }; }); return o; });
  t(r.Rice && r.Rice.um === 'kg' && r.Sugar && r.Sugar.um === 'kg' && r.Oil && r.Oil.um === 'L',
    `en anglais, l'étagère crée Rice et Sugar au kilo, Oil au litre, comme en français (${JSON.stringify({ Rice: r.Rice, Sugar: r.Sugar, Oil: r.Oil })})`);
  t(r.Milk && r.Milk.um === null && r.Soap && r.Soap.um === null, '« Milk » (le sachet) et « Soap » (le morceau) restent à la pièce');
  const ph = ['Rice', 'Sugar', 'Oil', 'Milk', 'Soap', 'Bread'].map(n => n + '=' + ((r[n] && r[n].img) || '∅'));
  t(['Rice', 'Sugar', 'Oil', 'Milk', 'Soap', 'Bread'].every(n => r[n] && /^commun-/.test(r[n].img)), `Rice, Sugar, Oil, Milk, Soap, Bread ont la photo de leur nom français (${ph.join(', ')})`);
  t(errs.length === 0, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

// ── 2) CEUX QUI EXISTENT DÉJÀ EN ANGLAIS : REPRIS COMME EN FRANÇAIS ────
{
  const A = (id, nm, px) => ({ id, nm, e: '', cat: 'Divers', px, pa: 0, stk: 0, stk0: 0, al: 5, vd: 0, vr: [], rt: true });   // comme _creerArticleRapide : stock jamais compté
  const d = nouvelleBoutique({ articles: [], clients: [] });
  // Données anciennes simulées : la boutique de la capture, créée par l'étagère en anglais avant la 24.73 (son journal le dit).
  d.articles = [A(1, 'Soap', 400), A(2, 'Rice', 600), A(3, 'Oil', 1300), A(4, 'Sugar', 800), A(5, 'Milk', 150), A(6, 'Bread', 150), A(7, 'Rice', 15000)];
  d.articles[6].nm = 'Rice bag';
  d.journal = ['Soap', 'Rice', 'Oil', 'Sugar', 'Milk', 'Bread'].map((n, i) => ({ id: 'j' + i, act: 'creation', art: n, ap: 'created from the starter shelf' }));
  const { ctx, p } = await ouvrirCaisse(b, port, d, { tactile: true });
  await p.setViewportSize({ width: 360, height: 640 });
  const r = await p.evaluate(() => Object.fromEntries(DB.articles.map(a => [a.nm, a.um || null])));
  t(r.Rice === 'kg' && r.Sugar === 'kg' && r.Oil === 'L', `Rice, Sugar, Oil déjà créés passent au kilo et au litre (${r.Rice}, ${r.Sugar}, ${r.Oil})`);
  t(r.Soap === null && r.Milk === null && r.Bread === null && r['Rice bag'] === null, 'Soap, Milk, Bread et un « Rice bag » à 15 000 ne bougent pas');
  const idem = await p.evaluate(() => JSON.stringify(migrateDBData(JSON.parse(JSON.stringify(DB))).articles.map(a => a.um || null)) === JSON.stringify(DB.articles.map(a => a.um || null)));
  t(idem, 'relire la boutique deux fois ne change rien de plus');
  // ⚠️ Le riz de la capture, à la tuile : la feuille des mesures (100 F, ½ kg), plus une pièce posée d'office.
  await p.evaluate(() => { lang = 'en'; renderProd(DB.articles); document.getElementById('pc-2').scrollIntoView({ block: 'center' }); });
  await p.tap('#pc-2'); await p.waitForTimeout(200);
  const f = await p.evaluate(() => ({ ouverte: document.getElementById('ov-qte').classList.contains('show'), panier: JSON.stringify(panier), ov: [...document.querySelectorAll('.ov.show')].map(o => o.id).join(','), um: DB.articles.find(a => a.id === 2).um, tile: !!document.getElementById('pc-2') }));
  // 25.08 — « Rice » est bien au kilo : une touche pose 1 kg (pas une pièce), la barre ou le badge « ⚖ » font le reste.
  t(!f.ouverte && f.um === 'kg' && f.panier === '{"2-0":1}', `toucher « Rice » (au kilo) pose 1 kg, sans feuille d'office (${JSON.stringify(f)})`);
  await ctx.close();
}

await b.close(); s.close(); fin();
