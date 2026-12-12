// t442 — LE SITE ET L'APP NE CRIENT PLUS « FAIT PAR UNE IA » (25.12).
// Le patron, 12/12, une vidéo « 20 signes que ton site a été fait par une
// IA », puis : « le site et l'app doivent être concernés ». Mesuré sur notre
// page avant de toucher : une pastille au-dessus de chaque titre, des
// lettres serrées à −2,7 px, des ombres pleines décalées sur 14 cartes et
// boutons, un quadrillage de points derrière les téléphones, le cadre Figma
// « 390 × 844 » avec ses poignées, un point final sous deux titres, des
// flèches dans des pilules (dont une coupée au bord du papier). Dans l'app :
// des petits titres en MAJUSCULES espacées, à 9–11 px, et « 1 clients ».
// Ce banc recompte chaque signe sur la page rendue, au téléphone et au PC.
import { chromium, serveur, compteur, couperInternet } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t442');
const { s, port } = await serveur();
const b = await chromium.launch();

for (const w of [390, 1280]) {
  const ctx = await b.newContext({ viewport: { width: w, height: 860 }, locale: 'fr-FR', serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
  await couperInternet(p, port);
  await p.goto(`http://127.0.0.1:${port}/?site`); await p.waitForTimeout(1800);
  // Tout faire apparaître (les blocs entrent au défilement).
  await p.evaluate(() => document.querySelectorAll('#s-landing .rv').forEach(e => e.classList.add('vu')));
  const m = await p.evaluate(() => {
    const root = document.querySelector('#s-landing');
    const vis = e => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.display !== 'none' && c.visibility !== 'hidden'; };
    const all = [...root.querySelectorAll('*')].filter(e => vis(e) && !e.closest('[aria-hidden="true"]:not(.vt-scene)'));
    const cs = e => getComputedStyle(e);
    const nom = e => (e.id || String(e.className) || e.tagName).slice(0, 30);
    // Une ombre PLEINE décalée : décalage non nul, flou nul, pas « inset ».
    const ombrePleine = e => (cs(e).boxShadow || '').split(/,(?![^(]*\))/).some(o => {
      if (/inset/.test(o) || o.trim() === 'none') return false;
      const n = (o.replace(/rgba?\([^)]*\)/, '').match(/-?\d+(\.\d+)?px/g) || []).map(parseFloat);
      return n.length >= 3 && (n[0] !== 0 || n[1] !== 0) && n[2] === 0;
    });
    const pilule = e => { const c = cs(e), r = e.getBoundingClientRect(); return r.height < 44 && parseFloat(c.borderTopLeftRadius) >= r.height / 2 - 1 && c.backgroundColor !== 'rgba(0, 0, 0, 0)'; };
    const h = [...root.querySelectorAll('h1,h2,[role="heading"]')].filter(vis);
    const voix = [...root.querySelectorAll('.vt-voix')].map(v => { const a = v.getBoundingClientRect(), c = v.querySelector('cite').getBoundingClientRect(); return c.right <= a.right + 1 && c.left >= a.left - 1; });
    return {
      ombres: all.filter(ombrePleine).map(nom),
      etiqPilule: [...root.querySelectorAll('.vt-etiq,.vt-pastille,.vt-vendeur-p')].filter(vis).filter(pilule).map(nom),
      serre: h.filter(e => parseFloat(cs(e).letterSpacing) < -1).map(e => e.textContent.trim().slice(0, 30) + ' ' + cs(e).letterSpacing),
      point: h.map(e => [...e.querySelectorAll('.fr')].length ? e.querySelector('.fr').textContent : e.textContent).map(x => x.trim()).filter(x => /[^.]\.$/.test(x)),
      points: all.filter(e => /radial-gradient/.test(cs(e).backgroundImage) && /\d+px \d+px/.test(cs(e).backgroundSize)).map(nom),
      figma: [...root.querySelectorAll('.vt-cadre-nom,.vt-sel,.vt-curseur')].filter(vis).map(nom),
      texte390: /390\s*×\s*844/.test(root.innerText),
      fleches: [...root.querySelectorAll('.vt-voix cite')].filter(c => /→/.test(c.textContent)).length,
      citeDansPapier: voix,
      surtitres: [...root.querySelectorAll('.vt-etiq')].filter(vis).filter(e => { const n = e.nextElementSibling; return n && /H2/.test(n.tagName); }).length,
      titreLignes: (() => { const t = document.querySelector('#vt-titre'); return Math.round(t.getBoundingClientRect().height / parseFloat(cs(t).lineHeight === 'normal' ? cs(t).fontSize : cs(t).lineHeight)); })(),
      page: document.documentElement.scrollWidth,
    };
  });
  t(!m.ombres.length, `${w} px : aucune ombre pleine décalée${m.ombres.length ? ' — reste : ' + m.ombres.slice(0, 6).join(', ') : ''}`);
  t(!m.etiqPilule.length, `${w} px : plus de pastille au-dessus des titres${m.etiqPilule.length ? ' — ' + m.etiqPilule.join(', ') : ''}`);
  t(!m.surtitres, `${w} px : aucun surtitre qui répète le titre juste dessous (${m.surtitres})`);
  t(!m.serre.length, `${w} px : titres pas serrés sous −1 px${m.serre.length ? ' — ' + m.serre.join(' | ') : ''}`);
  t(!m.point.length, `${w} px : aucun titre ne finit par un point${m.point.length ? ' — ' + m.point.join(' | ') : ''}`);
  t(!m.points.length, `${w} px : plus de quadrillage de points${m.points.length ? ' — ' + m.points.join(', ') : ''}`);
  t(!m.figma.length && !m.texte390, `${w} px : plus de cadre Figma (nom « 390 × 844 », poignées, curseurs)${m.figma.length ? ' — ' + m.figma.join(', ') : ''}`);
  t(!m.fleches && m.citeDansPapier.length === 3 && m.citeDansPapier.every(Boolean), `${w} px : les 3 réponses aux commerçants, sans flèche, tiennent dans leur papier (${m.citeDansPapier})`);
  t(m.titreLignes <= 2 + (w === 390 ? 0 : 1), `${w} px : « Ta boutique dans ta poche » tient en ${m.titreLignes} lignes`);
  t(m.page <= w, `${w} px : la page ne glisse pas de côté (${m.page})`);
  if (errs.length) t(false, 'erreur JS : ' + errs.join(' | '));
  await ctx.close();
}

// L'APP — les petits titres, écrits comme on écrit, et lisibles.
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique());
  const maj = async () => p.evaluate(() => [...document.querySelectorAll('body *')].filter(e => {
    const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0) || r.top > innerHeight) return false;
    const txt = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
    return txt && getComputedStyle(e).textTransform === 'uppercase' && !e.closest('#s-landing');
  }).map(e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim().slice(0, 24)));
  await p.evaluate(() => navTo('stock')); await p.waitForTimeout(600);
  const st = await maj();
  const hDiv = await p.evaluate(() => { const e = document.querySelector('.scat-h'); return e ? { fs: parseFloat(getComputedStyle(e).fontSize), tt: getComputedStyle(e).textTransform } : null; });
  t(!st.length, `Stock : aucun petit titre en majuscules${st.length ? ' — ' + st.join(', ') : ''}`);
  t(hDiv && hDiv.tt === 'none' && hDiv.fs >= 12, `Stock : le rayon « Divers » écrit normalement, ${hDiv && hDiv.fs} px (était 10 px en capitales)`);
  await p.evaluate(() => navTo('clients')); await p.waitForTimeout(600);
  const cl = await maj();
  const txt = await p.evaluate(() => document.querySelector('.cli-tot').innerText);
  t(!cl.length, `Dettes : aucun petit titre en majuscules${cl.length ? ' — ' + cl.join(', ') : ''}`);
  t(/1 client\b/.test(txt) && !/1 clients/.test(txt), `Dettes : « 1 client », pas « 1 clients » (${txt.replace(/\s+/g, ' ').trim()})`);
  await p.evaluate(() => navTo('caisse')); await p.waitForTimeout(600);
  t(!(await maj()).length, 'Vendre : aucun petit titre en majuscules');
  // Ce qui reste en capitales EXPRÈS : l'enseigne du rayon sur l'étagère.
  const ens = await p.evaluate(() => { const e = document.createElement('div'); e.className = 'pfam-l'; document.body.appendChild(e); const v = getComputedStyle(e).textTransform; e.remove(); return v; });
  t(ens === 'uppercase', `l'enseigne du rayon sur l'étagère garde ses capitales (${ens})`);
  if (errs.length) t(false, 'erreur JS : ' + errs.join(' | '));
  await ctx.close();
}

await b.close(); s.close();
fin();
