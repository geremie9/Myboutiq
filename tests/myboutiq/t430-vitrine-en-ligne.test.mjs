// t430 — MA VITRINE EN LIGNE (25.02, le patron : « go pour la vitrine »).
// Une page publique par boutique (/b/<slug>) : articles, prix, « en stock » /
// « sur commande », commande envoyée sur WhatsApp, balisage schema.org.
// On vérifie, dans les vraies pages :
//  · le patron l'allume depuis Réglages ; le slug vient du nom + 6 caractères
//    au hasard, jamais du code boutique ; éteindre puis rallumer garde le lien ;
//  · un vendeur ne peut pas ; la boutique de démonstration non plus ;
//  · la fusion garde le choix le plus récent (t), et migrateDBData jette un
//    slug piégé ;
//  · la page publique échappe tout ce qui vient du serveur (nom piégé, image
//    javascript:, « </script> » dans un nom), compose le bon message WhatsApp
//    avec quantités, sortes et total, et pose un JSON-LD valide ;
//  · la fonction SQL ne sort ni prix d'achat, ni plancher, ni code, ni stock.
import fs from 'node:fs';
import { chromium, serveur, compteur, couperInternet } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t430');
const { s, port } = await serveur();
const b = await chromium.launch();

// ── 1. Le patron allume sa vitrine ──
const db = nouvelleBoutique();
db.cfg.tel = '677112233';
const { p, ctx } = await ouvrirCaisse(b, port, db);
await p.evaluate(() => ouvrirVitrine());
t(await p.evaluate(() => document.getElementById('ov-vitrine').classList.contains('show')), 'Réglages → « Ma vitrine en ligne » ouvre la feuille');
t(await p.evaluate(() => document.getElementById('vit-tel').value) === '677112233', 'le numéro WhatsApp est déjà rempli avec celui du patron');
await p.fill('#vit-hor', '8 h – 20 h');
await p.click('#vit-bascule');
let v = await p.evaluate(() => ({ c: DB.cfg.vitrine, lien: vitrineLien(), code: DB.cfg.code, hor: DB.cfg.agent && DB.cfg.agent.horaires, tel: DB.cfg.tel,
  ligne: document.getElementById('st-vit-s') && document.getElementById('st-vit-s').textContent, partager: getComputedStyle(document.getElementById('vit-actions')).display }));
t(v.c && v.c.on === true && /^ets-marie-[a-z0-9]{6}$/.test(v.c.slug), 'allumée : slug « ' + (v.c && v.c.slug) + ' » (le nom + 6 caractères au hasard)');
const chiffres = String(v.code).replace(/\D/g, '');
t(!v.lien.replace(/\D/g, '').includes(chiffres.slice(0, 5)) && !v.c.slug.includes(chiffres), 'le code boutique n\'est jamais dans le lien');
t(v.lien === 'https://myboutiq.online/b/' + v.c.slug, 'le lien est myboutiq.online/b/<slug>');
t(v.hor === '8 h – 20 h', 'les horaires vont dans les mêmes cases que « Régler mon vendeur » (cfg.agent)');
t(!v.c.wa && v.tel === '677112233', 'même numéro que le patron : pas de numéro à part, et cfg.tel n\'est pas touché');
t(/Allumée/.test(v.ligne || '') && v.partager !== 'none', 'la ligne de Réglages dit « Allumée », les boutons Partager / Copier / Voir apparaissent');
const premier = v.c.slug;
await p.click('#vit-bascule');
t(await p.evaluate(() => DB.cfg.vitrine.on === false && !vitrineAllumee()), 'éteinte d\'une tape');
await p.fill('#vit-tel', '+237 699 00 11 22');
await p.click('#vit-bascule');
v = await p.evaluate(() => DB.cfg.vitrine);
t(v.on === true && v.slug === premier, 'rallumée : MÊME lien (un lien déjà partagé dans un statut ne casse pas)');
t(v.wa === '237699001122', 'un autre numéro WhatsApp pour la vitrine est gardé à part (cfg.vitrine.wa)');
t(await p.evaluate(() => DB.cfg.tel) === '677112233', 'cfg.tel reste celui du patron (il reconnaît le propriétaire)');
// Le message partagé.
const msg = await p.evaluate(() => _vitMessage());
t(msg.includes('https://myboutiq.online/b/' + premier) && /commande sur WhatsApp/.test(msg), 'le message de partage porte le lien : « ' + msg.slice(0, 70) + '… »');

// ── 2. Fusion et nettoyage ──
const f = await p.evaluate(() => {
  const loc = JSON.parse(JSON.stringify(DB));
  const ancien = JSON.parse(JSON.stringify(DB)); ancien.cfg.vitrine = { on: false, slug: loc.cfg.vitrine.slug, t: loc.cfg.vitrine.t - 5000 };
  const recent = JSON.parse(JSON.stringify(DB)); recent.cfg.vitrine = { on: false, slug: loc.cfg.vitrine.slug, t: loc.cfg.vitrine.t + 5000 };
  const a = mergeDB(ancien, JSON.parse(JSON.stringify(loc)));       // le serveur a une vieille copie
  const r = mergeDB(JSON.parse(JSON.stringify(loc)), recent);       // un autre téléphone a éteint après
  const piege = JSON.parse(JSON.stringify(DB)); piege.cfg.vitrine = { on: true, slug: '"><script>x</script>', t: 1 };
  const m = migrateDBData(piege);
  const bizarre = JSON.parse(JSON.stringify(DB)); bizarre.cfg.vitrine = { on: 'oui', slug: 'ok-slug-123', t: 'x', wa: '+33 6<b>12 34 56 78' };
  const m2 = migrateDBData(bizarre);
  return { a: a.cfg.vitrine.on, r: r.cfg.vitrine.on, m: m.cfg.vitrine, m2: m2.cfg.vitrine };
});
t(f.a === true, 'fusion : la vieille copie du serveur ne rééteint pas la vitrine qu\'on vient d\'allumer');
t(f.r === false, 'fusion : le choix plus récent d\'un autre téléphone l\'emporte');
t(f.m == null, 'migrateDBData jette un slug piégé');
t(f.m2 && f.m2.on === false && f.m2.slug === 'ok-slug-123' && f.m2.wa === '33612345678' && f.m2.t === 0, 'migrateDBData remet en forme : on booléen, wa en chiffres, t nombre');
await ctx.close();

// ── 3. Ni vendeur, ni démo ──
const { p: pv, ctx: cv } = await ouvrirCaisse(b, port, nouvelleBoutique(), { vendeur: 'Paul' });
await pv.evaluate(() => ouvrirVitrine());
t(!(await pv.evaluate(() => document.getElementById('ov-vitrine').classList.contains('show'))), 'un vendeur ne peut pas ouvrir la vitrine');
await cv.close();
const dbd = nouvelleBoutique(); dbd.cfg.demo = true;
const { p: pd, ctx: cd } = await ouvrirCaisse(b, port, dbd);
await pd.evaluate(() => ouvrirVitrine());
t(!(await pd.evaluate(() => document.getElementById('ov-vitrine').classList.contains('show'))), 'la boutique de démonstration n\'a pas de vitrine');
await cd.close();

// ── 4. La page publique ──
const VIT = {
  nom: 'Chic <img src=x onerror="window.__pwn=1"> Akwa', tel: '677112233', cc: '237', pays: 'Cameroun', sym: 'F', iso: 'XAF', lang: 'fr',
  livraison: 'Akwa 1 000 F', horaires: '8 h - 20 h', paiement: ['orange', 'mtn'], invite: 'AB12CD',
  articles: [
    { nm: 'Robe rouge', cat: 'Robes', px: 8000, ok: true, img: 'https://bbncilovxzkcvlxvoqtg.supabase.co/storage/v1/object/public/APP/x.jpg' },
    { nm: 'Riz </script><script>window.__pwn=2</script>', cat: 'Vivres', px: 700, um: 'kg', ok: false, img: 'javascript:alert(1)' },
    { nm: 'Chaussure', cat: 'Robes', ok: true, vr: [{ nm: '38', px: 15000, ok: false }, { nm: '40', px: 16000, ok: true }] },
  ],
};
async function page(url, reponse) {
  const c = await b.newContext({ locale: 'fr-FR' });
  const q = await c.newPage();
  const errs = []; q.on('pageerror', e => errs.push(e.message.slice(0, 160)));
  await couperInternet(q, port);
  const appels = [];
  await q.route('**/rest/v1/rpc/vitrine_lire', (r) => { appels.push(JSON.parse(r.request().postData() || '{}')); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(reponse) }); });
  await q.goto(`http://127.0.0.1:${port}${url}`); await q.waitForTimeout(900);
  return { c, q, errs, appels };
}
let w = await page('/b/chic-akwa-k3q9', VIT);
t(w.appels.length === 1 && w.appels[0].p_slug === 'chic-akwa-k3q9', '/b/<slug> demande vitrine_lire avec ce slug, et rien d\'autre');
let r = await w.q.evaluate(() => ({ nom: document.getElementById('v-nom').textContent, title: document.title, pwn: window.__pwn, imgs: [...document.images].map(i => i.getAttribute('src')),
  cartes: document.querySelectorAll('.art').length, onerr: document.querySelectorAll('[onerror]').length, scripts: document.querySelectorAll('script:not([type])').length,
  infos: document.getElementById('v-infos').textContent, dispo: [...document.querySelectorAll('.dispo')].map(x => x.textContent), px: [...document.querySelectorAll('.px')].map(x => x.textContent),
  crea: document.getElementById('v-crea') && document.getElementById('v-crea').getAttribute('href'), ecrire: document.getElementById('v-ecrire').getAttribute('href') }));
t(r.cartes === 3 && /Chic/.test(r.nom) && /Chic/.test(r.title), 'la page montre la boutique et ses 3 articles (titre : « ' + r.title.slice(0, 50) + ' »)');
t(r.pwn === undefined && r.onerr === 0 && r.scripts === 1, 'nom piégé et « </script> » dans un nom : rien ne s\'exécute, aucune balise ajoutée');
t(r.imgs.length === 1 && /supabase\.co\/storage/.test(r.imgs[0]), 'seule l\'image de notre stockage s\'affiche ; « javascript: » est refusée');
t(/8 h - 20 h/.test(r.infos) && /Orange Money/.test(r.infos) && /Akwa 1 000 F/.test(r.infos), 'horaires, livraison et paiement sont montrés');
t(r.dispo[0] && /En stock/.test(r.dispo[0]) && /Sur commande/.test(r.dispo[1]), '« En stock » / « Sur commande » — jamais « épuisé »');
t(/8 000 F/.test(r.px[0]) && /dès/.test(r.px[2]) && /15 000/.test(r.px[2]), 'les prix se lisent comme dans la caisse (« 8 000 F ») ; plusieurs sortes : « dès 15 000 F »');
t(r.crea === '/index.html?entrer=nouveau&src=vitrine&p=AB12CD', '« Vous aussi ? » mène droit à la création, avec le code d\'invitation du reçu');
t(r.ecrire === 'https://wa.me/237677112233', '« Écrire à la boutique » ouvre WhatsApp avec l\'indicatif du pays ajouté');
// La commande.
await w.q.click('.art[data-i="0"] [data-q="1"]'); await w.q.click('.art[data-i="0"] [data-q="1"]');
await w.q.click('.art[data-i="1"] [data-q="1"]');
await w.q.click('.art[data-i="2"] [data-q="1"]');           // plusieurs sortes : il faut choisir d'abord
const sansSorte = await w.q.evaluate(() => document.getElementById('v-cmd').textContent);
await w.q.click('.art[data-i="2"] [data-s="1"]');
r = await w.q.evaluate(() => ({ href: document.getElementById('v-cmd').getAttribute('href'), txt: document.getElementById('v-cmd').textContent }));
const texte = decodeURIComponent((r.href.split('?text=')[1] || ''));
t(/16\u202f350 F/.test(sansSorte), 'chaussure sans taille : rien n\'est ajouté, la page demande la sorte');
t(r.href.startsWith('https://wa.me/237677112233?text='), 'le bouton ouvre WhatsApp vers le numéro de la boutique');
t(/2 × Robe rouge — 16 000 F/.test(texte) && /0,5 kg × Riz/.test(texte) && /1 × Chaussure \(40\) — 16 000 F/.test(texte), 'le message dit les quantités, le riz au demi-kilo et la taille choisie');
t(/Total : 32 350 F/.test(texte) && /vu sur ta vitrine MyBoutiQ/.test(texte), 'le total est juste (16 000 + 350 + 16 000 = 32 350 F) et le message dit d\'où il vient');
t(/32 350 F/.test(r.txt) && /Commander sur WhatsApp/.test(r.txt), 'la barre du bas montre le total avant d\'ouvrir WhatsApp');
// Le balisage.
const ld = await w.q.evaluate(() => { const x = document.getElementById('v-ld'); return x ? x.textContent : ''; });
let j = null; try { j = JSON.parse(ld); } catch (e) { /* invalide */ }
t(j && j['@type'] === 'Store' && j.hasOfferCatalog.itemListElement.length === 3, 'JSON-LD valide : une boutique (Store) et ses 3 produits');
const o = j && j.hasOfferCatalog.itemListElement;
t(o && o[0].offers.price === '8000' && o[0].offers.priceCurrency === 'XAF' && /InStock$/.test(o[0].offers.availability) && /PreOrder$/.test(o[1].offers.availability), 'chaque offre a son prix, sa devise ISO (XAF) et sa disponibilité');
t(!/<\/script/i.test(ld) && j && j.telephone === '+237677112233', '« </script> » d\'un nom est échappé dans le JSON-LD ; le téléphone est au format international');
t(w.errs.length === 0, 'aucune erreur dans la page' + (w.errs.length ? ' : ' + w.errs[0] : ''));
await w.c.close();
// Vitrine éteinte ou lien faux.
w = await page('/b/chic-akwa-zzzz', null);
t(/introuvable/i.test(await w.q.evaluate(() => document.getElementById('v-nom').textContent)) && !(await w.q.evaluate(() => document.querySelectorAll('.art').length)), 'vitrine éteinte ou inconnue : « Vitrine introuvable », rien d\'autre');
await w.c.close();
w = await page('/b/ab', VIT);
t(w.appels.length === 0, 'un lien mal formé ne demande même pas le serveur');
await w.c.close();
// En anglais, pour une boutique anglophone.
w = await page('/b/shop-lagos-abc123', { ...VIT, nom: 'Mama Shop', lang: 'en', sym: '₦', iso: 'NGN', cc: '234', tel: '08031234567' });
r = await w.q.evaluate(() => ({ px: document.querySelector('.px').textContent, ecrire: document.getElementById('v-ecrire').getAttribute('href'), dispo: document.querySelector('.dispo').textContent }));
t(/^₦ 8 000/.test(r.px) && /In stock/.test(r.dispo), 'boutique du Nigeria : « ₦ 8 000 », « In stock »');
t(r.ecrire === 'https://wa.me/2348031234567', 'le 0 du début est remplacé par l\'indicatif (234)');
await w.c.close();

// ── 5. La fonction SQL : ce qui sort ──
const sql = fs.readFileSync(new URL('../../base-de-donnees/2026-12-06-vitrine-publique.sql', import.meta.url), 'utf8');
const corps = sql.slice(sql.indexOf('create or replace function'));
// Les clés construites : « 'nm', … » — pas les lectures « a->>'stk', a->>'stk0' ».
const cles = [...corps.matchAll(/(?<!->>)'([A-Za-z_]+)',\s/g)].map(m => m[1]);
t(cles.includes('nm') && cles.includes('px') && cles.includes('tel'), 'le banc lit bien les clés construites (' + cles.length + ')');
t(['pa', 'pxMin', 'code', 'pin', 'clients', 'ventes', 'stk', 'credit'].every(k => !cles.includes(k)), 'vitrine_lire ne construit aucune clé pa, pxMin, code, pin, clients, ventes, stk, credit');
t(/on' = 'true'/.test(corps) && /security definer/.test(corps) && /set search_path = public/.test(corps), 'seulement les vitrines allumées ; security definer avec search_path fixé');
t(/revoke all on function public\.vitrine_lire\(text\) from public/.test(corps) && /grant execute on function public\.vitrine_lire\(text\) to anon, authenticated/.test(corps), 'droits explicites : retirés à public, donnés seulement à anon et authenticated');

await b.close(); s.close();
fin();
