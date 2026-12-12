// t443 — UNE SORTE DE FAMILLE SE COMPORTE COMME UN ARTICLE SEUL (25.13).
// Le patron, 12/12, cinq captures de sa caisse, puis : « les articles qui
// sont en famille doivent se comporter à 100 % comme ceux en dehors ».
// Rejoué au banc avant la correction :
//   · riz touché → « ½ kg · 2 kg · Autre · sac » ; Diamaor touché →
//     « carton 14 000 » ; une sorte de SUCRE touchée dans sa famille → la
//     barre proposait ENCORE « carton 14 000 » (le Diamaor, sans nom) ;
//   · « 700 F » dans la famille, « 500 F/kg » dehors ; « dès 700 F » sur la
//     tuile de la famille ;
//   · en vente, Mayor portait « 📦 20 300 F » en barre sous le prix, Locale
//     « 📦 = 15 L » — dehors, un 📦 à côté du prix, rien sans prix ;
//   · le panier cachait le bas de la fenêtre de la famille ;
//   · « Vides » invisible laissait un trou à gauche de « Tout » ;
//   · « Parle » posé sur le prix d'une tuile ;
//   · deux dessins de carton (l'émoji 📦 sur la famille).
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t443');
const { s, port } = await serveur();
const b = await chromium.launch();

function boutique(verrou) {
  const d = nouvelleBoutique();
  d.cfg.varStyle = 'carre';
  if (verrou) d.cfg.venteDeverrouillee = false;
  d.articles.push(
    { id: 10, nm: 'Riz étuvé', e: '', cat: 'Alimentation', px: 500, pa: 400, stk0: 100, al: 0, vr: [], um: 'kg', umSac: 50, umCont: 'sac', pxGros: 10000 },
    { id: 11, nm: 'Sucre (kg)', e: '', cat: 'Alimentation', px: 0, pa: 0, stk0: 0, al: 0, vr: [
      { id: 1, nm: 'Sucre (kg)', px: 700, pa: 600, stk: 0, stk0: 100, umSac: 50, umCont: 'sac' },
      { id: 2, nm: 'Sucre en poudre', px: 800, pa: 650, stk: 0, stk0: 100, umSac: 50, umCont: 'sac' }] },
    { id: 12, nm: 'Huile', e: '', cat: 'Alimentation', px: 0, pa: 0, stk0: 0, al: 0, vr: [
      { id: 1, nm: 'Mayor', px: 1100, pa: 900, stk: 0, stk0: 400, umSac: 20, umCont: 'carton', pxGros: 20300 },
      { id: 2, nm: 'Locale', px: 900, pa: 700, stk: 0, stk0: 40, umSac: 15, umCont: 'bidon' },
      { id: 3, nm: 'Huile coco', px: 600, pa: 500, stk: 0, stk0: 40, umSac: 20, umCont: 'carton' },
      { id: 4, nm: 'Huile soja', px: 900, pa: 700, stk: 0, stk0: 40 },
      { id: 5, nm: 'Huile végétale', px: 800, pa: 600, stk: 0, stk0: 40, umSac: 20, umCont: 'carton' }] },
    { id: 13, nm: 'Diamaor', e: '', cat: 'Alimentation', px: 1350, pa: 1100, stk0: 60, al: 0, vr: [], umSac: 12, umCont: 'carton', pxGros: 14000 },
  );
  return d;
}
const barres = p => p.evaluate(() => [...document.querySelectorAll('#fbil button')].filter(e => e.offsetParent).map(e => e.innerText.replace(/\s+/g, ' ').trim()));
// Une touche du doigt ; si quelque chose flotte par-dessus (l'ancienne barre
// du carton couvrait la tuile du sucre), le clic part quand même, pour que le
// banc dise ce qui ne va pas au lieu de s'arrêter.
async function taper(loc) {
  try { await loc.tap({ timeout: 2500 }); } catch (e) { try { await loc.evaluate(el => el.click()); } catch (x) {} }
}
async function toucher(p, id) {
  await p.evaluate(i => document.getElementById('pc-' + i).scrollIntoView({ block: 'center' }), id);
  await p.waitForTimeout(250); await taper(p.locator('#pc-' + id)); await p.waitForTimeout(650);
}
async function fermerFamille(p) { await p.evaluate(() => { try { fermerVarInline(); } catch (e) {} }); await p.waitForTimeout(300); }

// ── EN VENTE (« Bloqué »), comme sur ses captures ──
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, boutique(true), { tactile: true });
  await p.setViewportSize({ width: 360, height: 740 }); await p.waitForTimeout(1200);

  // 1. La barre suit la sorte touchée dans sa famille, comme une tuile seule.
  await toucher(p, 13);
  const bD = await barres(p);
  t(bD.some(x => /carton/.test(x)), `Diamaor seul : la barre propose son carton (${bD.join(' · ')})`);
  t(await p.evaluate(() => { const o = document.querySelector('#fbil .qct-o'); return !!o && (!!o.querySelector('.qct-im') || /Diamaor/.test(o.innerText)); }),
    'la barre du carton dit DE QUOI : la photo de l\'article, ou son nom');
  await toucher(p, 11);
  await taper(p.locator('.vinline .vtile', { hasText: 'Sucre (kg)' }).first()); await p.waitForTimeout(700);
  const bS = await barres(p);
  t(bS.some(x => /½\s*kg/.test(x)) && !bS.some(x => /carton/.test(x)),
    `une sorte de sucre touchée dans sa famille : « ½ kg · 2 kg · Autre », plus le carton du Diamaor (${bS.join(' · ')})`);
  await taper(p.locator('#fbil button', { hasText: '2 kg' }).first()); await p.waitForTimeout(600);
  t(await p.evaluate(() => panier['11-1']) === 2 && await p.evaluate(() => panier['13-0']) === 1,
    `« 2 kg » pèse le SUCRE (${await p.evaluate(() => JSON.stringify(panier))}), le Diamaor ne bouge pas`);

  // 2. Le prix au kilo, dedans et sur la tuile de la famille.
  const fam = await p.evaluate(() => document.querySelector('#pc-11 .ppr-ov').innerText.replace(/\s+/g, ''));
  t(/700F\/kg/.test(fam), `la tuile de la famille : « ${fam} » (était « dès 700F »)`);
  await toucher(p, 11);
  const vts = await p.evaluate(() => [...document.querySelectorAll('.vinline .vtile .vt-px')].map(e => e.innerText.replace(/\s+/g, '')));
  t(vts.length === 2 && vts.every(x => /F\/kg$/.test(x)), `dans la famille : ${vts.join(' · ')} (était « 700F », « 800F »)`);
  await fermerFamille(p);

  // 3. Le carton d'une sorte, comme celui d'un article seul.
  await toucher(p, 12);
  const hu = await p.evaluate(() => [...document.querySelectorAll('.vinline .vtile')].map(e => ({
    nm: e.querySelector('.vt-nm').textContent, pgv: !!e.querySelector('.vt-px .pgv'),
    barre: [...e.querySelectorAll('.vt-gros:not(.vt-pgv)')].some(g => getComputedStyle(g).display !== 'none') })));
  const mayor = hu.find(x => x.nm === 'Mayor'), locale = hu.find(x => x.nm === 'Locale');
  t(mayor && mayor.pgv && !mayor.barre, `Mayor : le 📦 à côté du prix, comme le Diamaor dehors (${JSON.stringify(mayor)})`);
  t(locale && !locale.pgv && !locale.barre, `Locale, sans prix de bidon : rien, comme dehors (était « 📦 = 15 L ») (${JSON.stringify(locale)})`);
  const avant = await p.evaluate(() => panier['12-1'] || 0);
  await taper(p.locator('.vinline .vtile', { hasText: 'Mayor' }).first().locator('.pgv')); await p.waitForTimeout(700);
  const apres = await p.evaluate(() => panier['12-1'] || 0);
  t(apres - avant === 20, `une touche sur le 📦 de Mayor vend un carton de 20 (${avant} → ${apres})`);

  // 4. Le panier ne cache plus le bas de la fenêtre.
  // Deux places de la carte « Huile » : en haut de l'écran (sa capture : la
  // fenêtre posée dessous finissait dans le panier) et à moitié cachée sous
  // le panier (la fenêtre posée au-dessus descendait encore dessous).
  for (const [lieu, y] of [['carte en haut', 200], ['carte sous le panier', 700]]) {
    await fermerFamille(p);
    await p.evaluate(y => {
      const c = document.getElementById('pc-12'); c.scrollIntoView({ block: 'start' });
      const d = c.getBoundingClientRect().bottom - y;
      for (let a = c.parentElement; a; a = a.parentElement)
        if (a.scrollHeight > a.clientHeight + 5 && /auto|scroll/.test(getComputedStyle(a).overflowY)) { a.scrollTop += d; return; }
      window.scrollBy(0, d);
    }, y);
    await p.waitForTimeout(300); await p.locator('#pc-12').evaluate(e => e.click()); await p.waitForTimeout(650);
    const geo = await p.evaluate(() => {
      const v = document.querySelector('.vinline'), c = document.getElementById('fcart');
      if (!v) return { rien: 1 };
      const vr = v.getBoundingClientRect(), cr = document.getElementById('pc-12').getBoundingClientRect();
      return { bas: Math.round(vr.bottom), panier: Math.round(c.getBoundingClientRect().top), carte: Math.round(cr.bottom), defile: v.scrollHeight > v.clientHeight + 1 };
    });
    t(!geo.rien && geo.bas <= geo.panier, `${lieu} (${geo.carte}) : la fenêtre « Huile » (5 sortes) s'arrête au-dessus du panier — ${geo.bas} ≤ ${geo.panier}${geo.defile ? ', elle défile' : ''}`);
  }
  await fermerFamille(p);

  // 5. « Vides » pâli, sans trou ; les rayons commencent à gauche.
  const vd = await p.evaluate(() => {
    const v = document.querySelector('.vidc'), c = getComputedStyle(v), tout = document.querySelector('#tabs-c .tpil, #tabs-c button');
    return { vis: c.visibility, op: Number(c.opacity), disp: c.display, gTout: Math.round(tout.getBoundingClientRect().left), dV: Math.round(v.getBoundingClientRect().right) };
  });
  t(vd.disp !== 'none' && vd.vis === 'visible' && vd.op < 0.6, `panier plein, « Vides » reste là, pâli (opacité ${vd.op}) — plus un trou invisible`);
  t(vd.gTout - vd.dV < 20, `« Tout » suit « Vides » sans trou (${vd.dV} → ${vd.gTout})`);

  // 6. « Parle » dans la barre du panier, sur aucun prix.
  const mic = await p.evaluate(() => {
    const m = document.getElementById('mic-pouce').getBoundingClientRect(), pill = document.querySelector('#fcart .cpill').getBoundingClientRect(),
      enc = document.getElementById('btn-enc').getBoundingClientRect(), tot = document.getElementById('ctot').getBoundingClientRect();
    const prix = [...document.querySelectorAll('#pgrid .ppr-ov')].map(e => e.getBoundingClientRect()).filter(r => r.bottom > 0 && r.top < innerHeight);
    // Un prix compte s'il est sous le rond ET qu'il serait visible sans lui :
    // ce que la barre du panier recouvre déjà ne se lit pas de toute façon.
    const fc = document.getElementById('fcart').getBoundingClientRect();
    const couvre = prix.filter(r => !(r.right < m.left || r.left > m.right || r.bottom < m.top || r.top > m.bottom) && Math.max(r.top, m.top) < fc.top).length;
    return { dans: m.top >= pill.top - 2 && m.bottom <= pill.bottom + 2, avantEnc: m.right <= enc.left, apresTot: m.left >= tot.right, couvre };
  });
  t(mic.dans && mic.avantEnc && mic.apresTot, `« Parle » rangé dans la barre du panier, entre le total et « Encaisser » (${JSON.stringify(mic)})`);
  t(mic.couvre === 0, `« Parle » ne couvre aucun prix (${mic.couvre})`);

  // 7. Un seul dessin de carton : plus d'émoji sur la tuile d'une famille.
  const em = await p.evaluate(() => [...document.querySelectorAll('#pgrid .pcard .ppr-ov')].map(e => getComputedStyle(e, '::after').content).filter(c => /📦/.test(c)).length);
  t(em === 0, `aucune tuile ne dessine plus le carton en émoji 📦 (${em})`);
  if (errs.length) t(false, 'erreur JS : ' + errs.join(' | '));
  await ctx.close();
}

// ── En « Modifier » : la puce reste sous le prix (24.17) et dit ce que dit
// la barre de dehors (t238) ; le micro rentre à sa place, panier vide ──
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, boutique(false), { tactile: true });
  await p.setViewportSize({ width: 360, height: 740 }); await p.waitForTimeout(1200);
  await toucher(p, 12);
  const pu = await p.evaluate(() => [...document.querySelectorAll('.vinline .vtile')].map(e => { const g = e.querySelector('.vt-gros'); return { nm: e.querySelector('.vt-nm').textContent, puce: g ? g.innerText.replace(/\s+/g, ' ').trim() : '' }; }));
  const lo = pu.find(x => x.nm === 'Locale'), ma = pu.find(x => x.nm === 'Mayor');
  t(lo && /15/.test(lo.puce) && /prix \?/.test(lo.puce), `Locale en « Modifier » : sa puce dit le bidon et qu'il n'a pas de prix, pour qu'il le pose — « ${lo && lo.puce} »`);
  t(ma && /20\s?300/.test(ma.puce), `Mayor : son prix de carton (« ${ma && ma.puce} »)`);
  await fermerFamille(p);
  const mv = await p.evaluate(() => document.getElementById('mic-pouce').classList.contains('dans-panier'));
  t(!mv, 'panier vide : « Parle » reprend sa place habituelle');
  if (errs.length) t(false, 'erreur JS : ' + errs.join(' | '));
  await ctx.close();
}
await b.close(); s.close();
fin();
