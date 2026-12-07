// t432 — RÉGLER SON VENDEUR EN 3 QUESTIONS (25.03, le patron : « crée juste un
// compte, on configure le reste ici » ; « la simplicité et l'acquisition sont
// primordiales »). Venu de l'essai avec SES prix, il les enregistre ; la caisse
// lui pose ensuite UNE question à la fois (livraison, paiement, horaires),
// puis propose la vitrine. On vérifie, dans la vraie page :
//  · les questions arrivent seules après « vérifie les prix », jamais pour
//    une boutique qui n'a pas fait l'essai ;
//  · chaque réponse va dans les cases de « Régler mon vendeur » (cfg.agent) ;
//  · « Passer » marche ; « Oui, en ligne » allume la vitrine (cfg.vitrine) ;
//  · un texte piégé reste du texte.
import { chromium, serveur, compteur, couperInternet } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t432');
const { s, port } = await serveur();
const b = await chromium.launch();

const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, locale: 'fr-FR', timezoneId: 'Africa/Douala' });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
await couperInternet(p, port);
await p.goto(`http://127.0.0.1:${port}/robots.txt`);
await p.evaluate(() => localStorage.setItem('mb_demo_prix', JSON.stringify({ ts: Date.now(), articles: [{ nom: 'Riz parfumé', prix: 600, sortes: [] }, { nom: 'Huile', prix: 1200, sortes: [] }] })));
await p.goto(`http://127.0.0.1:${port}/index.html?entrer=nouveau&src=essaivendeur`); await p.waitForTimeout(2200);
await p.fill('#ob-tel', '677123456'); await p.fill('#ob-pin', '135791'); await p.click('#ob5-btn');
for (let i = 0; i < 24; i++) { await p.waitForTimeout(250); if (await p.evaluate(() => document.getElementById('ov-express').classList.contains('show'))) break; }
await p.evaluate(() => expCreerTous());
for (let i = 0; i < 16; i++) { await p.waitForTimeout(250); if (await p.evaluate(() => document.getElementById('ov-vq').classList.contains('show'))) break; }
const q = () => p.evaluate(() => ({ ouvert: document.getElementById('ov-vq').classList.contains('show'), q: (document.querySelector('#vq-corps .vq-q') || {}).textContent || '', pts: document.getElementById('vq-pts').textContent }));
let e = await q();
t(e.ouvert && /Tu livres tes clients/.test(e.q) && e.pts === '🔵⚪⚪⚪', 'ses prix enregistrés, la 1re question arrive seule : « 🛵 Tu livres tes clients ? » (4 points, le 1er bleu)');
await p.click('#vq-corps .vq-oui'); await p.waitForTimeout(200);
t(/Où, et à quel prix/.test((await q()).q), '« Oui, je livre » : « Où, et à quel prix ? »');
await p.fill('#vq-liv', 'Akwa 1 000 F <script>x</script>'); await p.click('#vq-corps .vq-oui'); await p.waitForTimeout(200);
e = await q();
t(/Le client te paie comment/.test(e.q) && e.pts === '🟢🔵⚪⚪', '2e question : « 💰 Le client te paie comment ? »');
await p.click('#vq-corps .vq-ch button:nth-child(2)'); await p.click('#vq-corps .vq-ch button:nth-child(3)'); await p.waitForTimeout(150);
t((await p.locator('#vq-corps .vq-ch button.on').count()) === 2, 'il coche Orange Money et MTN MoMo d\'un toucher chacun');
await p.click('#vq-corps .vq-oui'); await p.waitForTimeout(200);
t(/Tu ouvres quand/.test((await q()).q), '3e question : « 🕘 Tu ouvres quand ? »');
await p.click('#vq-corps .vq-ch button:nth-child(2)'); await p.click('#vq-corps .vq-oui'); await p.waitForTimeout(200);
e = await q();
t(/On la met en ligne/.test(e.q), 'dernière : « 🌐 … On la met en ligne ? »');
let a = await p.evaluate(() => DB.cfg.agent);
t(a && /^Akwa 1 000 F/.test(a.livraison) && !/[<>]/.test(a.livraison), 'la livraison va dans cfg.agent.livraison (le texte piégé neutralisé)');
t(a && a.paiement.join(',') === 'orange,mtn' && a.horaires === '8 h – 20 h', 'paiement [orange, mtn] et horaires « 8 h – 20 h » : les MÊMES cases que « Régler mon vendeur »');
await p.click('#vq-corps .vq-oui'); await p.waitForTimeout(300);
const v = await p.evaluate(() => ({ c: DB.cfg.vitrine, txt: document.getElementById('vq-corps').innerText }));
t(v.c && v.c.on === true && /^[a-z0-9-]{6,60}$/.test(v.c.slug) && /Ta vitrine est en ligne/.test(v.txt) && /myboutiq\.online\/b\//.test(v.txt) && /Partager sur WhatsApp/.test(v.txt), '« Oui, en ligne » : la vitrine s\'allume, son lien s\'affiche, avec « Partager sur WhatsApp »');
t(errs.length === 0, 'aucune erreur' + (errs.length ? ' : ' + errs[0] : ''));
await ctx.close();

// « Passer » partout, et rien pour une boutique qui n'a pas fait l'essai.
const { p: p2, ctx: c2 } = await ouvrirCaisse(b, port, nouvelleBoutique());
await p2.evaluate(() => { _expListe = [{ nm: 'Sucre', px: 900, pa: 0, stk: 0, paUnitaire: true }]; ouvrirAjoutExpress(true); expCreerTous(); });
await p2.waitForTimeout(1800);
t(!(await p2.evaluate(() => document.getElementById('ov-vq').classList.contains('show'))), 'une boutique qui ajoute des articles sans venir de l\'essai : aucune question ne s\'impose');
await p2.evaluate(() => ouvrirQuestionsVendeur());
for (let i = 0; i < 4; i++) { await p2.click('#vq-corps .vq-passer').catch(() => {}); await p2.waitForTimeout(120); }
const r2 = await p2.evaluate(() => ({ ouvert: document.getElementById('ov-vq').classList.contains('show'), txt: document.getElementById('vq-corps').innerText, vit: DB.cfg.vitrine }));
t(/On la met en ligne/.test(r2.txt) && !r2.vit, '« Passer » trois fois : on arrive à la vitrine sans rien remplir, et rien n\'est allumé sans son « oui »');
await p2.click('#vq-corps .vq-non'); await p2.waitForTimeout(200);
t(!(await p2.evaluate(() => document.getElementById('ov-vq').classList.contains('show'))) && !(await p2.evaluate(() => DB.cfg.vitrine)), '« Plus tard » ferme, la vitrine reste éteinte');
await c2.close();

await b.close(); s.close();
fin();
