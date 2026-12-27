// t460 — 25.32 : LA BARRE DU BAS, NETTE ET VIVANTE.
// Le patron, le 27/12, sa capture : « ces boutons ne sont pas dynamiques, pas
// nickel du point de vue visuel » — pastilles qui débordaient sur les
// articles, quatre couleurs de dessin, « Ajouter » posé à plat.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t460');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();
d.articles.find(a => a.id === 3).stk0 = 1; d.articles.find(a => a.id === 3).al = 5;
const { ctx, p, errs } = await ouvrirCaisse(b, port, d, { tactile: true });
await p.setViewportSize({ width: 360, height: 640 });
await p.evaluate(() => { try { _navChiffres(); } catch (e) {} });
await p.waitForTimeout(400);
const r = await p.evaluate(() => {
  const nav = document.querySelector('#s-caisse .bnav'), nr = nav.getBoundingClientRect();
  const pills = [...nav.querySelectorAll('.nnum')].map(x => x.getBoundingClientRect());
  const couleurs = new Set([...nav.querySelectorAll('.ni:not(.on) .ne')].map(e => getComputedStyle(e).color));
  const on = nav.querySelector('.ni.on .ne'), add = nav.querySelector('.nadd i');
  return {
    n: pills.length,
    dedans: pills.every(q => q.top >= nr.top - 0.5 && q.left >= nr.left - 0.5 && q.right <= nr.right + 0.5),
    couleurs: couleurs.size,
    on: getComputedStyle(on).backgroundColor,
    add: getComputedStyle(add).backgroundImage,
  };
});
t(r.n >= 1 && r.dedans, `les pastilles restent dans la barre, plus rien sur les articles (${r.n} pastille(s))`);
t(r.couleurs === 1, `un seul style de dessin au repos (${r.couleurs} couleur(s))`);
t(r.on !== 'rgba(0, 0, 0, 0)', `l'onglet où l'on est en pastille orange (${r.on})`);
t(/gradient/.test(r.add), '« Ajouter » en relief');
t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
