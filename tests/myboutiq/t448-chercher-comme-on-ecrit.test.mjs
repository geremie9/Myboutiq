// t448 — 25.22 : LE CATALOGUE COMPREND COMME LE COMMERÇANT ÉCRIT. En tapant les
// 281 articles de 51 métiers (simulation du 23/12), « Coca-Cola », « Tomates »,
// « Oignons », « Beignets », « Vernis à ongles » donnaient « Rien trouvé » alors
// que le catalogue les a ; et « Robe » donnait « Chips cacahuètes enRObÉes »,
// sans aucun bouton pour ajouter sa robe.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t448');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique(); d.cfg.facon = 'detail';
const { p, errs } = await ouvrirCaisse(b, port, d, { tactile: true });
await p.setViewportSize({ width: 360, height: 740 });
await p.evaluate(() => ouvrirChoixArticles()); await p.waitForTimeout(1500);
const chercher = async q => { await p.locator('#cha-src').fill(q); await p.waitForTimeout(150);
  return p.evaluate(() => { const g = document.getElementById('cha-grid'), l = [...g.children], nom = e => (e.innerText || '').split('\n').filter(Boolean)[0] || '';
    const pl = l.findIndex(e => e.classList.contains('cha-porte')); return { l: l.filter(e => !e.classList.contains('cha-porte')).map(nom), porte: pl, n: l.length, quand: /quand même/.test(g.innerText) }; }); };
for (const [q, r] of [['Coca-Cola', /coca/i], ['Tomates', /tomate/i], ['Oignons', /oignon/i], ['Beignets', /beignet/i], ['Bonbons', /bonbon/i], ['Vernis à ongles', /vernis/i], ['Préservatifs', /préservatif/i], ['Lait de corps', /lait corporel/i]]) {
  const x = await chercher(q); t(!x.quand && r.test(x.l[0] || ''), `« ${q} » → ${x.l[0] || 'rien'}`);
}
const gin = await chercher('Gin'); t(/^gin\b/i.test(gin.l[0] || '') && !/gingembre/i.test(gin.l[0]), `« Gin » → ${gin.l[0]} (avant : Gingembre)`);
const robe = await chercher('Robe'); t(!robe.l.some(x => /cacahu/i.test(x)) && (robe.quand || robe.porte === 0), '« Robe » ne donne plus les chips « enrobées », et on peut l\'ajouter');
const riz = await chercher('riz'); t(/^riz/i.test(riz.l[0]) && riz.porte !== 0, `« riz » → ${riz.l[0]} d'abord`);
const ga = await chercher('ging'); t(/gingembre/i.test(ga.l.join(' ')), 'un mot à moitié écrit marche toujours (« ging »)');
// Des résultats, mais pas le sien : la porte est là, et elle marche.
const pdt = await chercher('Pommes de terre'); t(pdt.quand || pdt.porte === 0, `« Pommes de terre » : « Ajouter » passe devant ce qui ressemble (${pdt.l[0] || '—'})`);
const savon = await chercher('Savon Lala'); t(savon.quand || savon.porte >= 0, 'un nom à lui, « Savon Lala » : il peut toujours l\'ajouter');
await p.evaluate(() => { const e = document.querySelector('.cha-porte') || [...document.querySelectorAll('#cha-grid button')].find(x => /Ajouter/.test(x.textContent)); e.click(); }); await p.waitForTimeout(200);
t(await p.evaluate(() => Object.values(_chaSel).some(x => /savon lala/i.test(x.nm))), '… et « Savon Lala » est choisi');
const inj = await chercher('<img src=x onerror=window.__xss=1>'); await p.waitForTimeout(200);
t(!(await p.evaluate(() => window.__xss)) && inj.n >= 1, 'un nom tapé n\'entre jamais comme du code');
t(!errs.length, 'aucune erreur JS ' + errs.join(' | '));
await b.close(); s.close(); fin();
