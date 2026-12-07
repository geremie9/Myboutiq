// t401 — LE LIEN PUBLIC DE MYVENDEUR (24.96, 06/12/2026).
// Le patron : « à travers juste un lien, n'importe qui arrive à tester ;
// mais l'agent te prévient : pour des réponses fluides, crée ta boutique » —
// « 10 messages par jour et 2000 tous » — « le nom de l'assistant doit être
// transformable en langue de l'utilisateur ».
// La vraie page /vendeur (réécriture Vercel), dans Chromium, avec un faux
// serveur à la place de la fonction `agent` (le vrai serveur est joué au
// banc t392). On vérifie : le nom dans la langue du téléphone, la boutique
// d'exemple annoncée, le rappel « crée ta boutique », la requête envoyée,
// le compteur, le refus du 11e message, l'échappement, la largeur 360 px.
import fs from 'node:fs';
import path from 'node:path';
import { chromium, serveur, compteur, couperInternet, RACINE } from './lib.mjs';
import { NOMS, nomVendeur, boutiqueDemo, rappel, messageRefus } from '../../supabase/functions/agent/demo.js';
import { reglages, vitrine } from '../../supabase/functions/agent/cerveau.js';
const { t, fin } = compteur('t401');
const J = (x) => JSON.stringify(x);

// ── 1. Le nom, le même côté page et côté serveur ──
const page = fs.readFileSync(path.join(RACINE, 'vendeur.html'), 'utf8');
const nomsPage = JSON.parse(page.match(/var NOMS=(\{[^;]*\});/)[1].replace(/([{,])([a-z]{2}):/g, '$1"$2":').replace(/'/g, '"'));
t(J(nomsPage) === J(NOMS), 'la page et le serveur ont le même tableau de noms (' + Object.keys(NOMS).length + ' langues)');
t(nomVendeur('fr-CM') === 'MyVendeur' && nomVendeur('en-US') === 'MySeller' && nomVendeur('zh-Hans-CN') === 'My店员' && nomVendeur('ar-EG') === 'My بائع' && nomVendeur('sw') === 'MyMuuzaji' && nomVendeur('xx') === 'MyVendeur' && nomVendeur('') === 'MyVendeur',
  'français, anglais, chinois, arabe, swahili ; une langue inconnue : MyVendeur');
// Le nom survit au nettoyage du prénom (cerveau.reglages) dans toutes les langues.
const abimes = Object.entries(NOMS).filter(([k, v]) => reglages(boutiqueDemo(k)).prenom !== v);
t(!abimes.length, 'chaque nom passe tel quel comme prénom du vendeur' + (abimes.length ? ' — abîmés : ' + J(abimes) : ''));
const v = vitrine(boutiqueDemo('fr'));
t(v.articles.length === 8 && v.cfg.infos.includes('Bonamoussadi') && v.cfg.infos.includes('Orange Money') && /exemple/.test(v.nom), 'la boutique d\'exemple : 8 articles, livraison, paiement, et son nom dit « exemple »');
t(rappel(5, 5, 'fr').includes('TA boutique') && rappel(9, 1, 'en').includes('1 message left') && rappel(3, 7, 'fr') === '' && /10 messages/.test(messageRefus('appareil', 'fr')) && /tomorrow/.test(messageRefus('global', 'en')),
  'les rappels écrits par le code : au 5e, au dernier ; rien entre les deux ; les refus dans la langue');

// ── 2. La vraie page ──
const { s, port } = await serveur();
const b = await chromium.launch();
async function ouvrir(locale, rep) {
  const ctx = await b.newContext({ locale, viewport: { width: 360, height: 740 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
  const envois = [];
  await couperInternet(p, port);
  await p.route('**/functions/v1/agent', async (r) => {
    const c = JSON.parse(r.request().postData() || '{}'); envois.push({ c, h: r.request().headers() });
    const x = rep(c, envois.length);
    await r.fulfill({ status: x.s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: J(x.j) });
  });
  await p.goto(`http://127.0.0.1:${port}/vendeur`); await p.waitForTimeout(400);
  // 25.03 : l'accueil demande d'abord SES prix ; la boutique d'exemple est derrière « Voir d'abord un exemple ».
  await p.click('#b-exemple'); await p.waitForTimeout(200);
  return { ctx, p, errs, envois };
}
let n = 0;
const repOk = (c, i) => ({ s: 200, j: { ok: true, nom: 'MyVendeur', reste: 10 - i,
  texte: i === 2 ? 'Voici <img src=x onerror="window.__xss=1"> la robe' : 'La robe pagne wax est à 8 000 F 😊' + (i === 5 ? '\n\n💡 Ici, c\'est une boutique d\'exemple. Avec TA boutique sur MyBoutiQ…' : ''),
  recus: i === 3 ? ['🧾 Chic Akwa — commande\n1 × Robe : 8 000 F\nReçu MyBoutiQ · myboutiq.online'] : [] } });
let o = await ouvrir('fr-CM', repOk);
let vue = await o.p.evaluate(() => ({ nom: document.getElementById('nom').textContent, fil: document.getElementById('fil').innerText, idees: document.querySelectorAll('#idees button').length,
  cta: document.getElementById('cta').getAttribute('href'), large: document.documentElement.scrollWidth, titre: document.title }));
t(vue.nom === 'MyVendeur' && /Je suis MyVendeur/.test(vue.fil) && /boutique d'EXEMPLE/.test(vue.fil) && /crée ta boutique/.test(vue.fil), 'téléphone en français : « Je suis MyVendeur… boutique d\'EXEMPLE », et dès l\'accueil : crée ta boutique pour TES prix');
// 25.02 : le bouton ouvre DIRECTEMENT « Ta boutique » (entrer=nouveau), et note d'où il vient (src).
t(vue.idees === 5 && vue.cta === '/index.html?entrer=nouveau&src=essaivendeur' && vue.large <= 360, '5 idées de questions à toucher, « Créer ma boutique » mène droit à la création, rien ne dépasse à 360 px');
await o.p.click('#idees button'); await o.p.waitForTimeout(300);
const e1 = o.envois[0];
t(e1 && e1.c.action === 'demo' && e1.c.texte === 'C\'est combien la robe rouge ?' && /^d[0-9a-f]{24}$/.test(e1.c.appareil) && e1.c.langue === 'fr-CM' && e1.h.apikey && !e1.h.authorization,
  'toucher une idée l\'envoie : action demo, un identifiant tiré au hasard, la langue, la clé publique seulement ' + J({ a: e1 && e1.c.appareil, l: e1 && e1.c.langue }));
t(/8 000 F/.test(await o.p.evaluate(() => document.getElementById('fil').innerText)) && (await o.p.textContent('#cpt')) === '9 messages', 'la réponse s\'affiche, le compteur dit « 9 messages »');
await o.p.fill('#txt', 'montre la robe'); await o.p.press('#txt', 'Enter'); await o.p.waitForTimeout(300);
t(await o.p.evaluate(() => !window.__xss && [...document.querySelectorAll('#fil .lui')].some(d => d.textContent.includes('<img src=x'))), '⚠️ un texte piégé venu du serveur s\'affiche en texte, rien ne s\'exécute');
await o.p.fill('#txt', 'je la prends'); await o.p.click('#env'); await o.p.waitForTimeout(300);
t(await o.p.evaluate(() => { const r = document.querySelector('#fil .recu'); return !!r && /Reçu MyBoutiQ/.test(r.textContent); }), 'le reçu signé s\'affiche à part, comme sur WhatsApp');
for (const m of ['et la bleue ?', 'ok']) { await o.p.fill('#txt', m); await o.p.press('#txt', 'Enter'); await o.p.waitForTimeout(250); }
t(/TA boutique sur MyBoutiQ/.test(await o.p.evaluate(() => document.getElementById('fil').innerText)), 'au 5e message, le rappel du serveur « crée TA boutique » est montré');
const id1 = o.envois[0].c.appareil;
await o.p.reload(); await o.p.waitForTimeout(400); await o.p.click('#b-exemple');
await o.p.click('#idees button'); await o.p.waitForTimeout(250);
t(o.envois[o.envois.length - 1].c.appareil === id1, 'le même téléphone garde le même identifiant (le compteur ne se remet pas à zéro en rechargeant)');
t(!o.errs.length, 'aucune erreur dans la page' + (o.errs.length ? ' : ' + o.errs[0] : ''));
await o.ctx.close();

// Le 11e message : refusé par le serveur, la page le dit.
o = await ouvrir('fr-FR', () => ({ s: 429, j: { ok: false, motif: 'appareil', message: 'C\'est fini pour aujourd\'hui (10 messages). Reviens demain, ou crée ta boutique sur MyBoutiQ pour essayer avec tes articles.' } }));
await o.p.fill('#txt', 'encore'); await o.p.press('#txt', 'Enter'); await o.p.waitForTimeout(300);
t(/C'est fini pour aujourd'hui \(10 messages\)/.test(await o.p.evaluate(() => document.getElementById('fil').innerText)) && (await o.p.textContent('#cpt')) === '0 message', 'le 11e message : « c\'est fini pour aujourd\'hui », compteur à 0');
await o.ctx.close();
// Sans clé au serveur : un message calme, pas une erreur.
o = await ouvrir('fr-FR', () => ({ s: 503, j: { ok: false, motif: 'ferme' } }));
await o.p.fill('#txt', 'bonjour'); await o.p.press('#txt', 'Enter'); await o.p.waitForTimeout(300);
t(/se repose/.test(await o.p.evaluate(() => document.getElementById('fil').innerText)), 'serveur fermé (pas encore de clé) : « le vendeur se repose », sans message d\'erreur');
await o.ctx.close();

// Les autres langues : le nom et la page suivent le téléphone.
o = await ouvrir('en-US', repOk);
vue = await o.p.evaluate(() => ({ nom: document.getElementById('nom').textContent, fil: document.getElementById('fil').innerText, lang: document.documentElement.lang, cta: document.getElementById('cta').textContent }));
t(vue.nom === 'MySeller' && /I am MySeller/.test(vue.fil) && vue.lang === 'en' && /Create my shop/.test(vue.cta), 'téléphone en anglais : « MySeller », la page en anglais');
await o.ctx.close();
o = await ouvrir('zh-CN', repOk);
vue = await o.p.evaluate(() => document.getElementById('nom').textContent);
await o.p.click('#idees button'); await o.p.waitForTimeout(250);
t(vue === 'My店员' && o.envois[0].c.langue.startsWith('zh'), 'téléphone en chinois : « My店员 », et la langue part au serveur (il répondra en chinois)');
await o.ctx.close();

await b.close(); s.close();
fin();
