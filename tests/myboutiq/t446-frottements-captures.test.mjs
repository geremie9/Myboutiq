/* t446 — Les frottements des 5 captures du patron (13/12) :
   « Les frictions, manque de fluidité. Le commerçant doit être sûr de lui,
   l'app doit donner une impression de confiance et du quotidien. »
   1. « ✅ Ajouter 2 contenances » : un bouton gris du système (la classe
      `bt` n'avait aucun style — 7 boutons).
   2. « Leurs prix » : 400 tapé, la case restait orange-rouge ; « 2 articles
      prêts » avec un prix manquant ; 9 boutons de formats sous chaque article.
   3. « Ajouter des articles » : la case « Chercher » coupée en haut (la
      feuille dépassait l'écran), la barre de défilement sous les rayons,
      « Autre » en deuxième.
   4. « Ajouter au stock — Quel article ? » : le doigt posé sur le flou
      derrière la feuille (une carte rognée, hors de la zone qui défile). */
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';

const { t, fin } = compteur('t446');
const { s, port } = await serveur();
const b = await chromium.launch();
const boutique = () => {
  const d = nouvelleBoutique();
  d.cfg.facon = 'detail';
  for (let i = 0; i < 30; i++) d.articles.push({ id: 100 + i, nm: 'Article ' + (i + 1), e: '📦', cat: 'Divers', px: 500, pa: 400, stk0: 10, al: 0, vd: 0, vr: [] });
  return d;
};
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, boutique(), { tactile: true });
  await p.setViewportSize({ width: 360, height: 740 }); await p.waitForTimeout(700);

  // 1. Le bouton des contenances a l'habit d'un bouton qui valide.
  const bt = await p.evaluate(() => { const x = document.getElementById('fmt-ok'), c = getComputedStyle(x); return { fond: c.backgroundColor, bord: c.borderTopStyle, police: c.fontFamily, h: parseFloat(c.minHeight) || 0 }; });
  const vert = await p.evaluate(() => { const g = document.createElement('div'); g.style.color = 'var(--G)'; document.body.appendChild(g); const v = getComputedStyle(g).color; g.remove(); return v; });
  t(bt.fond === vert, `« Ajouter 2 contenances » est vert comme « Encaisser » (${bt.fond}), pas gris du système`);
  t(bt.bord === 'none' && /Outfit/.test(bt.police) && bt.h >= 44, `sans bord fin, dans la police de l'app, assez haut pour le pouce (${bt.bord}, ${bt.h}px)`);
  const nbBt = await p.evaluate(() => [...document.querySelectorAll('button.bt')].filter(x => getComputedStyle(x).borderTopStyle !== 'none').length);
  t(nbBt === 0, `aucun des boutons « bt » n'a gardé l'habit du système (${nbBt})`);

  // 2. « Leurs prix ».
  await p.evaluate(() => { ouvrirAjoutExpress(); _expListe = [{ nm: 'Fanta orange 50 cl', px: 0, pa: 0, stk: 0, _cat: 3 }, { nm: 'Booster 50 cl', px: 0, pa: 0, stk: 0, _cat: 3 }]; expRender(); });
  await p.waitForTimeout(500);
  t(/Encore 2 prix à mettre/.test(await p.evaluate(() => document.getElementById('exp-compte').textContent)), 'deux prix manquent : « Encore 2 prix à mettre » (et non « 2 articles prêts »)');
  const inp = p.locator('#exp-liste input').first(); await inp.tap(); await inp.type('400'); await p.waitForTimeout(300);
  const apres = await p.evaluate(() => ({ bord: getComputedStyle(document.querySelector('#exp-liste input')).borderTopColor, vert: getComputedStyle(document.body).getPropertyValue('--G'), n: document.getElementById('exp-compte').textContent }));
  t(await p.evaluate(() => { const i = document.querySelector('#exp-liste input'), g = document.createElement('div'); g.style.color = 'var(--G)'; document.body.appendChild(g); const v = getComputedStyle(g).color; g.remove(); return getComputedStyle(i).borderTopColor === v; }),
    `400 tapé : la case passe au vert tout de suite (${apres.bord})`);
  t(/Encore 1 prix à mettre/.test(apres.n), `le compte suit : « ${apres.n} »`);
  const fmts = await p.evaluate(() => ({ ouvrir: [...document.querySelectorAll('.exp-fmt-ouvrir')].filter(x => x.offsetParent).length, puces: [...document.querySelectorAll('#exp-liste button')].filter(x => /^\+ \d/.test(x.textContent.trim()) && x.offsetParent).length }));
  t(fmts.ouvrir === 2 && fmts.puces === 0, `les formats sont rangés : un bouton « + Une autre contenance » par article, 0 puce visible (${JSON.stringify(fmts)})`);
  await p.locator('.exp-fmt-ouvrir').first().tap(); await p.waitForTimeout(200);
  t(await p.evaluate(() => [...document.querySelectorAll('#exp-liste button')].filter(x => /^\+ \d/.test(x.textContent.trim()) && x.offsetParent).length) >= 3, 'un toucher les montre');
  t(/si tu veux/.test(await p.evaluate(() => document.getElementById('exp-liste').textContent)) && !/inconnu/.test(await p.evaluate(() => document.getElementById('exp-liste').textContent)), 'le prix d\'achat est une invitation (« si tu veux »), plus un reproche (« inconnu »)');
  await p.locator('#exp-liste input').nth(1).tap(); await p.locator('#exp-liste input').nth(1).type('500'); await p.waitForTimeout(200);
  t(/✓ 2 articles prêts/.test(await p.evaluate(() => document.getElementById('exp-compte').textContent)), 'tout est bon : « ✓ 2 articles prêts », en vert');
  await p.evaluate(() => { _expListe = []; closeSheet('ov-express'); });

  // 3. « Ajouter des articles » tient dans l'écran.
  await p.evaluate(() => ouvrirChoixArticles()); await p.waitForTimeout(2500);
  const cha = await p.evaluate(() => { const bs = document.querySelector('#ov-choixart .bsht'), sr = document.getElementById('cha-src').getBoundingClientRect(), hd = document.querySelector('#ov-choixart .shhdr').getBoundingClientRect(), cats = [...document.querySelectorAll('#cha-cats button')].map(x => x.textContent);
    return { deborde: bs.scrollHeight - bs.clientHeight, chercheSousTitre: sr.top >= hd.bottom - 1, dernier: cats[cats.length - 1], n: cats.length, barre: getComputedStyle(document.getElementById('cha-cats')).scrollbarWidth }; });
  t(cha.deborde <= 1, `la feuille tient dans l'écran (dépassait de 68 px ; ${cha.deborde})`);
  t(cha.chercheSousTitre, 'la case « Chercher un article » est entière, sous le titre');
  t(cha.n >= 2 && cha.dernier === 'Autre', `« Autre » est le dernier rayon (${cha.dernier})`);
  t(cha.barre === 'none', 'pas de barre grise sous les rayons');
  await p.evaluate(() => closeSheet('ov-choixart'));

  // 4. « Quel article ? » défilé : le doigt ne touche que ce qu'on voit.
  await p.evaluate(() => { ouvrirStk(); }); await p.waitForTimeout(600);
  await p.evaluate(() => { const g = document.getElementById('agstk'); g.scrollTop = 140; _asstMode = true; _asstModeMaj(); });
  await p.waitForTimeout(1200);
  const doigt = await p.evaluate(() => {
    const rd = document.getElementById('asst-rond'), m = document.getElementById('asst-main');
    if (rd.style.display === 'none' || m.style.display === 'none') return 'caché';
    const r = rd.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return h && h.closest('#agstk .apcd') ? 'carte vue' : 'ailleurs : ' + (h ? (h.id || h.className) : 'rien') + ' @' + Math.round(r.top);
  });
  t(doigt === 'carte vue', `liste défilée : l'anneau entoure une carte qu'on voit (${doigt})`);
  await p.evaluate(() => { _asstMode = false; _asstModeMaj(); closeSheet('ov-stk'); });
  if (errs.length) t(false, 'erreur JS : ' + errs.join(' | '));
  await ctx.close();
}
await b.close(); s.close();
fin();
