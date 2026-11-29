// t375 — LE REÇU PRO ET LE LOGO (24.59).
// Le patron, le 29/11/2026 : « Le reçu pro et le logo ».
// Avant : une liste de texte avec 🏪 devant le nom, aucun logo possible, et
// « WhatsApp » n'envoyait que du texte. On rejoue ici, sur la vraie caisse :
//  · le patron pose son logo LÀ OÙ IL LE VOIT MANQUER (le cadre « + Ton
//    logo » en haut du reçu), avec une vraie image choisie ;
//  · le reçu : logo, n° et heure, « 2 × 250 » sous la ligne, TOTAL, donné
//    et monnaie rendue, qui a servi ;
//  · l'impression garde le logo et laisse le cadre « + Ton logo » à l'écran ;
//  · « WhatsApp » envoie une IMAGE du reçu (ou le texte, si le téléphone ne
//    sait pas partager un fichier) ;
//  · le logo survit à une relecture du serveur, et un logo piégé ne passe pas.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre, nombre } from './caisse.mjs';
const { t, fin } = compteur('t375');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();
d.articles.push({ id: 31, nm: 'Pain', e: '🥖', cat: 'Alimentation', px: 250, pa: 150, stk0: 50, al: 0, vd: 0 });
const { ctx, p, errs } = await ouvrirCaisse(b, port, d);

// ── 1. Pas de logo : le patron voit le cadre « + Ton logo » en haut du reçu ──
await vendre(p, { lignes: [[31, 1]] });
const r1 = await p.evaluate(() => { afficherRecu(); const c = document.getElementById('recu-cont');
  return { aj: !!c.querySelector('#recu-logo-aj'), img: !!c.querySelector('img'), txt: c.innerText }; });
t(r1.aj && !r1.img, 'sans logo, le patron voit « + Ton logo » en haut de son reçu (là où il le voit manquer)');

// ── 2. Il touche le cadre, choisit une grande image : elle devient un petit logo ──
const png = await p.evaluate(() => { const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 600; const c = cv.getContext('2d');
  c.fillStyle = '#c0392b'; c.fillRect(0, 0, 1200, 600); c.fillStyle = '#fff'; c.font = 'bold 260px sans-serif'; c.fillText('EM', 300, 400);
  for (let i = 0; i < 4000; i++) { c.fillStyle = `hsl(${i % 360},70%,50%)`; c.fillRect((i * 37) % 1200, (i * 91) % 600, 6, 6); }
  return cv.toDataURL('image/png').split(',')[1]; });
const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#recu-logo-aj')]);
await fc.setFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
await p.waitForFunction(() => DB.cfg.logo, null, { timeout: 5000 });
const l2 = await p.evaluate(() => { const c = document.getElementById('recu-cont'), im = c.querySelector('img.recu-logo'), h = document.querySelector('#h-logo img');
  return { deb: DB.cfg.logo.slice(0, 23), long: DB.cfg.logo.length, t: DB.cfg.logoT, img: !!im, aj: !!c.querySelector('#recu-logo-aj'), tete: !!h,
    w: im ? im.naturalWidth : 0, sauve: JSON.parse(localStorage.getItem('myboutiq_v6') || '{}').cfg?.logo === DB.cfg.logo }; });
t(l2.deb === 'data:image/jpeg;base64,' && l2.long <= 30000 && l2.w > 0 && l2.w <= 200, `une image de 1 200 px devient un logo de ${l2.w} px, ${Math.round(l2.long / 1024)} Ko (toute la boutique repart au serveur : il doit rester léger)`);
t(l2.img && !l2.aj, 'le reçu ouvert montre le logo tout de suite, à la place du cadre');
t(l2.tete, 'l\'en-tête de la caisse montre le logo à la place des initiales');
t(l2.sauve && l2.t > 0, 'le logo est enregistré dans la boutique (et daté, pour la synchro)');

// ── 3. Le reçu pro d'une vraie vente : 2 pains et 1 article, 5 000 donnés ──
await vendre(p, { lignes: [[31, 2], [3, 1]], recu: 5000 });
const r3 = await p.evaluate(() => { afficherRecu(); const c = document.getElementById('recu-cont');
  return { txt: c.innerText, meta: (c.querySelector('.recu-meta') || {}).innerText || '', det: [...c.querySelectorAll('.recu-det')].map(x => x.textContent),
    noms: [...c.querySelectorAll('.recu-l .recu-rw span:first-child')].map(x => x.textContent), tot: (c.querySelector('.recu-tt') || {}).innerText || '', r: JSON.parse(JSON.stringify(dernierRecu)) }; });
t(/Reçu n° [A-Z0-9]+-\d{4}/.test(r3.meta) && /\d{2}:\d{2}/.test(r3.meta), `le n° et l'heure sur une ligne : « ${r3.meta.replace(/\s+/g, ' ')} »`);
t(r3.noms[0] === 'Pain' && r3.det.some(x => /^2 × 250/.test(x.replace(/\s/g, ' '))), `la ligne dit « Pain », et dessous « ${r3.det[0]} » (plus de « Pain ×2 » collé au nom)`);
const total = nombre(r3.tot);
t(total === r3.r.total && total > 500, `le TOTAL en grand : ${total} F`);
t(/Donné\s+5\s?000/.test(r3.txt) && new RegExp('Monnaie rendue\\s+' + String(5000 - total).replace(/\B(?=(\d{3})+(?!\d))/g, '\\s?')).test(r3.txt.replace(/[\u202f\u00a0]/g, ' ')), `ce que le client a donné (5 000) et la monnaie rendue (${5000 - total})`);
t(/Espèces/.test(r3.txt) && /myboutiq\.online/.test(r3.txt), 'le mode de paiement, et myboutiq.online discret en bas');

// ── 4. L'impression garde le logo, pas le cadre « + Ton logo » ──
const imp = async () => p.evaluate(() => new Promise(res => { let html = ''; const o = window.open;
  window.open = () => ({ document: { write: h => { html += h; }, close() {} }, print() {}, close() {}, closed: false });
  imprimerRecu(); window.open = o; setTimeout(() => res(html), 50); }));
let h4 = await imp();
t(/class="recu-logo"/.test(h4) && /grayscale/.test(h4), 'à l\'impression, le logo est là (en gris pour l\'imprimante thermique)');
const sansLogo = await p.evaluate(() => { const g = DB.cfg.logo; delete DB.cfg.logo; afficherRecu(); return g; });
h4 = await imp();
t(!/Ton logo/.test(h4) && !/recu-logo-aj/.test(h4), 'sans logo, le cadre « + Ton logo » reste à l\'écran : il n\'est jamais imprimé');
await p.evaluate(g => { DB.cfg.logo = g; afficherRecu(); }, sansLogo);

// ── 5. « WhatsApp » : le reçu en IMAGE ──
const img = await p.evaluate(async () => { let pris = null; const n0 = navigator.share, c0 = navigator.canShare;
  navigator.canShare = () => true; navigator.share = async (x) => { pris = x; };
  partagerRecu(); for (let i = 0; i < 50 && !pris; i++) await new Promise(r => setTimeout(r, 50));
  navigator.share = n0; navigator.canShare = c0;
  if (!pris) return null; const f = pris.files[0], bm = await createImageBitmap(f);
  // Le logo est-il dessiné en haut ? Le rouge du logo dans le premier quart.
  const cv = document.createElement('canvas'); cv.width = bm.width; cv.height = bm.height; const c = cv.getContext('2d'); c.drawImage(bm, 0, 0);
  const px = c.getImageData(0, 0, bm.width, Math.round(bm.height / 4)).data; let rouge = 0; for (let i = 0; i < px.length; i += 4) if (px[i] > 150 && px[i + 1] < 90 && px[i + 2] < 90) rouge++;
  return { type: f.type, nom: f.name, w: bm.width, h: bm.height, taille: f.size, rouge, texte: pris.text }; });
t(img && img.type === 'image/png' && img.w === 768 && img.h > img.w, `le partage reçoit une IMAGE du reçu : ${img && img.nom}, ${img && img.w}×${img && img.h} (un ticket de 58 mm, deux fois plus fin)`);
t(img && img.rouge > 500, `le logo est dessiné en haut de l'image (${img && img.rouge} points de son rouge)`);
t(img && /Ets Marie/.test(img.texte) && /reçu n°/.test(img.texte), `avec une phrase pour WhatsApp : « ${img && img.texte} »`);
const wa = await p.evaluate(() => { let u = ''; const o = window.open, c0 = navigator.canShare; navigator.canShare = undefined; window.open = x => { u = x; };
  partagerRecu(); window.open = o; navigator.canShare = c0; return decodeURIComponent(u); });
t(/^https:\/\/wa\.me\/\?text=/.test(wa) && /TOTAL/.test(wa), 'un téléphone qui ne sait pas partager un fichier envoie le texte, comme avant');

// ── 6. Le vendeur voit le logo mais ne le change pas ──
const v6 = await p.evaluate(() => { const r0 = role; role = 'vendeur'; window.__toasts = []; let ouvert = false; const ce = document.createElement.bind(document);
  document.createElement = (x) => { const e = ce(x); if (x === 'input') e.click = () => { ouvert = true; }; return e; };
  choisirLogo(); document.createElement = ce;
  afficherRecu(); const c = document.getElementById('recu-cont'), im = c.querySelector('img.recu-logo');
  const g = DB.cfg.logo; delete DB.cfg.logo; afficherRecu(); const ini = (c.querySelector('.recu-ini') || {}).textContent || '', aj = !!c.querySelector('#recu-logo-aj');
  DB.cfg.logo = g; role = r0; afficherRecu();
  return { ouvert, toast: window.__toasts.join(' '), img: !!im, clic: im ? im.getAttribute('onclick') : 'x', ini, aj }; });
t(!v6.ouvert && /patron/.test(v6.toast), 'un vendeur ne peut pas changer le logo');
t(v6.img && !v6.clic, 'le vendeur voit le logo sur le reçu, sans pouvoir le toucher');
t(v6.ini === 'M' && !v6.aj, `sans logo, le vendeur voit les initiales de la boutique (« ${v6.ini} »), pas le cadre « + Ton logo »`);

// ── 7. La synchro : le logo posé n'est pas effacé par une relecture du serveur ──
const s7 = await p.evaluate(() => { const distant = JSON.parse(JSON.stringify(DB)); delete distant.cfg.logo; delete distant.cfg.logoT;
  const m = mergeDB(distant, DB); const garde = m.cfg.logo === DB.cfg.logo;
  // L'autre sens : le patron l'a retiré sur un autre téléphone, plus tard.
  const d2 = JSON.parse(JSON.stringify(DB)); delete d2.cfg.logo; d2.cfg.logoT = Date.now() + 1000;
  const m2 = mergeDB(JSON.parse(JSON.stringify(DB)), d2);
  // Et un logo posé sur un autre téléphone arrive ici.
  const d3 = JSON.parse(JSON.stringify(DB)); const ici = JSON.parse(JSON.stringify(DB)); delete ici.cfg.logo; ici.cfg.logoT = 1;
  const m3 = mergeDB(d3, ici);
  return { garde, retire: !m2.cfg.logo, arrive: m3.cfg.logo === DB.cfg.logo }; });
t(s7.garde, 'une relecture du serveur (sans logo) arrivée avant l\'envoi ne l\'efface pas');
t(s7.retire && s7.arrive, 'le plus récent gagne : retiré sur un autre téléphone, il part ; posé ailleurs, il arrive');

// ── 8. Un logo piégé ne passe pas ──
const s8 = await p.evaluate(() => { const bon = DB.cfg.logo, res = {};
  const essais = { lien: 'https://evil.example/x.png', svg: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=', guillemet: 'data:image/png;base64,AAAA" onerror="window.__xss=1', lourd: 'data:image/jpeg;base64,' + 'A'.repeat(40000) };
  for (const k in essais) { const x = JSON.parse(JSON.stringify(DB)); x.cfg.logo = essais[k]; res[k] = !migrateDBData(x).cfg.logo; }
  DB.cfg.logo = essais.guillemet; afficherRecu(); majLogoEntete();
  res.img = !!document.querySelector('#recu-cont img'); res.xss = !!window.__xss;
  DB.cfg.logo = bon; afficherRecu(); majLogoEntete(); return res; });
t(s8.lien && s8.svg && s8.guillemet && s8.lourd, 'un lien, un SVG, un logo avec des guillemets, un logo trop lourd : retirés à la lecture de la boutique');
t(!s8.img && !s8.xss, 'même posé tel quel sans passer par la lecture, il ne s\'affiche pas et ne s\'exécute pas');

// ── 9. Réglages : la même chose, pour qui la cherche là ──
const s9 = await p.evaluate(() => { goSt(); return (document.getElementById('st-logo-s') || {}).textContent || ''; });
t(/Sur tes reçus/.test(s9), `Réglages a sa ligne « Logo du reçu » (« ${s9} »)`);
t(errs.length === 0, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
