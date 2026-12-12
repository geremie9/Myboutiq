// t421 — 24.96 : « L'ÉCRAN EST ENCOMBRÉ » (le patron, capture du 06/12).
// Sur sa caisse, trois ronds flottaient PAR-DESSUS les articles : « Vides »
// en bas à gauche, « 🛵 0 » au milieu, « Parle » à droite. Ils cachaient le
// riz, le cube et les allumettes.
//  · « Vides » rejoint la ligne des rayons (à gauche de « Tout ») ;
//  · « 🛵 » n'apparaît qu'avec une commande en cours (« 0 » ne disait rien) ;
//  · « Parle » reste au pouce (23.96) : c'est le seul rond sur l'étagère.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t421');
const { s, port } = await serveur();
const b = await chromium.launch();

// Sa boutique : une bière consignée, et il vend aussi en ligne.
const db = nouvelleBoutique(); db.cfg.ouVend = 'les2';
const { ctx, p, errs } = await ouvrirCaisse(b, port, db, { tactile: true });
await p.setViewportSize({ width: 412, height: 860 }); await p.waitForTimeout(500);
await p.evaluate(() => { majCote(); majBoutonVides(); }); await p.waitForTimeout(200);

// Ce qui flotte (position fixe), visible, et posé sur la grille des articles.
const flottants = () => p.evaluate(() => {
  const g = document.getElementById('pgrid').getBoundingClientRect(), nav = document.querySelector('.bnav').getBoundingClientRect();
  const L = [];
  document.querySelectorAll('#s-caisse *').forEach(e => {
    const c = getComputedStyle(e); if (c.position !== 'fixed' || c.display === 'none' || c.visibility === 'hidden' || e.hidden || e.closest('.bnav,.ov')) return;
    const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8) return;
    if (r.bottom > g.top && r.top < Math.min(g.bottom, nav.top) && r.right > g.left && r.left < g.right) L.push(e.id || e.className);
  });
  return L;
});
{
  const f = await flottants();
  t(f.length === 1 && f[0] === 'mic-pouce', `sur l'étagère, un seul rond : « Parle » (${f.join(', ') || 'aucun'}) ; avant : Vides, 🛵 0, Parle`);
  const v = await p.evaluate(() => { const e = document.getElementById('vides-chip'), c = getComputedStyle(e), tc = document.getElementById('tabs-c');
    return { vu: c.display !== 'none' && c.visibility !== 'hidden', ligne: e.parentElement.classList.contains('tabs-ligne'), avant: !!(e.compareDocumentPosition(tc) & Node.DOCUMENT_POSITION_FOLLOWING), txt: e.textContent.trim() }; });
  t(v.vu && v.ligne && v.avant && v.txt === 'Vides', '« Vides » est dans la ligne des rayons, avant « Tout »');
  t(await p.evaluate(() => document.getElementById('cote-bar').hidden), 'aucune commande à livrer : pas de « 🛵 0 » sur les articles');
}

// Toucher « Vides » ouvre toujours sa feuille.
await p.click('#vides-chip'); await p.waitForTimeout(250);
t(await p.evaluate(() => document.getElementById('ov-vides').classList.contains('show')), '« Vides » ouvre toujours « Bouteilles vides rendues »');
await p.evaluate(() => closeSheet('ov-vides'));

// Panier plein : « Vides » s'efface (24.24), mais les rayons ne glissent pas.
{
  const x0 = await p.evaluate(() => Math.round(document.getElementById('tabs-c').getBoundingClientRect().left));
  await p.evaluate(() => addPanier(DB.articles.find(a => a.id === 2))); await p.waitForTimeout(250);
  // 25.13 — invisible, il laissait un trou d'un quart d'écran à gauche de
  // « Tout » (captures du patron, 12/12) : il reste là, pâli, et ne se touche plus.
  const r = await p.evaluate(() => { const v = document.getElementById('vides-chip'), c = getComputedStyle(v);
    return { x: Math.round(document.getElementById('tabs-c').getBoundingClientRect().left), vis: c.visibility, op: Number(c.opacity), pe: c.pointerEvents }; });
  t(r.vis === 'visible' && r.op < 0.6 && r.pe === 'none' && r.x === x0, `un article au panier : « Vides » pâli (${r.op}), plus touchable, sans que les rayons bougent (${x0} → ${r.x} px)`);
  await p.evaluate(() => viderPanier()); await p.waitForTimeout(250);
  t(await p.evaluate(() => getComputedStyle(document.getElementById('vides-chip')).visibility !== 'hidden'), 'panier vidé : « Vides » revient');
}

// Une commande à livrer : la pastille revient, avec son nombre.
{
  // La vraie commande, par le panier (comme t388) : jamais fabriquée dans DB.
  await p.evaluate(() => addPanier(DB.articles.find(a => a.id === 4))); await p.waitForTimeout(150);
  await p.evaluate(() => ouvrirPanier()); await p.waitForTimeout(200);
  await p.click('#btn-livrer'); await p.waitForTimeout(250);
  await p.fill('#liv-nm', 'Brenda'); await p.fill('#liv-tel', '699112233');
  await p.click('#liv-ok'); await p.waitForTimeout(700);
  await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); viderPanier(); majCote(); }); await p.waitForTimeout(150);
  const r = await p.evaluate(() => { const bar = document.getElementById('cote-bar'), b2 = bar.querySelector('.liv-pa'); return { vu: !bar.hidden, txt: b2 ? b2.textContent.trim() : '' }; });
  t(r.vu && /🛵\s*1/.test(r.txt), `une commande en cours : « ${r.txt} » revient, là où il la retrouve`);
}

// Une boutique sans consigne : rien de nouveau dans la ligne des rayons.
{
  const d2 = nouvelleBoutique(); d2.articles = d2.articles.map(a => Object.assign({}, a, { consigne: 0 }));
  const o = await ouvrirCaisse(b, port, d2);
  await o.p.evaluate(() => majBoutonVides());
  t(await o.p.evaluate(() => getComputedStyle(document.getElementById('vides-chip')).display === 'none'), 'sans article consigné : pas de « Vides » (la ligne garde toute sa place pour les rayons)');
  await o.ctx.close();
}

t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
