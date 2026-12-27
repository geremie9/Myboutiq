// t466 — LE LIEN DE LA VITRINE N'OUVRE JAMAIS LA CAISSE, ET WHATSAPP MONTRE LA BOUTIQUE.
// Le patron, 27/12 : « quand on suit le lien, ça nous ramène dans la boutique
// d'exemple » ; « qu'à l'intérieur de WhatsApp quelqu'un voie la boutique ».
import { readFileSync } from 'node:fs';
import { compteur } from './lib.mjs';
const { t, fin } = compteur('t466');
const lire = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const sw = lire('sw.js'), ix = lire('index.html'), vj = JSON.parse(lire('vercel.json')), ap = lire('api/apercu.js'), af = lire('api/affiche.mjs');
t(/'\.\/boutique\.html'/.test(sw.split('\n').find(l => /APP_SHELL=/.test(l)) || ''), 'la page de la vitrine est gardée avec l\'app');
t(/\/b\\\/\[a-z0-9-\]\{6,60\}/.test(sw) && /caches\.match\('\.\/boutique\.html'\)/.test(sw), 'sans réseau, un lien /b/ répond la vitrine, pas la caisse');
t(/location\.replace\('\/boutique\.html\?b='/.test(ix.slice(0, 6000)), 'la caisse ouverte à une adresse /b/ repart vers la vitrine, dès le début de la page');
const r = vj.rewrites.filter(x => x.source === '/b/:slug');
t(r.length === 2 && r[0].has && /WhatsApp/.test(r[0].has[0].value) && r[1].destination === '/boutique.html' && !r[1].has, 'WhatsApp reçoit l\'aperçu ; les clients, la vitrine');
t(/Touchez l\\'article que vous voulez pour commander/.test(ap) && /api\/affiche\?slug=/.test(ap), 'l\'aperçu dit « Touchez l\'article… » et montre l\'affiche');
t(/width: 1200, height: 630/.test(af) && /partage\.jpg/.test(af), 'l\'affiche fait 1200 × 630, et retombe sur l\'image générale au moindre souci');
t(/function vitrinePartagerFb\(\)/.test(ix) && /facebook\.com\/sharer\/sharer\.php\?u=/.test(ix) && /facebookexternalhit/.test(JSON.stringify(vj)), 'la vitrine se partage aussi sur Facebook, avec la même affiche');
fin();
