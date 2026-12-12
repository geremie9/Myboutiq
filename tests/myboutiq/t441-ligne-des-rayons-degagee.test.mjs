// t441 — LA LIGNE DES RAYONS DÉGAGÉE (25.11).
// Capture du patron, 12/12/2026, téléphone de 360 px : « Vides » à gauche,
// « Montant libre » à droite, et entre les deux un rayon et demi — l'un
// coupé, l'autre effacé par le fondu, « Montant libre » posé dessus.
// « Réorganise cette partie pour une fluidité extrême et diminue la
// friction d'encombrement. » Mesuré avant : 126 px pour les rayons, un seul
// rayon entier visible. « Montant libre » monte à côté du micro.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t441');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();            // sa bière est consignée : « Vides » est là
const base = d.articles[0];
['Hygiène', 'Boissons', 'Épicerie', 'Autre'].forEach((c, i) => d.articles.push(Object.assign({}, base, { id: 60 + i, nm: 'Art ' + c, cat: c, vr: [] })));
const { ctx, p, errs } = await ouvrirCaisse(b, port, d, { tactile: true });
await p.setViewportSize({ width: 360, height: 760 }); await p.waitForTimeout(400);
await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); try { majBoutonVides(); } catch (e) {} renderProd(DB.articles); });
await p.waitForTimeout(500);
const m = await p.evaluate(() => {
  const R = e => e.getBoundingClientRect(), tc = document.getElementById('tabs-c'), rc = R(tc);
  const vides = document.getElementById('vides-chip'), ml = document.getElementById('btn-libre'), mic = document.getElementById('btn-mic'), inp = document.getElementById('src-c');
  // Un rayon « entier » : ses deux bords dans la zone, hors du fondu (26 px).
  const entiers = [...tc.querySelectorAll('.tpil')].filter(e => { const r = R(e); return r.left >= rc.left - 1 && r.right <= rc.right - 26; }).map(e => e.textContent.trim());
  const sup = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
  return { large: Math.round(rc.width), entiers, vides: getComputedStyle(vides).display !== 'none',
    mlLigne: ml.parentElement.classList.contains('sbar2'), mlH: Math.round(R(ml).height), micH: Math.round(R(mic).height),
    mlMilieu: Math.abs((R(ml).top + R(ml).height / 2) - (R(mic).top + R(mic).height / 2)), mlDroite: Math.round(R(ml).right),
    mlTxt: ml.textContent.trim(), inpL: Math.round(R(inp).width), surRayons: sup(R(ml), rc), page: document.documentElement.scrollWidth };
});
t(m.vides, 'la boutique a « Vides » (sa bière consignée), comme sur la capture');
t(m.large >= 230, `les rayons ont ${m.large} px (avant : 126)`);
t(m.entiers.length >= 2, `${m.entiers.length} rayons entiers visibles : ${m.entiers.join(', ')} (avant : 1)`);
t(m.mlLigne && m.mlMilieu < 3 && m.mlH === m.micH, `« Montant libre » est à côté du micro, même hauteur (${m.mlH} / ${m.micH} px)`);
t(!m.surRayons && m.mlDroite <= 346 && m.page <= 360, `il ne se pose plus sur les rayons, rien ne dépasse (bord droit ${m.mlDroite}, page ${m.page} px)`);
t(m.inpL >= 150, `le champ de recherche garde ${m.inpL} px (« Chercher un article » se lit)`);
t(m.mlTxt === 'Montant libre', `son nom reste « ${m.mlTxt} »`);
await p.locator('#btn-libre').tap(); await p.waitForTimeout(350);
t(await p.evaluate(() => document.getElementById('ov-libre').classList.contains('show')), 'une touche ouvre toujours sa feuille');
await p.evaluate(() => closeSheet('ov-libre')); await p.waitForTimeout(250);
// Un vendeur sans le droit de vendre ne le voit pas (applyRolePerms, inchangé).
const sansDroit = await p.evaluate(() => { const r0 = role; role = 'vendeur'; const h = hasPerm; hasPerm = () => false; applyRolePerms(true); const v = getComputedStyle(document.getElementById('btn-libre')).display; hasPerm = h; role = r0; applyRolePerms(true); return v; });
t(sansDroit === 'none', 'sans le droit de vendre, « Montant libre » reste caché');
t(errs.length === 0, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
