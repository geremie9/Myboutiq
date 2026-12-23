// Les ~270 articles des 50 métiers, tapés dans « Ajouter des articles » : que trouve-t-il ?
import { chromium, serveur } from '../lib.mjs'; import { nouvelleBoutique, ouvrirCaisse } from '../caisse.mjs'; import { METIERS } from './metiers.mjs'; import fs from 'node:fs';
const { s, port } = await serveur(); const b = await chromium.launch(); const d = nouvelleBoutique(); d.articles = []; d.cfg.facon = 'detail';
const { p } = await ouvrirCaisse(b, port, d);
await p.evaluate(() => ouvrirChoixArticles()); await p.waitForTimeout(1500);
const noms = METIERS.flatMap(m => m.arts.map(a => ({ m: m.id, nm: a.nm, u: a.u })));
const r = await p.evaluate(noms => noms.map(x => {
  const i = document.getElementById('cha-src'); i.value = x.nm; chaFiltrer(x.nm);
  const g = document.getElementById('cha-grid'); const tu = [...g.children].filter(e => e.querySelector('img,svg') && !/quand même/.test(e.textContent));
  const quand = /quand même/.test(g.textContent);
  const art = { nm: x.nm, cat: categorieDepuisNomProduit(x.nm) };
  let ph = ''; try { ph = photoCatalogue(x.nm) || ''; } catch (e) {}
  const mes = _mesureDevinee(x.nm);
  return { ...x, n: quand ? 0 : tu.length, premier: quand ? '' : (tu[0] ? tu[0].innerText.replace(/\s+/g, ' ').trim() : ''), quand, cat: art.cat, ph: ph.split('/').pop().slice(0, 60), um: mes.um, sac: mes.sac, e: emojiDepuisNomProduit(x.nm) };
}), noms);
fs.writeFileSync(process.argv[2], JSON.stringify(r, null, 0));
console.log('trouvés', r.filter(x => x.n).length, 'porte', r.filter(x => x.quand).length, 'photo', r.filter(x => x.ph).length);
for (const x of r) console.log([x.m, x.nm, x.u, '→', x.n, x.premier.slice(0, 40), '|', x.quand ? 'QUAND MÊME' : '', '|', x.cat, '|', x.um || '-', x.sac || '', '|', x.ph].join(' '));
await b.close(); s.close();
