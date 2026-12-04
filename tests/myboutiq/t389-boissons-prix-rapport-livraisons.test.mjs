// t389 — 24.86 : CE QUI NE COLLAIT PLUS AVEC LA NOUVELLE APPROCHE.
// Le patron, le 03/12 : « Go 1 à 5, et le 6 implicitement dans MyBoutiQ
// comme boissons… je cherche à supprimer le projet MyBar ».
//  1. Le Pro ne promet que ce qui marche (assistant et voix : « bientôt »).
//  2. Les achats aux fournisseurs ne s'appellent plus « commandes ».
//  3. Le rapport sépare le comptoir, la livraison et l'argent chez les livreurs.
//  6. Le bar choisit « Boissons » dans MyBoutiQ ; MyBar devient une page
//     d'adieu qui rend au bar SES données (elles n'ont jamais quitté son
//     téléphone) et ne les efface pas.
import fs from 'node:fs';
import path from 'node:path';
import { chromium, serveur, compteur, couperInternet, RACINE } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, ligneRapport, nombre } from './caisse.mjs';
const { t, fin } = compteur('t389');
const { s, port } = await serveur();
const b = await chromium.launch();
const html = fs.readFileSync(path.join(RACINE, 'index.html'), 'utf8');

// ── 1) LE PRO HONNÊTE ──────────────────────────────────────────────────
const l2 = (html.match(/id="vp-l2">([\s\S]*?)<\/li>/) || [])[1] || '';
t(/Bientôt/.test(l2) && l2.indexOf('Bientôt') < l2.indexOf('assistant WhatsApp') && l2.indexOf('Bientôt') < l2.indexOf('voix'), `la page des prix dit « bientôt » pour l'assistant et la voix (« ${l2.replace(/<[^>]+>/g, '').slice(0, 90)}… »)`);
t(/\['clients','Vendeurs sur plusieurs téléphones'\],\['whatsapp','Bientôt/.test(html) && /\['micro','Bientôt : vendre avec la voix'\]/.test(html), 'l\'écran Abonnement aussi : d\'abord ce qui marche, puis « Bientôt »');

// ── 2) « MES ACHATS » CHEZ LES FOURNISSEURS ────────────────────────────
t(/Voir mes achats/.test(html) && !/>Voir commandes</.test(html) && !/📦 Commandes fournisseurs/.test(html), 'côté fournisseurs, on lit « Mes achats », plus « commandes »');

// ── 6) LA TUILE « BOISSONS » ET LE SITE ─────────────────────────────────
t(/\{id:'boissons',fr:'Boissons · Dépôt, bar, buvette'[^}]*offert:true\}/.test(html), 'à l\'inscription, la tuile « Boissons · Dépôt, bar, buvette » accueille les bars');
t(!/bar\.myboutiq\.online/.test(html), 'le site n\'envoie plus personne vers MyBar');
t(/<a [^>]*ouvrirDepuisVitrine\('new'\)[^>]*id="vb-b"/.test(html), 'le bloc « Tu tiens un bar ? » ouvre MyBoutiQ');
t(!fs.existsSync(path.join(RACINE, 'tests', 'mybar')) && !fs.existsSync(path.join(RACINE, '.github', 'workflows', 'mybar-ci.yml')), 'les bancs et la CI de MyBar sont retirés');
t(!/myboutiq\.online\/bar</.test(fs.readFileSync(path.join(RACINE, 'sitemap.xml'), 'utf8')), 'MyBar sort du plan du site');

// ── 6 bis) LA PAGE D'ADIEU REND AU BAR SES DONNÉES ─────────────────────
{
  const ctx = await b.newContext({ acceptDownloads: true, viewport: { width: 390, height: 800 }, locale: 'fr-FR' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await couperInternet(p, port);
  const DONNEES = JSON.stringify({ carte: [{ nm: 'Castel' }, { nm: '33 Export' }], ventes: [{ t: 1 }, { t: 2 }, { t: 3 }], clients: [{ nm: 'Paul' }] });
  await p.goto(`http://127.0.0.1:${port}/bar/index.html`);
  const sans = await p.evaluate(() => ({ g: document.getElementById('garder').hidden, t: document.getElementById('t').textContent }));
  t(sans.g && /MyBar devient MyBoutiQ/.test(sans.t), 'sans données MyBar sur le téléphone : la page dit simplement « MyBar devient MyBoutiQ »');
  await p.evaluate(d => localStorage.setItem('mybar_v1', d), DONNEES);
  await p.reload();
  const avec = await p.evaluate(() => ({ g: document.getElementById('garder').hidden, d: document.getElementById('donnees').textContent, lien: document.getElementById('ouvrir').href }));
  t(!avec.g && /2 articles, 3 ventes, 1 clients/.test(avec.d), `avec des données : elle les compte (« ${avec.d} »)`);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#garder')]);
  const copie = fs.readFileSync(await dl.path(), 'utf8');
  t(/^mybar-sauvegarde-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()) && copie === DONNEES, `« Garder une copie » télécharge exactement ses données (${dl.suggestedFilename()})`);
  t(await p.evaluate(() => localStorage.getItem('mybar_v1')) === DONNEES, 'et la page n\'efface rien : les données restent dans le téléphone');
  t(/myboutiq\.online\/index\.html$/.test(avec.lien), 'le gros bouton ouvre MyBoutiQ');
  t(errs.length === 0, 'aucune erreur JavaScript sur la page d\'adieu' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}
t(/skipWaiting/.test(fs.readFileSync(path.join(RACINE, 'bar', 'sw.js'), 'utf8')) && /caches\.delete/.test(fs.readFileSync(path.join(RACINE, 'bar', 'sw.js'), 'utf8')), 'le service worker de MyBar se remplace tout de suite et vide l\'ancienne app de son cache');

// ── 3) LE RAPPORT : COMPTOIR, LIVRAISON, CHEZ LES LIVREURS ─────────────
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique());
  const vide = await p.evaluate(() => { navTo('rapports', null); return !!document.querySelector('#rpt-cont .rpt-liv'); });
  t(!vide, 'une boutique qui ne livre pas ne voit aucune carte de plus');
  await p.evaluate(async () => {
    document.querySelectorAll('.ov').forEach(o => o.classList.remove('show'));
    viderPanier(); addPanier(DB.articles.find(a => a.id === 2), 0);            // un riz au comptoir
    procederPmt(); selPmntVente('especes'); document.getElementById('calc-recu').value = 1000; calcMonnaie(true); await encaisser(); try { fermerSucces(); } catch (e) {}
    document.querySelectorAll('.ov').forEach(o => o.classList.remove('show'));
    viderPanier(); addPanier(DB.articles.find(a => a.id === 4), 0); ouvrirPanier(); ouvrirLivraisonNouvelle();   // une huile à livrer
    document.getElementById('liv-nm').value = 'Brenda'; await validerLivraison();
    const c = DB.livraisons[DB.livraisons.length - 1];
    ['prete', 'route', 'livree'].forEach(e => livAvancer(String(c.id), e));
    document.querySelectorAll('.ov').forEach(o => o.classList.remove('show'));
    navTo('rapports', null);
  });
  await p.waitForTimeout(300);
  const comptoir = nombre(await ligneRapport(p, 'Vendu au comptoir')), livr = nombre(await ligneRapport(p, 'Vendu en livraison')), chez = nombre(await ligneRapport(p, 'chez les livreurs'));
  t(comptoir === 600 && livr === 1300 && chez === 1300, `le rapport du jour : ${comptoir} au comptoir, ${livr} en livraison, ${chez} encore chez les livreurs`);
  t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

await b.close(); s.close();
fin();
