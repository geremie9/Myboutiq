// t439 — 25.08 : « ON PEUT AVOIR BESOIN DU GROS À TOUT MOMENT » (le patron, 11/12).
// En vente (caisse verrouillée), le gros ne se proposait qu'APRÈS une touche
// sur la pièce : la barre du bas montrait « sac 25 000 » une fois le kilo posé.
// Le petit 📦 à côté du prix n'était qu'un dessin (un ::after en CSS) : le
// toucher vendait… la pièce. Maintenant c'est un bouton : une touche, un
// carton ou un sac, sans passer par la pièce, à n'importe quel moment.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t439');
const { s, port } = await serveur();
const b = await chromium.launch();

const boutique = (verrou) => {
  const d = nouvelleBoutique(); d.cfg.facon = 'detail'; d.cfg.venteDeverrouillee = !verrou;
  // Le riz au kilo, vendu aussi au sac de 25 kg (le cas de sa capture).
  d.articles.push(Object.assign({}, d.articles[1], { id: 8, nm: 'Riz', px: 500, pa: 400, um: 'kg', umSac: 25, umCont: 'sac', pxGros: 11500, paGros: 10000, vr: [], consigne: 0 }));
  return d;
};
const panier = p => p.evaluate(() => ({ p: JSON.parse(JSON.stringify(panier)), tot: calcTotal() }));

{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, boutique(true), { tactile: true });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); renderProd(DB.articles); });
  await p.waitForTimeout(500);
  const v = await p.evaluate(() => ({ verrou: document.getElementById('pgrid').classList.contains('verrou'),
    savon: !!document.querySelector('#pc-6 .ppr-ov .pgv'), riz: !!document.querySelector('#pc-8 .ppr-ov .pgv'), sans: !!document.querySelector('#pc-2 .pgv') }));
  t(v.verrou && v.savon && v.riz, 'caisse en vente : le 📦 du savon (carton) et du riz (sac) est un bouton à côté du prix');
  t(!v.sans, 'un article sans prix de gros n\'en a pas');

  // Une touche sur le 📦 du savon, panier vide : un carton de 24, rien d'autre
  await p.locator('#pc-6 .pgv').tap(); await p.waitForTimeout(400);
  let r = await panier(p);
  t(r.p['6-0'] === 24 && r.tot === 13000, `une touche : 1 carton de 24 au prix du carton (${r.p['6-0']} pièces · ${r.tot} F) — avant : 1 pièce à 600`);
  // À tout moment : avec autre chose déjà au panier, sans toucher la pièce d'abord
  await p.evaluate(() => addPanier(DB.articles.find(a => a.id === 2))); await p.waitForTimeout(300);
  await p.locator('#pc-8 .pgv').tap(); await p.waitForTimeout(400);
  r = await panier(p);
  const px2 = await p.evaluate(() => DB.articles.find(a => a.id === 2).px);
  t(r.p['8-0'] === 25 && r.tot === 13000 + px2 + 11500, `puis le sac de riz, avec d'autres articles déjà au panier : 25 kg à 11 500 (${r.p['8-0']} kg · total ${r.tot} F)`);
  // Toucher la tuile elle-même vend toujours la pièce (rien ne change pour le détail)
  const avant = await p.evaluate(() => panier['2-0'] || 0);
  await p.locator('#pc-2').tap(); await p.waitForTimeout(300);
  t(await p.evaluate(() => panier['2-0'] || 0) === avant + 1, 'toucher la tuile vend toujours une pièce : le détail ne change pas');
  // Le bouton est assez grand pour un pouce
  const z = await p.evaluate(() => { const e = document.querySelector('#pc-6 .pgv'), r = e.getBoundingClientRect(), a = getComputedStyle(e, '::before'); return { w: r.width, h: r.height, deb: a.content !== 'none' }; });
  t(z.w >= 20 && z.h >= 16 && z.deb, `le 📦 se touche du pouce (${Math.round(z.w)}×${Math.round(z.h)} px, zone élargie autour)`);
  t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

// En « Modifier » (caisse ouverte), les puces du bas sont là : pas de doublon
{
  const { ctx, p } = await ouvrirCaisse(b, port, boutique(false));
  await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); renderProd(DB.articles); });
  await p.waitForTimeout(400);
  t(await p.evaluate(() => !document.getElementById('pgrid').classList.contains('verrou') && !document.querySelector('#pgrid .pgv')), 'caisse ouverte (Modifier) : pas de bouton en double, les puces du bas vendent le gros');
  await ctx.close();
}

await b.close(); s.close();
fin();
