// t437 — 25.08 : « IL N'Y A PAS DE PROFESSIONNALISME DANS LE DESIGN,
// L'EMPLACEMENT » (le patron, 11/12, deux captures de sa caisse).
// Mesuré sur ses captures : trois façons de montrer un article côte à côte
// (photo détourée posée nue, photo à fond encadrée de blanc, paquet dessiné),
// des boutons de rayons de quatre formes, « + » qui montait de 20 px sur les
// prix, le total du jour posé au milieu de l'icône « Ma journée ».
// Le banc mesure la cohérence : une seule carte, une seule forme de bouton.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t437');
const { s, port } = await serveur();
const b = await chromium.launch();

const d = nouvelleBoutique(); d.cfg.venteDeverrouillee = false; d.cfg.facon = 'detail';
const base = d.articles[1];
const A = (id, nm, px, img, x = {}) => Object.assign({}, base, { id, nm, px, pa: Math.round(px * .8), img, vr: [], consigne: 0, umSac: null, umCont: null, pxGros: null }, x);
d.articles = [
  A(20, 'Huile', 600, '/photos-off/commun-huile.jpg', { vr: [{ id: 21, nm: 'Mayor', px: 1300, pa: 1000, stk: 5, stk0: 5, img: '/photos-off/huile-mayor-1l.jpg' }, { id: 22, nm: 'Oleo', px: 1200, pa: 900, stk: 5, stk0: 5, img: '/photos-off/huile-oleo.jpg' }] }),
  A(23, 'Diamaor', 1350, '/photos-off/huile-diamaor-1l.jpg', { umSac: 12, umCont: 'carton', pxGros: 15600 }),
  A(24, 'Agrafeuse', 40, null, { cat: 'Autre' }),
  A(25, 'Bière locale', 600, '/photos-off/commun-biere.jpg', { cat: 'Boissons' }),
  A(26, 'Bougie', 200, '/photos-off/commun-bougie.jpg', { cat: 'Ménage' }),
  A(27, 'Cube Maggi', 20, '/photos-off/cube-maggi.jpg'),
];
const { ctx, p, errs } = await ouvrirCaisse(b, port, d, { tactile: true });
await p.setViewportSize({ width: 412, height: 915 });
await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); try { initTabs(); } catch (e) {} renderProd(DB.articles); });
await p.waitForTimeout(1200);
// Une photo détourée et une photo « à fond » (encadrée), comme sur son téléphone.
await p.evaluate(() => { const i = document.querySelector('#pc-25 .pmedia img'); i.classList.add('dt'); document.querySelector('#pc-26 .pmedia').classList.add('dtc'); });
await p.waitForTimeout(200);

const m = await p.evaluate(() => {
  const R = e => e.getBoundingClientRect();
  const carte = id => { const c = document.getElementById('pc-' + id), e = c.querySelector('.pmedia img') || c.querySelector('.vtile>img') || c.querySelector('.pmedia svg'), cs = getComputedStyle(e), r = R(e);
    return { w: Math.round(r.width), h: Math.round(r.height), fond: cs.backgroundColor, rayon: parseFloat(cs.borderTopLeftRadius), ombre: cs.boxShadow !== 'none' }; };
  const etiq = id => Math.round(R(document.querySelector('#pc-' + id + ' .ppr-ov, #pc-' + id + ' .vt-px')).top - R(document.getElementById('pc-' + id)).top);   // depuis le haut de SA tuile
  // 25.11 — « Montant libre » est monté dans la ligne de recherche : il a la forme du champ et du micro (vérifié par t441).
  const chips = [...document.querySelectorAll('#s-caisse .tpil')].filter(e => R(e).width > 0).map(e => ({ h: Math.round(R(e).height), r: parseFloat(getComputedStyle(e).borderTopLeftRadius) }));
  const nav = document.querySelector('.bnav').getBoundingClientRect(), plus = document.querySelector('.nadd i').getBoundingClientRect();
  return { c: [20, 23, 24, 25, 26, 27].map(id => Object.assign({ id }, carte(id))), e: [20, 23, 24, 25, 26, 27].map(etiq), chips, monte: Math.round(nav.top - plus.top) };
});
const ref = m.c[1];
// La famille porte la bande de ses autres sortes à gauche (24.10) : sa carte commence après la bande —
// même hauteur, même blanc, même ombre ; seule sa largeur cède la place à la bande.
t(m.c.slice(1).every(x => Math.abs(x.w - ref.w) <= 1) && m.c.every(x => Math.abs(x.h - ref.h) <= 1) && m.c[0].w >= 70, `chaque article dans une carte de même taille : ${m.c.map(x => x.w + '×' + x.h).join(' · ')} (famille à bande, photo, sans photo, détourée, à fond)`);
t(m.c.every(x => x.fond === 'rgb(255, 255, 255)' && x.rayon >= 8 && x.ombre), 'toutes blanches, coins arrondis, même ombre (avant : nue sur la planche, ou encadrée, ou paquet dessiné)');
t(new Set(m.e).size === 1, `les étiquettes de prix sont à la même hauteur dans chaque tuile, famille comprise (${m.e.join(', ')} px)`);
t(m.chips.length >= 3 && m.chips.every(x => x.h === m.chips[0].h && x.r === m.chips[0].r), `les boutons de rayons ont tous la même forme (${m.chips.map(x => x.h + 'px/r' + x.r).join(' · ')})`);
const nav = await p.evaluate(() => {
  const items = [...document.querySelector('#s-caisse .bnav, .bnav').querySelectorAll('.ni, .nadd')].filter(e => e.getBoundingClientRect().width > 0);
  const nom = e => e.querySelector('.nl') || e;
  return { fonds: items.filter(e => e.classList.contains('ni') && !e.classList.contains('on')).map(e => getComputedStyle(e.querySelector('.ne')).backgroundColor),
    bas: items.map(e => { if (e.classList.contains('nadd')) return Math.round(e.getBoundingClientRect().bottom - parseFloat(getComputedStyle(e).paddingBottom)); return Math.round(nom(e).getBoundingClientRect().bottom); }) };
});
t(nav.fonds.every(c => c === 'rgba(0, 0, 0, 0)'), `au repos, plus de pastille de couleur : seul le lieu où l'on est s'allume (${nav.fonds.join(' · ')})`);
t(Math.max(...nav.bas) - Math.min(...nav.bas) <= 3, `les cinq noms du bas sur la même ligne, « Ajouter » compris (${nav.bas.join(', ')} px)`);
t(m.monte <= 14, `« + » ne monte plus que de ${m.monte} px au-dessus de la barre (avant : 20 px sur les prix)`);

// Le total du jour : une petite pastille dans le coin, l'icône reste visible
await p.evaluate(() => { const n = document.querySelector('.bnav .ni[onclick*="rapports"] .ne'); if (n && !n.querySelector('.nnum')) { const i = document.createElement('i'); i.className = 'nnum vert'; i.textContent = '22 450'; n.appendChild(i); } });
const bad = await p.evaluate(() => { const ne = document.querySelector('.bnav .ni[onclick*="rapports"] .ne'), n = ne.querySelector('.nnum'), g = ne.querySelector('svg').getBoundingClientRect(), r = n.getBoundingClientRect();
  return { sur: Math.round(r.bottom - g.top), h: Math.round(r.height) }; });
t(bad.sur <= 1 && bad.h <= 17, `le total du jour se pose AU-DESSUS du dessin de « Ma journée », plus dessus (${bad.sur} px sur le dessin, pastille de ${bad.h} px ; avant : 10 px)`);
t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
