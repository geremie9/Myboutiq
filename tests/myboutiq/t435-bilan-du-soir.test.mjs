// t435 — LE BILAN DU SOIR À VOIX HAUTE (25.05, le patron : « nous continuons
// l'agent, mais en sachant que WhatsApp a déjà déployé le sien ; concentrons-
// nous sur les différenciateurs »). L'agent de Meta ne sait rien de la
// journée de la boutique ; la caisse, si. On vérifie :
//  · l'app et le serveur disent EXACTEMENT la même journée (bilanDuSoir est
//    copié dans patron.js : le banc compare les deux, mot pour mot) ;
//  · le texte : vendu, ce qui part le mieux, qui doit le plus, à racheter,
//    MyVendeur ; les nombres se disent (« 47500 francs ») ou s'écrivent
//    (« 47 500 F ») ; un nom piégé reste du texte ;
//  · WhatsApp : seulement le patron, dans la fenêtre gratuite, après 20 h,
//    une fois par jour, avec les chiffres du jour ;
//  · dans la vraie caisse : « 🔊 Écouter ma journée » à la clôture, qui parle
//    même voix coupée ; la clôture dit le bilan ; un article JAMAIS compté
//    n'est plus « à racheter ».
import fs from 'node:fs';
import path from 'node:path';
import { chromium, serveur, compteur, RACINE } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre } from './caisse.mjs';
import { bilanDuSoir, bilanAEnvoyer } from '../../supabase/functions/agent/patron.js';
const { t, fin } = compteur('t435');

// ── 1. La même journée dans l'app et sur WhatsApp ──
const html = fs.readFileSync(path.join(RACINE, 'index.html'), 'utf8');
const src = (html.match(/function bilanDuSoir\(r,o\)\{[\s\S]*?\n\}\n/) || [])[0];
const bilanApp = src ? new Function(src + '; return bilanDuSoir;')() : null;
const R = { jour: '2026-12-11', ts: 1, ventes: { n: 12, total: 47500 }, top7: [{ nm: 'Riz', q: 9 }], dettes: { total: 23000, n: 3, top: [{ nm: 'Awa', du: 4500 }] },
  bas: [{ nm: 'Bière 65 cl', stk: 0 }, { nm: 'Savon <b>Azur</b>', stk: 1 }], myvendeur: { n: 2, total: 9000 } };
const cas = [[R, {}], [R, { ecrit: true }], [R, { lang: 'en' }], [R, { lang: 'en', ecrit: true }], [R, { ouverte: true, gagne: 8000 }], [{ ventes: { n: 1, total: 650 } }, {}], [null, {}], [R, { vendu: 1300, nb: 2, gagne: 260 }]];
t(bilanApp && cas.every(([r, o]) => bilanApp(r, o) === bilanDuSoir(r, o)), 'l\'app et le serveur disent la MÊME journée, mot pour mot (' + cas.length + ' cas, français et anglais, parlé et écrit)');

// ── 2. Le texte ──
const parle = bilanDuSoir(R, {}), ecrit = bilanDuSoir(R, { ecrit: true });
t(/^Journée fermée\. 12 ventes, 47500 francs vendus\./.test(parle) && /Repose-toi bien, à demain !$/.test(parle), 'il commence par la journée (« 12 ventes, 47500 francs vendus ») et finit par « Repose-toi bien »');
t(/ce qui part le mieux : Riz\./.test(parle) && /On te doit 23000 francs ; Awa te doit le plus : 4500 francs\./.test(parle) && /À racheter : Bière 65 cl, Savon b Azur \/b\./.test(parle) && /MyVendeur t'a fait vendre 9000 francs cette semaine\./.test(parle),
  'ce qui part le mieux, qui doit le plus, à racheter, et ce que MyVendeur a vendu');
t(!/[<>]/.test(parle) && /47 500 F vendus/.test(ecrit) && /\n/.test(ecrit) && !/\d \d{3} francs/.test(parle), 'parlé : « 47500 francs » (la voix dit le nombre) ; écrit : « 47 500 F », une ligne par idée ; un nom piégé reste du texte');
t(bilanDuSoir({ ventes: { n: 1, total: 650 } }, {}) === 'Journée fermée. 1 vente, 650 francs vendus. Repose-toi bien, à demain !', 'une petite journée : rien d\'inventé (pas de dette, pas de « meilleur article »)');
t(/^Aujourd'hui : 12 ventes, 47500 francs vendus, 8000 francs gagnés\./.test(bilanDuSoir(R, { ouverte: true, gagne: 8000 })) && !/Repose-toi/.test(bilanDuSoir(R, { ouverte: true })), 'avant la clôture : « Aujourd\'hui : … », sans « à demain »');
t(/^Day closed\. 12 sales, 47500 francs sold\./.test(bilanDuSoir(R, { lang: 'en' })), 'en anglais pour une boutique en anglais');

// ── 3. Sur WhatsApp : quand l'envoyer ──
const T = Date.UTC(2026, 11, 11, 20, 30);           // 21 h 30 à Douala
const db = { cfg: { nom: 'Ets Marie', tel: '+237 677 00 00 00', pays: { cc: '237' }, lang: 'fr' }, resume: R };
const conv = { dernier: T - 3 * 3600e3 };
const ok = bilanAEnvoyer({ conv, db, tel: '237677000000', maintenant: T });
t(ok && ok.jour === '2026-12-11' && /^🌙 \*Ets Marie\* — ton bilan du soir\n\n/.test(ok.texte) && /47 500 F/.test(ok.texte) && /47500 francs/.test(ok.parle), 'le patron a écrit il y a 3 h, il est 21 h 30 : le bilan part (écrit, et en vocal si la voix est ouverte)');
t(!bilanAEnvoyer({ conv: { dernier: T - 25 * 3600e3 }, db, tel: '237677000000', maintenant: T }), 'silencieux depuis 25 h (hors de la fenêtre gratuite de Meta) : rien, aucun message payant');
t(!bilanAEnvoyer({ conv, db, tel: '237677000000', maintenant: Date.UTC(2026, 11, 11, 17, 0) }), 'à 18 h : pas encore (après 20 h)');
t(!!bilanAEnvoyer({ conv, db: { ...db, cfg: { ...db.cfg, agent: { bilanHeure: 18 } } }, tel: '237677000000', maintenant: Date.UTC(2026, 11, 11, 17, 30) }), 'un patron qui ferme à 18 h le reçoit à 18 h (cfg.agent.bilanHeure)');
t(!bilanAEnvoyer({ conv: { ...conv, bilanJour: '2026-12-11' }, db, tel: '237677000000', maintenant: T }), 'une seule fois par jour');
t(!bilanAEnvoyer({ conv, db: { ...db, resume: { ...R, jour: '2026-12-10' } }, tel: '237677000000', maintenant: T }) && !bilanAEnvoyer({ conv, db: { ...db, resume: { ...R, ventes: { n: 0, total: 0 } } }, tel: '237677000000', maintenant: T }),
  'des chiffres d\'hier, ou aucune vente : rien (jamais un faux bilan)');
t(!bilanAEnvoyer({ conv, db, tel: '237699999999', maintenant: T }), 'un autre numéro que celui du patron : rien');
t(!bilanAEnvoyer({ conv, db: { ...db, cfg: { ...db.cfg, agent: { missions: ['repondre', 'commandes'] } } }, tel: '237677000000', maintenant: T }), 'mission « bilan » décochée : rien');

// ── 4. Dans la vraie caisse ──
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();
d.articles.push({ id: 40, nm: 'Mützig 65 cl', e: '', cat: 'Boissons', px: 650, pa: 520, stk0: 6, al: 0, vd: 0 });
d.articles.push({ id: 41, nm: 'Tomates', e: '', cat: 'Vivres', px: 200, pa: 0, al: 0, vd: 0 });           // jamais compté
d.articles.push({ id: 42, nm: 'Lait Peak', e: '', cat: 'Vivres', px: 500, pa: 400, stk0: 1, al: 0, vd: 0 });
d.clients[0].credit = 4500;
const { ctx, p, errs } = await ouvrirCaisse(b, port, d);
await p.evaluate(() => { if (window.__parlerVrai) parler = window.__parlerVrai; window.__dit = []; window.speechSynthesis.speak = u => window.__dit.push(u.text); window.speechSynthesis.cancel = () => {}; });
const dits = () => p.evaluate(() => { const l = window.__dit.slice(); window.__dit = []; return l.join(' | '); });
await vendre(p, { lignes: [[40, 3]] });
await vendre(p, { lignes: [[42, 1], [40, 1]] });
await p.waitForTimeout(400); await dits();
const res = await p.evaluate(() => _resumeDuJour());
t(!res.bas.some(x => /Tomates/.test(x.nm)) && res.bas.some(x => /Lait Peak/.test(x.nm)), '⚠️ un article JAMAIS compté (Tomates) n\'est plus « épuisé » ; le Lait Peak vendu jusqu\'au dernier, si');
await p.evaluate(() => ouvrirClot()); await p.waitForTimeout(300);
t(/Écouter ma journée/.test(await p.textContent('#btn-ecouter-j')) && await p.locator('#btn-ecouter-j').isVisible(), 'la clôture du soir montre « 🔊 Écouter ma journée », là où il regarde déjà sa journée');
await p.click('#btn-ecouter-j'); await p.waitForTimeout(300);
let dit = await dits();
t(/Aujourd'hui : 2 ventes, 3100 francs vendus/.test(dit) && /ce qui part le mieux : Mützig 65 cl/.test(dit) && /Awa te doit le plus : 4500 francs/.test(dit) && /À racheter : Lait Peak/.test(dit), 'il touche : « Aujourd\'hui : 2 ventes, 3100 francs… ce qui part le mieux : Mützig… Awa te doit le plus… À racheter : Lait Peak » — ' + dit.slice(0, 160));
await p.evaluate(() => { DB.cfg.voix = false; });
await p.click('#btn-ecouter-j'); await p.waitForTimeout(300);
t(/Aujourd'hui : 2 ventes/.test(await dits()), 'voix des ventes coupée : le bouton touché EXPRÈS parle quand même');
await p.evaluate(() => _direCloture(3100, 500, 2)); await p.waitForTimeout(200);
t((await dits()) === '', 'voix coupée : la clôture ne parle pas d\'elle-même (son choix est respecté)');
await p.evaluate(() => { DB.cfg.voix = undefined; }); await p.evaluate(() => validerClot()); await p.waitForTimeout(400);
dit = await dits();
t(/Journée fermée\. 2 ventes, 3100 francs vendus/.test(dit) && /Mützig/.test(dit) && /à demain/.test(dit), 'voix ouverte, il valide la clôture : le bilan complet est dit — ' + dit.slice(0, 120));
t(!errs.length, 'aucune erreur' + (errs.length ? ' : ' + errs[0] : ''));
await ctx.close(); await b.close(); s.close();
fin();
