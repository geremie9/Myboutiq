// t445 — LE STYLE « COMPTOIR » (25.15). Le patron, 13/12 : « quel style
// peut-on donner pour faciliter la fluidité ? », puis « oui, fais » :
//   · une couleur, un sens — le bouton qui valide une fenêtre était tantôt
//     vert (« Confirmer la vente »), tantôt noir à lettres jaunes (« Ajouter
//     au stock », « Enregistrer — prêt à vendre ») ;
//   · une réponse à chaque geste — rien ne disait « c'est pris » ailleurs
//     que dans le panier, en bas, qu'il fallait regarder.
// Les tuiles épurées en vente (pas de ✎ ni de « 📦 ? ») : c'était déjà le
// cas, verrou mis ; on le garde ici pour qu'il ne revienne pas.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t445');
const { s, port } = await serveur();
const b = await chromium.launch();
const VERT = 'rgb(0, 200, 83)';

function boutique() {
  const d = nouvelleBoutique();
  d.cfg.venteDeverrouillee = false; d.cfg.varStyle = 'carre';
  d.articles.push({ id: 21, nm: 'Huile', e: '', cat: 'Alimentation', px: 0, pa: 0, stk0: 0, al: 0, vr: [
    { id: 1, nm: 'Mayor', px: 1200, pa: 900, stk: 0, stk0: 70 }, { id: 2, nm: 'Huile coco', px: 600, pa: 400, stk: 0, stk0: 10 }] });
  return d;
}
const { ctx, p, errs } = await ouvrirCaisse(b, port, boutique(), { tactile: true });
await p.setViewportSize({ width: 360, height: 740 }); await p.waitForTimeout(1200);
// Les témoins : la vibration et le « tic » (un oscillateur créé).
await p.evaluate(() => {
  window.__vib = 0; navigator.vibrate = () => { window.__vib++; return true; };
  window.__tic = 0; const AC = window.AudioContext;
  window.AudioContext = function () { const c = new AC(); const o = c.createOscillator.bind(c); c.createOscillator = function () { window.__tic++; return o(); }; return c; };
  _ticCtx = null;
});

// ── Tuiles épurées en vente ──
const bruit = await p.evaluate(() => [...document.querySelectorAll('#pgrid .pcard')].filter(c => {
  const vis = sel => [...c.querySelectorAll(sel)].some(e => e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden');
  return vis('.pedit, .pcrayon, .p-crayon') || /📦\s*\?/.test(c.innerText);
}).length);
t(bruit === 0, `en vente, aucune tuile ne porte ✎ ni « 📦 ? » (${bruit})`);

// ── Une réponse à chaque geste ──
await p.locator('#pc-1').tap(); await p.waitForTimeout(120);
const vol = await p.evaluate(() => { const d = document.querySelector('.vol-plus'); return d ? d.textContent : null; });
t(vol === '+1', `un « +1 » part de la tuile touchée (${vol})`);
await p.waitForTimeout(600);
t(await p.evaluate(() => document.getElementById('cc').classList.contains('saute') && !document.querySelector('.vol-plus')), 'il arrive au panier : le compteur saute, le « +1 » disparaît');
t(await p.evaluate(() => window.__vib === 1 && window.__tic === 1), 'une vibration et un « tic », une seule fois par ajout');
// Une sorte de famille : même réponse, par le même chemin.
await p.evaluate(() => document.getElementById('pc-21').scrollIntoView({ block: 'center' })); await p.waitForTimeout(200);
await p.locator('#pc-21').tap(); await p.waitForTimeout(700);
await p.locator('.vinline .vtile').first().tap(); await p.waitForTimeout(150);
t(await p.evaluate(() => !!document.querySelector('.vol-plus')), 'une sorte touchée dans sa famille : le même « +1 »');
await p.waitForTimeout(600);
const vt = await p.evaluate(() => [window.__vib, window.__tic]);
  t(vt[0] >= 2 && vt[1] === 2, `et la vibration, et un seul tic (${vt})`);
await p.evaluate(() => { try { fermerVarInline(); } catch (e) {} }); await p.waitForTimeout(300);
// Retirer ne fait pas « +1 ».
await p.evaluate(() => { window.__vib = 0; const k = Object.keys(panier)[0]; panier[k]--; if (!panier[k]) delete panier[k]; updatePUI(1); }); await p.waitForTimeout(200);
t(await p.evaluate(() => !document.querySelector('.vol-plus') && window.__vib === 0), 'retirer un article ne fait ni « +1 » ni vibration');
// « Un interrupteur » : Réglages → « Son quand j'ajoute un article ».
await p.evaluate(() => { goSt(); const pn = document.getElementById('tog-son').closest('.set-pane'); const nom = pn ? pn.id.replace('pane-', '') : ''; const bt = [...document.querySelectorAll('.set-tab')].find(b => String(b.getAttribute('onclick') || '').indexOf("'" + nom + "'") >= 0); if (nom) setParamTab(nom, bt); }); await p.waitForTimeout(500);
t(await p.evaluate(() => document.getElementById('tog-son').classList.contains('on')), 'Réglages : l\'interrupteur du son est là, allumé');
await p.evaluate(() => document.getElementById('tog-son').scrollIntoView({ block: 'center' })); await p.waitForTimeout(200);
await p.locator('#tog-son').tap(); await p.waitForTimeout(300);
t(await p.evaluate(() => document.getElementById('tog-son').classList.contains('off') && localStorage.getItem('mb_son_touche') === '0'), 'une touche le coupe, retenu sur ce téléphone');
await p.evaluate(() => goBack()); await p.waitForTimeout(500);
await p.evaluate(() => { window.__tic = 0; window.__vib = 0; }); await p.locator('#pc-2').tap(); await p.waitForTimeout(500);
t(await p.evaluate(() => window.__tic === 0 && window.__vib >= 1), 'son coupé : la vibration reste, le tic se tait');

// ── Une couleur, un sens ──
await p.evaluate(() => { viderPanier(); ouvrirStk(DB.articles.find(a => a.id === 1)); }); await p.waitForTimeout(500);
const sv = await p.evaluate(() => { const b = document.getElementById('btn-save-stk'), c = getComputedStyle(b); return { bg: c.backgroundColor, fg: c.color }; });
t(sv.bg === VERT && sv.fg === 'rgb(255, 255, 255)', `« Ajouter au stock » est vert, comme « Encaisser » (${sv.bg})`);
const enc = await p.evaluate(() => getComputedStyle(document.getElementById('btn-enc')).backgroundColor);
t(enc === VERT, `« Encaisser » : la même couleur (${enc})`);
await p.evaluate(() => closeSheet('ov-stk'));
const fam = await p.evaluate(() => { ouvrirCompleterArticle(DB.articles.find(a => a.id === 21)); const b = [...document.querySelectorAll('#ov-completer .bnxt')].find(x => x.offsetParent); return b ? getComputedStyle(b).backgroundColor : null; });
t(fam === VERT, `« Enregistrer — prêt à vendre » aussi (${fam})`);
if (errs.length) t(false, 'erreur JS : ' + errs.join(' | '));
await ctx.close(); await b.close(); s.close();
fin();
