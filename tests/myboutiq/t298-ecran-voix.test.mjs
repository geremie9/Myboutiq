// t298 — L'ÉCRAN D'ÉCOUTE ET L'ARRÊT TOUT SEUL (23.84).
// Le patron, le 20/11/2026, au pilote de la voix payante : « l'écran n'est
// pas vraiment adapté et c'est très lent ». Mesuré : le serveur répondait en
// 1,1 à 2,5 s, mais l'écoute attendait qu'il RETOUCHE le micro (ou 6 s), et
// un petit message seulement disait qu'on l'écoutait.
// Une fausse voix : un son d'une seconde, puis le silence.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre } from './caisse.mjs';
const { t, fin } = compteur('t298');
const { s, port } = await serveur();
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream'] });
const URL_VOIX = 'https://bbncilovxzkcvlxvoqtg.supabase.co/functions/v1/voix';
const d = nouvelleBoutique();
d.articles.push({ id: 40, nm: 'Mützig 65 cl', e: '🍺', cat: 'Boissons', px: 750, pa: 620, stk0: 24, al: 0, vd: 0 });
const { ctx, p, errs } = await ouvrirCaisse(b, port, d);
// 24.53 — la Mützig devient la plus vendue (par la vraie caisse) : l'exemple de l'écran la reprend.
await vendre(p, { lignes: [[40, 3]] });
let etats = 0, phrases = 0;
await p.route(URL_VOIX, async r => {
  const ct = r.request().headers()['content-type'] || '';
  if (ct.includes('application/json')) { etats++; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, reste: 36000 }) }); }
  phrases++;
  await new Promise(x => setTimeout(x, 700));   // le serveur réfléchit
  return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, texte: 'deux Mützig' }) });
});
// La fausse voix : 1 s de son, puis le silence.
await p.evaluate(() => {
  window._shopPin = '123456';
  navigator.mediaDevices.getUserMedia = async () => {
    const ac = new AudioContext(); await ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), dst = ac.createMediaStreamDestination();
    o.frequency.value = 300; g.gain.value = 0; o.connect(g); g.connect(dst); o.start();
    setTimeout(() => { g.gain.value = 0.6; }, 500); setTimeout(() => { g.gain.value = 0; }, 1500);
    return dst.stream;
  };
});
await p.evaluate(async () => { await voixProEtat(true); });
etats = 0;

// ── 1. L'écran d'écoute ──
await p.evaluate(() => { window.__t0 = Date.now(); window.__fin = 0; voiceSearch(); const o = setInterval(() => { if (!document.getElementById('vpro-ov') || !document.getElementById('vpro-ov').classList.contains('show')) { if (window.__vu) { window.__fin = Date.now(); clearInterval(o); } } else window.__vu = 1; }, 50); });
await p.waitForTimeout(700);
const e1 = await p.evaluate(() => { const o = document.getElementById('vpro-ov'), r = document.getElementById('vpro-rond').getBoundingClientRect();
  const bx = document.querySelector('#vpro-ov .vpro-boite').getBoundingClientRect(), grille = document.getElementById('pgrid').getBoundingClientRect();
  const mic = document.getElementById('mic-pouce').getBoundingClientRect();
  return { vu: o.classList.contains('show'), t: document.getElementById('vpro-t').textContent, s: document.getElementById('vpro-s').textContent, rond: Math.round(r.width),
    haut: Math.round(bx.height), part: (bx.width * bx.height) / (innerWidth * innerHeight), pres: bx.right <= mic.left && mic.left - bx.right <= 16 && Math.abs((bx.top + bx.bottom) / 2 - (mic.top + mic.bottom) / 2) <= 12, voile: getComputedStyle(o).backgroundColor, toucheGrille: document.elementFromPoint(innerWidth / 2, Math.min(grille.top + 60, innerHeight * 0.4)) !== null && !o.contains(document.elementFromPoint(innerWidth / 2, Math.min(grille.top + 60, innerHeight * 0.4))) }; });
t(e1.vu && e1.t === 'Je t\'écoute' && /Dis : « 2 Mützig et 1 (kg de )?\S+/.test(e1.s), `un écran d'écoute : « ${e1.t} » et la consigne avec SES articles, le plus vendu d'abord (« ${e1.s} »)`);
// ⚠️ 24.54 — « pourquoi ça occupe beaucoup d'espace ? » puis « une façon plus restreinte » :
// une pastille de la hauteur d'un doigt, à gauche du bouton « Parle », sans voile.
t(e1.haut >= 44 && e1.haut <= 60 && e1.part <= 0.08 && e1.pres, `une pastille (${e1.haut} px de haut, ${Math.round(e1.part * 100)} % de l'écran), collée au bouton « Parle »`);
t(/rgba\(0, 0, 0, 0\)|transparent/.test(e1.voile) && e1.toucheGrille, `pas de voile : les articles restent visibles et se touchent (${e1.voile})`);
const bat = await p.evaluate(async () => { await new Promise(r => setTimeout(r, 300)); return document.getElementById('vpro-rond').style.transform; });
t(/scale\(1\.\d*[1-9]/.test(bat), `le micro bat au rythme de la voix (${bat})`);

// ── 2. L'arrêt tout seul, le serveur réveillé pendant qu'il parle ──
await p.waitForFunction(() => window.__fin > 0, null, { timeout: 12000 }).catch(() => {});
const e2 = await p.evaluate(() => ({ duree: window.__fin - window.__t0, panier: panier['40-0'] || 0 }));
t(e2.panier === 2, `la phrase arrive dans le panier (${e2.panier} Mützig)`);
t(e2.duree > 0 && e2.duree < 4500, `il n'a rien retouché : l'écoute s'arrête toute seule après sa phrase — tout fini en ${(e2.duree / 1000).toFixed(1)} s (avant : 6 s d'attente, plus la réponse)`);
t(etats >= 1 && phrases === 1, `le serveur est réveillé pendant qu'il parle (${etats} petite question, puis la phrase)`);

// ── 3. Toucher la pastille arrête tout de suite ──
await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); window.__t1 = Date.now(); voiceSearch(); });
await p.waitForTimeout(400);
await p.locator('#vpro-ov .vpro-boite').click();
await p.waitForTimeout(150);
const e3 = await p.evaluate(() => ({ pense: document.getElementById('vpro-ov').classList.contains('pense'), t: document.getElementById('vpro-t').textContent }));
t(e3.pense && /réfléchis/.test(e3.t), `toucher la pastille : l'écoute s'arrête, elle dit « ${e3.t} »`);
await p.waitForFunction(() => !document.getElementById('vpro-ov').classList.contains('show'), null, { timeout: 8000 }).catch(() => {});
t(await p.evaluate(() => !document.getElementById('vpro-ov').classList.contains('show')), 'puis l\'écran se ferme sur le panier');
t(errs.length === 0, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
