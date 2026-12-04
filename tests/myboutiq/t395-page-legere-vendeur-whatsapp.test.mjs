// t395 — 24.91 : LA PAGE LÉGÈRE DU SITE, ET LE VENDEUR WHATSAPP EXPLIQUÉ.
// Le patron, le 04/12 : « Go » (la page légère proposée au diagnostic), et
// « explique explicitement l'agent WhatsApp… le marketing se base à 70 %
// sur cet agent qui travaille pour nous ».
//  · Un nouveau visiteur arrivé sur « / » part sur /accueil (≈10 Ko
//    compressés au lieu des 960 Ko de la caisse). Jamais un habitué, jamais
//    « ?site », jamais une invitation.
//  · /accueil explique le vendeur WhatsApp tel que le code le fait (prix
//    plancher, dette du seul client qui écrit, capture ≠ paiement, le
//    patron reprend la main) et dit où on en est : pilote en février 2027.
//  · Ses boutons ouvrent la bonne porte de la caisse (?entrer=…).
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
t(!/<script[^>]+src=/i.test(ACC), 'aucun script téléchargé : la page vit seule');
const txt = ACC.replace(/<[^>]+>/g, ' ');
t(/Pilote : février 2027/.test(txt) && /Où on en est, honnêtement/.test(txt) && /attend la validation de Meta/.test(txt), 'elle dit où en est le vendeur WhatsApp : pilote en février 2027, WhatsApp attend Meta');
t(/jamais sous ton prix d'achat/.test(txt) && /Une capture n'est pas un paiement/.test(txt) && /seulement pour le numéro de celui qui écrit/.test(txt) && /il se tait/.test(txt),
  'les garde-fous dits sont ceux du code (plancher, capture, dette, le patron reprend la main)');
t(!/MyVendeur/.test(txt), 'le nom « MyVendeur » n\'est pas affiché (la marque attend la vérification OAPI)');
t(/rel="canonical" href="https:\/\/myboutiq\.online\/accueil"/.test(ACC) && /"@type": "FAQPage"/.test(ACC), 'adresse officielle et questions fréquentes pour Google');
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
  t(vv, 'la vitrine complète a aussi son bloc « Ton vendeur WhatsApp », dans le menu');
  await v.ctx.close();
  const i = await ouvrir('/?code=12345678901&nom=Ali');
  t(i.r.u.startsWith('/') && !/accueil/.test(i.r.u) && i.r.ecran === 's-login', `une invitation de vendeur n'est jamais détournée (${i.r.ecran})`);
  await i.ctx.close();
}

// ── 3) LES BOUTONS DE /accueil OUVRENT LA BONNE PORTE ───────────────────
{
  const n = await ouvrir('/accueil');
  await n.p.click('.hero a.cta.caisse'); await n.p.waitForTimeout(3200);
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

// ── 4) EN ANGLAIS, POUR UN TÉLÉPHONE EN ANGLAIS ─────────────────────────
{
  const e = await ouvrir('/accueil', { locale: 'en-US' });
  const h1 = await e.p.evaluate(() => document.querySelector('h1').innerText.replace(/\s+/g, ' ').trim());
  t(/Your WhatsApp seller/.test(h1), `en anglais : « ${h1} »`);
  await e.ctx.close();
}

await b.close(); s.close();
fin();
