// t395 — 24.91 : LA PAGE LÉGÈRE DU SITE, ET LE VENDEUR WHATSAPP EXPLIQUÉ.
// Le patron, le 04/12 : « Go » (la page légère proposée au diagnostic), et
// « explique explicitement l'agent WhatsApp… le marketing se base à 70 %
// sur cet agent qui travaille pour nous ».
//  · Un nouveau visiteur arrivé sur « / » part sur /accueil (≈10 Ko
//    compressés au lieu des 960 Ko de la caisse). Jamais un habitué, jamais
//    « ?site », jamais une invitation.
//  · /accueil explique le vendeur WhatsApp tel que le code le fait (prix
//    plancher, dette du seul client qui écrit, capture ≠ paiement, le
//    patron reprend la main) et dit où on en est : pilote en janvier 2027 (25.08 : avancé de février).
//  · Ses boutons ouvrent la bonne porte de la caisse (?entrer=…).
// 25.19 — LA CAISSE D'ABORD (le patron, 14/12/2026, après la revue du site
// en visiteur : « Tu vas corriger tous ces points, et en plus le fondateur
// devrait être visible pour la confiance »). La page ouvre sur la caisse,
// montre les prix et l'offre fondateurs, garde le vendeur WhatsApp en
// « bientôt » avec son numéro en grand, et dit qui est derrière.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { chromium, serveur, compteur, RACINE } from './lib.mjs';
const { t, fin } = compteur('t395');
const { s, port } = await serveur();
const B = `http://127.0.0.1:${port}`;
const b = await chromium.launch();
const ACC = fs.readFileSync(path.join(RACINE, 'accueil.html'), 'utf8');
const HTML = fs.readFileSync(path.join(RACINE, 'index.html'), 'utf8');

// ── 1) LÉGÈRE, ET HONNÊTE ───────────────────────────────────────────────
const ko = Math.round(zlib.gzipSync(ACC).length / 1024), koCaisse = Math.round(zlib.gzipSync(HTML).length / 1024);
t(ko <= 20 && koCaisse / ko > 20, `/accueil : ${ko} Ko compressés, contre ${koCaisse} Ko pour la caisse (×${Math.round(koCaisse / ko)})`);
const srcs = [...ACC.matchAll(/<script[^>]+src="([^"]+)"/gi)].map(m => m[1]);
t(srcs.length === 1 && srcs[0] === '/_vercel/insights/script.js' && /<script defer src="\/_vercel\/insights/.test(ACC), `un seul script téléchargé, la mesure des visites, en différé : la page vit sans lui (${srcs.join(', ')})`);
const txt = ACC.replace(/<[^>]+>/g, ' ');
t(/Bientôt · pilote : janvier 2027/.test(txt) && /attend la validation de Meta/.test(txt), 'elle dit où en est le vendeur WhatsApp : bientôt, pilote en janvier 2027, WhatsApp attend Meta');
t(/jamais sous ton prix d'achat/.test(txt) && /capture d'écran n'est jamais un paiement/.test(txt) && /il se tait/.test(txt),
  'les trois garanties dites sont celles du code (plancher, capture, le patron reprend la main)');
// 24.92 — le patron : « trop de choses sur le site ; mon numéro WhatsApp en gros caractères ».
t((ACC.match(/href="https:\/\/wa\.me\/237689335389/g) || []).length >= 2 && (txt.match(/\+237 689 335 389/g) || []).length >= 2, 'son numéro WhatsApp, cliquable, en haut ET en bas de la page');
// 25.19 — l'ordre de la page : la caisse, les prix, le vendeur WhatsApp, le fondateur.
const ordre = ['id="haut"', 'id="caisse"', 'id="prix"', 'id="vendeur"', 'id="qui"'].map(x => ACC.indexOf(x));
t(ordre.every((v, i) => v > 0 && (i === 0 || v > ordre[i - 1])), 'dans l\'ordre : la caisse, ce qu\'elle fait, les prix, le vendeur WhatsApp, qui est derrière');
t(/La caisse de ta boutique/.test(txt) && /Ouvrir ma caisse — gratuit/.test(txt), 'le titre parle de la caisse, qu\'on peut ouvrir aujourd\'hui');
t(/3 000 F/.test(txt) && /5 000 F/.test(txt) && /Offre fondateurs, jusqu'au 31 décembre 2026/.test(txt) && /2 000 F par mois à vie/.test(txt), 'les prix et l\'offre fondateurs, avec sa date de fin');
const vit = HTML.replace(/<[^>]+>/g, ' ');
t(/3 000 F\/mois/.test(vit) && /5 000 F\/mois/.test(vit) && /31 décembre 2026/.test(vit), 'les mêmes prix que la vitrine complète (#v-prix)');
t(/Kodji Geremie/.test(txt) && /Ngong, Nord, Cameroun/.test(txt) && /src="\/fondateur\.jpg"/.test(ACC) && fs.existsSync(path.join(RACINE, 'fondateur.jpg')), 'le fondateur visible : nom, ville, photo');
t(/nom:'Kodji Geremie'/.test(HTML) && /photo:'\/fondateur\.jpg'/.test(HTML), 'et le même dans « Qui l\'a faite » de la vitrine complète');
t(/href="\/conditions"/.test(ACC) && fs.existsSync(path.join(RACINE, 'conditions.html')), 'les conditions d\'utilisation existent et sont liées');
t(!/MyVendeur/.test(txt), 'le nom « MyVendeur » n\'est pas affiché (la marque attend la vérification OAPI)');
t(/rel="canonical" href="https:\/\/myboutiq\.online\/accueil"/.test(ACC) && /"telephone": "\+237689335389"/.test(ACC), 'adresse officielle, et le numéro de contact donné à Google');
t(/"source": "\/accueil",\s*"destination": "\/accueil\.html"/.test(fs.readFileSync(path.join(RACINE, 'vercel.json'), 'utf8')), 'Vercel sert /accueil');
t(/<loc>https:\/\/myboutiq\.online\/accueil<\/loc>/.test(fs.readFileSync(path.join(RACINE, 'sitemap.xml'), 'utf8')), 'le plan du site pointe vers /accueil');

// ── 2) QUI VA OÙ ────────────────────────────────────────────────────────
async function ouvrir(chemin, { connu = false, locale = 'fr-FR', referer = null } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 140)));
  await p.route('**', r => r.request().url().includes('127.0.0.1') ? r.continue() : r.abort());
  if (connu) {
    await p.goto(B + '/politique-confidentialite.html');
    await p.evaluate(() => { localStorage.setItem('myboutiq_v6', JSON.stringify({ cfg: { nom: 'Chez Awa', code: 'AWAA0001', lang: 'fr' }, articles: [], ventes: [], clients: [] }));
      localStorage.setItem('myboutiq_entree', JSON.stringify({ role: 'patron', code: 'AWAA0001', nom: 'Chez Awa' })); });
  }
  await p.goto(B + chemin, referer ? { referer } : {});
  await p.waitForTimeout(2600);
  const r = await p.evaluate(() => ({ u: location.pathname + location.search, ecran: (document.querySelector('.scr.on') || {}).id || '' }));
  return { ctx, p, r, errs };
}
{
  const a = await ouvrir('/');
  t(a.r.u === '/accueil', `un nouveau visiteur sur « / » : la page légère (${a.r.u})`);
  const cta = await a.p.evaluate(() => { const r = document.querySelector('.hero a.cta').getBoundingClientRect(); return { bas: Math.round(r.bottom), h: innerHeight }; });
  t(cta.bas <= cta.h, `sur un téléphone, « Ouvrir ma caisse — gratuit » est visible sans défiler (bas ${cta.bas} / ${cta.h})`);
  const nm = await a.p.evaluate(() => { const e = document.querySelector('#numero b'); e.scrollIntoView(); return { taille: parseFloat(getComputedStyle(e).fontSize), txt: e.textContent }; });
  t(nm.taille >= 26, `le numéro du vendeur WhatsApp (${nm.txt}) reste en grand : ${nm.taille}px`);
  t(a.errs.length === 0, 'aucune erreur JavaScript sur /accueil' + (a.errs.length ? ' : ' + a.errs.join(' | ') : ''));
  await a.ctx.close();
  const c = await ouvrir('/', { connu: true });
  t(c.r.u === '/' && c.r.ecran === 's-login', `un habitué qui tape l'adresse : sa porte, sans détour (${c.r.u}, ${c.r.ecran})`);
  await c.ctx.close();
  const g = await ouvrir('/', { connu: true, referer: 'https://www.google.com/' });
  t(g.r.u === '/' && g.r.ecran === 's-landing', `un habitué venu de Google : la vitrine complète avec « Ouvrir ma caisse », comme avant (${g.r.ecran})`);
  await g.ctx.close();
  const v = await ouvrir('/?site');
  t(v.r.u === '/?site' && v.r.ecran === 's-landing', '« ?site » : la vitrine complète');
  const vv = await v.p.evaluate(() => { const e = document.getElementById('v-vendeur'); return !!e && /Ton vendeur WhatsApp/.test(e.textContent) && !!document.getElementById('nv-vendeur'); });
  const vn = await v.p.evaluate(() => { const n = document.querySelector('#s-landing .vt-num'); n.scrollIntoView(); const r = n.getBoundingClientRect();
    return { txt: n.textContent, href: n.getAttribute('href'), dedans: r.left >= 0 && r.right <= innerWidth + 1 && n.scrollWidth <= n.clientWidth + 1, taille: parseFloat(getComputedStyle(n).fontSize) }; });
  t(/\+237 689 335 389/.test(vn.txt) && /wa\.me\/237689335389/.test(vn.href) && vn.dedans && vn.taille >= 28, `la vitrine complète montre aussi le numéro en grand (${vn.taille}px), qui tient dans l'écran et ouvre WhatsApp`);
  t(vv, 'la vitrine complète a aussi son bloc « Ton vendeur WhatsApp », dans le menu');
  await v.ctx.close();
  const i = await ouvrir('/?code=12345678901&nom=Ali');
  t(i.r.u.startsWith('/') && !/accueil/.test(i.r.u) && i.r.ecran === 's-login', `une invitation de vendeur n'est jamais détournée (${i.r.ecran})`);
  await i.ctx.close();
}

// ── 3) LES BOUTONS DE /accueil OUVRENT LA BONNE PORTE ───────────────────
{
  const n = await ouvrir('/accueil');
  await n.p.click('.hero a.cta'); await n.p.waitForTimeout(3200);
  const rn = await n.p.evaluate(() => ({ ecran: (document.querySelector('.scr.on') || {}).id, u: location.pathname + location.search }));
  t(rn.u === '/index.html' && rn.ecran !== 's-landing' && rn.ecran !== 's-login', `« Ouvrir ma caisse » : l'inscription, directement (${rn.ecran}), et l'adresse redevient propre`);
  await n.ctx.close();
  const d = await ouvrir('/index.html?entrer=demo'); await d.p.waitForTimeout(1500);
  t(await d.p.evaluate(() => { try { return estDemo(); } catch (e) { return false; } }), '« Voir une boutique d\'exemple » : la boutique d\'exemple s\'ouvre');
  await d.ctx.close();
  const j = await ouvrir('/index.html?entrer=deja');
  t(j.r.ecran === 's-login', `« J'ai déjà une boutique » : la porte (${j.r.ecran})`);
  await j.ctx.close();
  const h = await ouvrir('/index.html?entrer=nouveau', { connu: true });
  t(h.r.ecran === 's-login', `un habitué qui touche « Ouvrir ma caisse » n'est jamais envoyé vers une nouvelle inscription (${h.r.ecran})`);
  await h.ctx.close();
}

// ── 3 bis) LE NUMÉRO TIENT SUR TOUS LES ÉCRANS ──────────────────────────
// Vu à la première version (390 px) : le numéro du bas débordait et faisait glisser la page.
for (const w of [320, 340, 356, 360, 390, 414, 421, 1366]) {
  const ctx = await b.newContext({ viewport: { width: w, height: 800 }, locale: 'fr-FR' });
  const p = await ctx.newPage();
  await p.route('**', r => r.request().url().includes('127.0.0.1') ? r.continue() : r.abort());
  await p.goto(B + '/accueil'); await p.waitForTimeout(400);
  const r = await p.evaluate(() => ({ large: document.documentElement.scrollWidth, ecran: innerWidth,
    nums: [...document.querySelectorAll('.numero')].map(a => { const bx = a.getBoundingClientRect(), n = a.querySelector('b'); return n.scrollWidth <= n.clientWidth + 1 && bx.right <= innerWidth + 1; }) }));
  // 25.23 — en haut, rien ne se chevauche : à 320 px, « EN » passait sous « Ouvrir ma caisse ».
  const h = await p.evaluate(() => { const l = document.getElementById('langue'), x = l.getBoundingClientRect(), y = document.querySelector('.nav a.btn-s').getBoundingClientRect(), m = document.querySelector('.marque .nm').getBoundingClientRect();
    return l.scrollWidth <= l.clientWidth + 1 && m.right <= x.left && x.right <= y.left && y.right <= innerWidth; });
  t(h, `${w} px : le nom, « FR · EN » et « Ouvrir ma caisse » tiennent côte à côte`);
  t(r.large <= r.ecran && r.nums.every(Boolean), `${w} px : la page ne glisse pas de côté, les ${r.nums.length} numéros tiennent sur leur ligne`);
  await ctx.close();
}

// ── 4) EN ANGLAIS, POUR UN TÉLÉPHONE EN ANGLAIS ─────────────────────────
{
  const e = await ouvrir('/accueil', { locale: 'en-US' });
  const h1 = await e.p.evaluate(() => document.querySelector('h1').innerText.replace(/\s+/g, ' ').trim());
  t(/Your shop's till/.test(h1), `en anglais : « ${h1} »`);
  await e.ctx.close();
}

// ── 5) 25.19 — LE BOUTON FR · EN, ET LE CHOIX QUI RESTE ─────────────────
{
  const f = await ouvrir('/accueil');
  await f.p.click('#langue');
  const h1 = await f.p.evaluate(() => document.querySelector('h1').innerText.replace(/\s+/g, ' ').trim());
  t(/Your shop's till/.test(h1), `un téléphone en français, un toucher sur FR · EN : « ${h1} »`);
  await f.p.reload(); await f.p.waitForTimeout(300);
  t(await f.p.evaluate(() => document.documentElement.classList.contains('en')), 'le choix reste à la visite suivante');
  await f.ctx.close();
}

// ── 6) 25.19 — LA BOUTIQUE D'EXEMPLE N'EST PAS « TA BOUTIQUE » ──────────
// Vu le 14/12 en visiteur : après l'exemple, /accueil disait « Ta boutique
// est sur ce téléphone », et « Tout savoir sur MyBoutiQ » (/?site) rouvrait
// l'exemple au lieu du site.
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR' });
  const p = await ctx.newPage();
  await p.route('**', r => r.request().url().includes('127.0.0.1') ? r.continue() : r.abort());
  await p.goto(B + '/index.html?entrer=demo'); await p.waitForTimeout(3000);
  t(await p.evaluate(() => { try { return estDemo(); } catch (e) { return false; } }), 'la boutique d\'exemple est ouverte');
  await p.goto(B + '/accueil'); await p.waitForTimeout(300);
  t(!(await p.evaluate(() => document.documentElement.classList.contains('connu'))), '/accueil ne dit pas « Ta boutique est sur ce téléphone » pour l\'exemple');
  await p.goto(B + '/?site'); await p.waitForTimeout(2600);
  const r = await p.evaluate(() => ({ ecran: (document.querySelector('.scr.on') || {}).id || '', connu: document.documentElement.classList.contains('site-connu') }));
  t(r.ecran === 's-landing' && !r.connu, `« Tout savoir sur MyBoutiQ » après l'exemple : le site, pas l'exemple (${r.ecran})`);
  await ctx.close();
}

await b.close(); s.close();
fin();
