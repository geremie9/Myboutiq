// t447 — 25.21 : « BEAUCOUP D'ESPACE AUTOUR DE L'ARTICLE N'EST PAS EXPLOITÉ. LES
// YEUX NE VOIENT PAS DIRECTEMENT LES ARTICLES, ON VOIT LES GROS ESPACES ENTRE LES
// ARTICLES » (le patron, 23/12, quatre captures : téléphone et ordinateur).
// On mesure la part de la case que la photo PEINTE occupe (pas sa boîte), pour
// une photo couchée, debout et carrée, du petit téléphone au grand écran.
// Et ce que la simulation de 204 commerçants a trouvé le même jour : deux
// bandeaux qui se posaient sur « Encaisser », et « maquereau » dans les Boissons.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t447');
const { s, port } = await serveur();
const b = await chromium.launch();
const pg = await b.newPage();
// Un fond qui n'est pas uni : la photo garde tout son cadre, comme celles prises au comptoir.
const photo = (l, h) => pg.evaluate(([l, h]) => { const c = document.createElement('canvas'); c.width = l; c.height = h; const x = c.getContext('2d'); for (let i = 0; i < l; i += 20) for (let j = 0; j < h; j += 20) { x.fillStyle = `hsl(${(i * 7 + j * 13) % 360},60%,45%)`; x.fillRect(i, j, 20, 20); } return c.toDataURL('image/jpeg', .7); }, [l, h]);
const couchee = await photo(400, 300), debout = await photo(300, 400), carree = await photo(300, 300);
await pg.close();
const A = (id, nm, px, img, x) => Object.assign({ id, nm, e: '📦', cat: 'Alimentation', px, pa: Math.round(px * .8), stk0: 50, al: 0, vd: 0, vr: [], img }, x || {});
const boutique = n => { const d = nouvelleBoutique(); d.cfg.facon = 'detail';
  d.articles = [A(1, 'Pain', 200, couchee), A(2, 'Jus', 250, debout), A(3, 'Riz', 500, carree), A(4, 'Kanwa', 200, ''),
    A(5, 'Huile', 900, '', { vr: [{ id: 1, nm: 'Mayor', px: 1200, pa: 900, stk0: 9, img: debout }, { id: 2, nm: 'Azur', px: 1000, pa: 700, stk0: 9, img: carree }] }),
    A(6, 'Coca', 300, debout, { vr: [{ id: 1, nm: '25 cl', px: 300, pa: 200, stk0: 9 }, { id: 2, nm: '75 cl', px: 600, pa: 400, stk0: 9 }] })];
  for (let i = 7; i <= n; i++) d.articles.push(A(i, 'Article ' + i, 100, [couchee, debout, carree][i % 3]));
  d.nextId = 500; return d; };
const mesure = p => p.evaluate(() => {
  const R = e => e.getBoundingClientRect();
  const un = id => { const c = document.getElementById('pc-' + id), im = c.querySelector('.pmedia img, .vtile>img'), med = c.querySelector('.pmedia') || c, r = R(im), cs = getComputedStyle(im);
    const pad = parseFloat(cs.paddingLeft) * 2, k = Math.min((r.width - pad) / im.naturalWidth, (r.height - pad) / im.naturalHeight), H = parseFloat(getComputedStyle(document.getElementById('pgrid')).getPropertyValue('--mh')) || 88;
    return { part: Math.round(100 * im.naturalWidth * k * im.naturalHeight * k / (R(c).width * H)), carte: Math.round(100 * r.width / R(c).width), entiere: cs.objectFit === 'contain', dedans: r.bottom <= R(med).bottom + 1 }; };
  const etiq = id => Math.round(R(document.querySelector('#pc-' + id + ' .ppr-ov, #pc-' + id + ' .vt-px')).top - R(document.getElementById('pc-' + id)).top);
  const svg = document.querySelector('#pc-4 .pmedia svg'), sp = getComputedStyle(svg);
  const cols = getComputedStyle(document.getElementById('pgrid')).gridTemplateColumns.split(' ').length;
  return { p: [1, 2, 3].map(un), etiq: [1, 2, 3, 4, 5, 6].map(etiq), dessin: Math.round(R(svg).height - parseFloat(sp.paddingTop) * 2), cols, large: Math.round(R(document.body).width), deborde: document.documentElement.scrollWidth > innerWidth + 1 };
});
for (const [nom, w, h, tactile] of [['petit téléphone', 320, 568, 1], ['téléphone', 360, 740, 1], ['grand téléphone', 412, 915, 1], ['tablette', 800, 1100, 1], ['ordinateur', 1366, 768, 0], ['grand écran', 1920, 1080, 0]]) {
  const { ctx, p, errs } = await ouvrirCaisse(b, port, boutique(20), { tactile: !!tactile });
  await p.setViewportSize({ width: w, height: h }); await p.evaluate(() => renderProd(DB.articles)); await p.waitForTimeout(900);
  const m = await mesure(p);
  t(m.p.every((x, i) => x.part >= [52, 45, 58][i] && x.carte >= 90 && x.entiere && x.dedans), `${nom} (${w} px) : la photo occupe ${m.p.map(x => x.part + ' %').join(' · ')} de sa case (couchée, debout, carrée), entière`);
  t(new Set(m.etiq).size === 1 || Math.max(...m.etiq) - Math.min(...m.etiq) <= 1, `… les prix restent sur la même ligne, familles comprises (${m.etiq.join(', ')} px)`);
  t(m.dessin >= 40 && !m.deborde && !errs.length, `… l'article sans photo a un dessin de ${m.dessin} px, rien ne déborde`);
  if (w === 360) t(m.cols === 3, '… toujours 3 articles par rangée');
  if (w === 1920) t(m.large >= 1500, `… l'app prend ${m.large} px sur 1 920 (avant : 1 200, le reste vide)`);
  await ctx.close();
}
// Plus de 60 articles : 4 par rangée, et la famille à la même hauteur.
{ const { ctx, p } = await ouvrirCaisse(b, port, boutique(80), { tactile: true });
  await p.setViewportSize({ width: 360, height: 740 }); await p.evaluate(() => renderProd(DB.articles)); await p.waitForTimeout(900);
  const m = await mesure(p);
  t(m.cols === 4 && m.p.every((x, i) => x.part >= [48, 38, 50][i]) && Math.max(...m.etiq) - Math.min(...m.etiq) <= 1, `80 articles : 4 par rangée, photo à ${m.p.map(x => x.part + ' %').join(' · ')}, prix alignés (${m.etiq.join(', ')} px)`);
  const f = await p.evaluate(() => { const c = document.getElementById('pc-6'), e = c.querySelector('.vt-fmt'), d = c.querySelector('.fam-band'); return e && d ? Math.round(e.getBoundingClientRect().left - d.getBoundingClientRect().right) : 99; });
  t(f >= 0, `« 25 cl » se lit en entier, à côté de la bande de la famille (${f} px)`);
  await ctx.close(); }

// ── « Encaisser » n'est jamais recouvert ──
{ const { ctx, p, errs } = await ouvrirCaisse(b, port, boutique(12), { tactile: true });
  for (const [w, h] of [[320, 568], [360, 640]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(200);
    const r = await p.evaluate(async () => { panier = {}; panier['1-0'] = 1; updatePUI(1); await new Promise(r => setTimeout(r, 500));
      const c = document.getElementById('conn-bar'); c.classList.remove('mini'); c.style.display = 'flex'; document.getElementById('conn-txt').textContent = 'Pas de liaison avec le serveur — toucher pour réessayer';
      const b = document.getElementById('btn-enc'), q = b.getBoundingClientRect(), sur = [.1, .5, .9].map(k => document.elementFromPoint(q.left + q.width * k, q.top + q.height / 2));
      return { libre: sur.every(e => e && b.contains(e)), vu: c.getBoundingClientRect().height > 10 }; });
    t(r.vu && r.libre, `${w} px : le bandeau « Pas de liaison » se pose au-dessus du panier, pas sur « Encaisser »`);
  }
  await p.evaluate(() => { document.getElementById('conn-bar').style.display = 'none'; viderPanier(); });
  // Une vraie vente, puis le client suivant dans la foulée.
  await p.evaluate(async () => { panier['1-0'] = 1; updatePUI(1); });
  const v = await p.evaluate(async () => { procederPmt(); await new Promise(r => setTimeout(r, 300)); selPmntVente('especes'); encaisser(); await new Promise(r => setTimeout(r, 400)); try { fermerSucces(); } catch (e) {} document.querySelectorAll('.ov.show').forEach(o => o.classList.remove('show')); await new Promise(r => setTimeout(r, 700));
    const c = document.getElementById('annul-chip'), avant = getComputedStyle(c).display !== 'none'; panier['2-0'] = 1; updatePUI(2); const tout = getComputedStyle(c).display !== 'none'; annulerDerniereVente(); await new Promise(r => setTimeout(r, 200));
    return { avant, tout, n: DB.ventes.length, annulee: !!DB.ventes[DB.ventes.length - 1].annulee, panier: JSON.stringify(panier) }; });
  t(v.avant && !v.tout, 'après une vente, « Annuler » est là ; dès l\'article du client suivant il s\'efface, sans attendre');
  t(v.n === 1 && !v.annulee && v.panier === '{"2-0":1}', `un doigt trop rapide n'annule plus la vente d'avant, payée, et ne remplace pas son panier (${v.panier})`);
  const c = await p.evaluate(() => Object.fromEntries(['Maquereau', 'Gâteau', 'Seau', 'Plateau', 'Pinceau', 'Peinture à eau', 'Poulet congelé', 'Eau minérale', 'Castel', 'Guinness', 'Vin rouge', 'Jus d\'orange', 'Savon Azur', 'Gel douche', 'Crème glacée', 'Chargeur'].map(n => [n, categorieDepuisNomProduit(n)])));
  t(['Maquereau', 'Gâteau', 'Seau', 'Plateau', 'Pinceau', 'Peinture à eau', 'Poulet congelé', 'Crème glacée'].every(n => c[n] !== 'Boissons' && c[n] !== 'Hygiène'), 'maquereau, gâteau, seau, poulet congelé : plus dans les Boissons ni l\'Hygiène');
  t(['Eau minérale', 'Castel', 'Guinness', 'Vin rouge', 'Jus d\'orange'].every(n => c[n] === 'Boissons') && c['Savon Azur'] === 'Ménage' && c['Gel douche'] === 'Hygiène' && c.Chargeur === 'Électronique', 'eau, bières, vin et jus dans les Boissons ; savon, gel, chargeur à leur place');
  t(!errs.length, 'aucune erreur JS' + errs.join(' | ')); await ctx.close(); }
await b.close(); s.close(); fin();
