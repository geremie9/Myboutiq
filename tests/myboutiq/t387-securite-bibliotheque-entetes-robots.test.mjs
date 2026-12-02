// t387 — AUDIT SÉCURITÉ DU 02/12 (24.83) : LA BIBLIOTHÈQUE CHEZ NOUS,
// LES EN-TÊTES, LES ROBOTS COPIEURS.
// 1. supabase-js venait de jsDelivr sous « @2 » : toute nouvelle version
//    publiée entrait d'office dans la caisse de tous les commerçants, sans
//    contrôle. Elle est maintenant copiée dans vendor/, version figée.
// 2. Le site n'envoyait aucun en-tête de sécurité : la caisse pouvait être
//    glissée dans le cadre d'un faux site.
// 3. Le patron : « même la copie du site par le robot doit être interdite ».
import fs from 'node:fs';
import path from 'node:path';
import { chromium, serveur, compteur, RACINE } from './lib.mjs';
const { t, fin } = compteur('t387');
const lire = f => fs.readFileSync(path.join(RACINE, f), 'utf8');

// ── 1) LA BIBLIOTHÈQUE ─────────────────────────────────────────────────
const html = lire('index.html');
const src = [...html.matchAll(/src=["']([^"']*supabase-js[^"']*)["']|s\.src='([^']*supabase-js[^']*)'/g)].map(m => m[1] || m[2]);
t(!/cdn\.jsdelivr\.net\/npm\/@supabase/.test(html), 'la caisse ne charge plus supabase-js depuis jsDelivr');
t(src.length === 2 && src.every(u => /^\/vendor\/supabase-js-\d+\.\d+\.\d+\.js$/.test(u)), `les deux chargements visent la copie locale à version figée (${src.join(', ')})`);
const fichier = src[0] && src[0].slice(1);
t(!!fichier && fs.existsSync(path.join(RACINE, fichier)), `le fichier est bien dans le dépôt (${fichier})`);
t(!fs.readFileSync(path.join(RACINE, '.vercelignore'), 'utf8').split('\n').some(l => /^\/?vendor/.test(l.trim())), 'vendor/ est bien mis en ligne (absent de .vercelignore)');
t(/\/vendor\//.test(lire('sw.js')), 'le service worker garde la copie locale en cache, comme avant celle de jsDelivr');
{
  // Le fichier seul, dans une page vide : il doit donner `supabase.createClient`.
  const { s, port } = await serveur();
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.route('**', r => r.request().url().includes('127.0.0.1:' + port) ? r.continue() : r.abort());
  await p.goto(`http://127.0.0.1:${port}/politique-confidentialite.html`);
  const ok = await p.evaluate(async u => {
    await new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = u; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
    return typeof window.supabase === 'object' && typeof window.supabase.createClient === 'function';
  }, '/' + fichier);
  t(ok, 'chargée seule, la copie locale donne bien supabase.createClient');
  await b.close(); s.close();
}

// ── 2) LES EN-TÊTES ────────────────────────────────────────────────────
const vj = JSON.parse(lire('vercel.json'));
const h = {}; (vj.headers || []).filter(x => x.source === '/(.*)').forEach(x => x.headers.forEach(y => { h[y.key.toLowerCase()] = y.value; }));
t(/sameorigin/i.test(h['x-frame-options'] || '') && /frame-ancestors 'self'/.test(h['content-security-policy'] || ''), 'personne ne peut glisser la caisse dans le cadre d\'un autre site');
t(h['x-content-type-options'] === 'nosniff' && /strict-origin/.test(h['referrer-policy'] || '') && /max-age=\d{7,}/.test(h['strict-transport-security'] || ''), 'nosniff, Referrer-Policy et HTTPS obligatoire');
t(/camera=\(self\)/.test(h['permissions-policy'] || '') && /microphone=\(self\)/.test(h['permissions-policy'] || ''), 'l\'appareil photo et le micro restent permis à la caisse elle-même (photos, voix)');
t(!/script-src|default-src/.test(h['content-security-policy'] || ''), 'pas de règle de scripts qui casserait la caisse (scripts dans la page partout)');
t(/noarchive/.test(h['x-robots-tag'] || '') && /noai/.test(h['x-robots-tag'] || ''), 'pas de copie gardée par les moteurs, pas d\'entraînement IA');

// ── 3) LES ROBOTS ──────────────────────────────────────────────────────
const rb = lire('robots.txt');
const bloque = nom => new RegExp('User-agent: ' + nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\nDisallow: /\\s*\\n').test(rb);
t(['HTTrack', 'WebCopier', 'Wget', 'Scrapy', 'SiteSucker', 'AhrefsBot', 'SemrushBot'].every(bloque), 'les aspirateurs de sites et les moissonneurs sont refusés');
t(/User-agent: \*\s*\nAllow: \//.test(rb) && !bloque('Googlebot') && !bloque('Bingbot'), 'Google et Bing restent bienvenus : les commerçants doivent nous trouver');
t(bloque('GPTBot') && bloque('Google-Extended'), 'l\'entraînement des IA reste refusé');

fin();
