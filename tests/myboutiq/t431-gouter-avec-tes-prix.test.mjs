// t431 — GOÛTER AVEC TES PRIX, PUIS GARDER TA BOUTIQUE (25.02, le patron :
// « un seul : le commerçant goûte notre agent et on le convainc de créer son
// compte » ; « la simplicité et l'acquisition sont primordiales »).
// On joue le chemin entier, dans les vraies pages :
//  · /vendeur : « 📷 Essaie avec TES prix » envoie la photo (réduite en JPEG)
//    à demo_prix ; la liste revient ; le vendeur annonce ce qu'il a lu ; les
//    idées et le bouton deviennent ceux de SA boutique ; chaque message
//    suivant porte SES articles ; « ✍️ Écrire mes prix » marche aussi ;
//  · un nom d'article piégé reste du texte ;
//  · « Garde ta boutique » ouvre DIRECTEMENT « Ta boutique » ; la caisse dit
//    que ses prix l'attendent ; après numéro + PIN, « vérifie les prix »
//    s'ouvre avec SES articles, et un appui les enregistre ;
//  · d'où il vient est gardé (cfg.origine) ; la liste est effacée après usage ;
//  · demo.js : la boutique du visiteur est nettoyée, bornée, sans stock connu.
import fs from 'node:fs';
import { chromium, serveur, compteur, couperInternet, RACINE } from './lib.mjs';
const { t, fin } = compteur('t431');

// ── 1. La boutique du visiteur, côté serveur (demo.js + cerveau.js) ──
const D = RACINE + '/supabase/functions/agent/';
const { boutiqueVisiteur, CONSIGNE_VISITEUR, ARTICLES_VISITEUR_MAX } = await import(D + 'demo.js');
const { vitrine, executer } = await import(D + 'cerveau.js');
const beaucoup = Array.from({ length: 120 }, (_, i) => ({ nom: 'Article ' + i, prix: 100 + i }));
const bv = boutiqueVisiteur([{ nom: 'Riz <script>x</script>', prix: 600 }, { nom: 'Pagne', prix: null, sortes: [{ nom: '6 yards', prix: 8000 }, { nom: '3 yards', prix: 5000 }] }, { nom: 'Sans prix', prix: null }, { nom: 'x', prix: 50 }, ...beaucoup], 'fr-CM');
t(bv && !/[<>]/.test(JSON.stringify(bv.articles)) && bv.articles[0].nm.startsWith('Riz'), 'un nom piégé est nettoyé (plus de < >)');
t(bv.articles.length === ARTICLES_VISITEUR_MAX && !bv.articles.some(a => a.nm === 'Sans prix' || a.nm === 'x'), 'au plus ' + ARTICLES_VISITEUR_MAX + ' articles ; sans prix ou nom trop court : écarté');
t(bv.articles[1].px === 5000 && bv.articles[1].vr.length === 2, 'un article à sortes prend le plus petit prix affiché');
const v = vitrine(bv);
const st = executer('voir_stock', { article_id: '1', sorte_id: null }, { v, conv: {}, tel: 'demo', actions: [] });
t(st.ok && st.contenu.disponible === 'stock non compté', 'le stock n\'est jamais connu : le vendeur dit « disponible, je confirme », jamais « épuisé »');
t(boutiqueVisiteur([], 'fr') === null && boutiqueVisiteur('<x>', 'fr') === null, 'rien de lisible : pas de boutique (la démo garde l\'exemple)');
t(/gratuite pour commencer/.test(CONSIGNE_VISITEUR) && /sans internet/.test(CONSIGNE_VISITEUR) && /Ne promets rien d'autre/.test(CONSIGNE_VISITEUR), 'ses peurs ont des réponses vraies (gratuit pour commencer, sans internet), et rien d\'autre n\'est promis');
const idx = fs.readFileSync(D + 'index.ts', 'utf8');
t(/action === 'demo_prix'/.test(idx) && /agent_plafond', \{ p_cle: 'demoprix'/.test(idx) && /demoCompter\(req, appareil\)/.test(idx.slice(idx.indexOf('async function demoPrix'))), 'demo_prix est compté comme un message du lien public ET plafonné pour tout le monde, avant tout appel payant');

// ── 2. /vendeur : la photo, SES prix, SA boutique ──
const { s, port } = await serveur();
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, locale: 'fr-FR', timezoneId: 'Africa/Douala' });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
await couperInternet(p, port);
const appels = [];
const LISTE = [{ nom: 'Riz parfumé', prix: 600, categorie: 'Vivres', sortes: [] }, { nom: 'Savon <img src=x onerror="window.__pwn=1">', prix: 250, categorie: null, sortes: [] },
  { nom: 'Huile', prix: 1200, categorie: null, sortes: [] }];
await p.route('**/functions/v1/agent', async (r) => {
  const c = JSON.parse(r.request().postData() || '{}'); appels.push(c);
  if (c.action === 'demo_prix') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, articles: LISTE, illisible: [], reste: 8, nom: 'MyVendeur' }) });
  return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, texte: 'Le riz parfumé est à 600 F 😊', recus: [], reste: 7, nom: 'MyVendeur' }) });
});
await p.goto(`http://127.0.0.1:${port}/vendeur`); await p.waitForTimeout(600);
t(/TES prix/.test(await p.locator('#l-photo').innerText()) && await p.locator('#l-photo').isVisible(), 'le bouton « 📷 Essaie avec TES prix » est là dès l\'arrivée, sous les idées');
// Une vraie petite image PNG.
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64');
await p.setInputFiles('#photo', { name: 'cahier.png', mimeType: 'image/png', buffer: png });
await p.waitForTimeout(900);
const ph = appels.find(a => a.action === 'demo_prix');
t(ph && ph.image && ph.image.type === 'image/jpeg' && /^[A-Za-z0-9+/]+=*$/.test(ph.image.base64) && /^[A-Za-z0-9_-]{8,64}$/.test(ph.appareil), 'la photo part réduite en JPEG à demo_prix, avec l\'identifiant au hasard du téléphone (aucun compte)');
let e = await p.evaluate(() => ({ fil: document.getElementById('fil').innerText, cta: document.getElementById('cta').textContent, href: document.getElementById('cta').getAttribute('href'),
  sous: document.getElementById('sous').textContent, idees: [...document.querySelectorAll('#idees button')].map(x => x.textContent), pwn: window.__pwn, imgs: document.querySelectorAll('#fil img').length,
  garde: JSON.parse(localStorage.getItem('mb_demo_prix') || 'null') }));
t(/J'ai lu 3 articles/.test(e.fil) && /Riz parfumé 600 F/.test(e.fil) && /client chez TOI/.test(e.fil), 'le vendeur annonce ce qu\'il a lu : « J\'ai lu 3 articles : Riz parfumé 600 F… » puis « fais comme un client chez TOI »');
t(e.pwn === undefined && e.imgs === 0, 'un nom d\'article piégé reste du texte (aucune balise, rien ne s\'exécute)');
t(/Garde ta boutique/.test(e.cta) && /3 prix sont déjà dedans/.test(e.cta) && /entrer=nouveau/.test(e.href) && /src=essaivendeur/.test(e.href), 'le bouton devient « 🏪 Garde ta boutique — tes 3 prix sont déjà dedans », vers la création directe');
t(/Ta boutique/.test(e.sous) && e.idees.some(x => /riz parfumé/.test(x)) && e.idees.some(x => /payant/.test(x)) && e.idees.some(x => /internet/.test(x)), 'les idées deviennent les siennes (« C\'est combien riz parfumé ? ») et ses peurs (« C\'est payant pour moi ? », « Et sans internet ? »)');
t(e.garde && e.garde.articles.length === 3 && e.garde.ts > 0, 'SES prix sont gardés dans CE téléphone (2 jours), pas au serveur');
await p.locator('#idees button').first().click(); await p.waitForTimeout(500);
const dm = appels.filter(a => a.action === 'demo').pop();
t(dm && Array.isArray(dm.articles) && dm.articles.length === 3 && dm.articles[0].nom === 'Riz parfumé', 'chaque message suivant porte SES articles : le vendeur répond avec SES prix');
t(/600 F/.test(await p.evaluate(() => document.getElementById('fil').innerText)), 'et la réponse s\'affiche');
// Les prix tapés.
await p.click('#b-ecrire');
t(/riz 600/.test(await p.getAttribute('#txt', 'placeholder')), '« ✍️ Écrire mes prix » : la case montre l\'exemple « riz 600, savon 250… »');
await p.fill('#txt', 'sucre 900, lait 1500'); await p.click('#env'); await p.waitForTimeout(500);
const tp = appels.filter(a => a.action === 'demo_prix').pop();
t(tp && tp.texte === 'sucre 900, lait 1500' && !tp.image, 'les prix tapés partent à demo_prix (pas au vendeur)');
// Recharger la page : il retrouve SA boutique.
await p.reload(); await p.waitForTimeout(500);
t(/Garde ta boutique/.test(await p.locator('#cta').innerText()), 'en revenant sur la page, il retrouve SA boutique et le bouton « Garde ta boutique »');

// ── 3. « Garde ta boutique » → la caisse, SES prix prêts ──
await p.click('#cta'); await p.waitForTimeout(2200);
e = await p.evaluate(() => ({ onb: document.getElementById('s-onboard').classList.contains('on'), s5: document.getElementById('obs5').classList.contains('on'),
  toast: (document.getElementById('toast') || {}).textContent || '', org: JSON.parse(localStorage.getItem('mb_origine') || 'null') }));
t(e.onb && e.s5, '« Garde ta boutique » ouvre DIRECTEMENT « Ta boutique » (numéro et PIN), sans détour');
t(/Tes 3 prix de l'essai t'attendent/.test(e.toast), 'la caisse le dit tout de suite : « Tes 3 prix de l\'essai t\'attendent : donne juste le nom de ta boutique et ton numéro »');
await p.fill('#ob-tel', '677123456'); await p.fill('#ob-pin', '135791');
await p.click('#ob5-btn');
for (let i = 0; i < 24; i++) { await p.waitForTimeout(250); if (await p.evaluate(() => document.getElementById('ov-express').classList.contains('show'))) break; }
e = await p.evaluate(() => ({ caisse: !!(DB && DB.cfg && DB.cfg.code), exp: document.getElementById('ov-express').classList.contains('show'), liste: (_expListe || []).map(a => a.nm + ':' + a.px),
  garde: localStorage.getItem('mb_demo_prix'), org: DB.cfg.origine }));
t(e.caisse && e.exp, 'boutique créée : « vérifie les prix » s\'ouvre tout seul');
t(e.liste.length === 3 && e.liste.includes('Riz parfumé:600') && e.liste.includes('Huile:1200') && e.liste.some(x => /^Savon ‹img/.test(x)), 'avec SES 3 articles et SES prix (le nom piégé neutralisé : ‹ ›)');
t(e.garde === null, 'la liste de l\'essai est effacée du téléphone une fois servie');
t(e.org && e.org.s === 'essaivendeur', 'd\'où il vient est gardé : cfg.origine.s = « essaivendeur » (le compteur de conversion)');
await p.evaluate(() => expCreerTous()); await p.waitForTimeout(600);
const arts = await p.evaluate(() => DB.articles.filter(a => !a.supprime).map(a => a.nm + ':' + a.px));
t(arts.includes('Riz parfumé:600') && arts.includes('Huile:1200'), 'un appui et SES articles sont dans la caisse, prêts à vendre (' + arts.length + ')');
t(errs.length === 0, 'aucune erreur dans les pages' + (errs.length ? ' : ' + errs[0] : ''));

await b.close(); s.close();
fin();
