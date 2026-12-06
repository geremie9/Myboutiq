// t398 — MYVENDEUR PERÇU COMME UN VENDEUR QUI RAPPORTE (24.94, « go 1, 2 et 3 »).
// Le patron, 04/12/2026 : « qu'est-ce qui manque pour qu'il soit perçu comme
// un vendeur bénéfique ? ». On vérifie, dans la vraie caisse :
//  1. « Régler mon vendeur » : prénom, tu/vous, remise montrée sur un VRAI
//     article, livraison, paiement, missions — rangé dans DB.cfg.agent, et
//     relu par le cerveau du serveur (infosBoutique) tel quel.
//  2. Le bilan en francs : une commande WhatsApp préparée porte la marque de
//     MyVendeur ; « Cette semaine, MyVendeur t'a fait vendre … » ; la ligne
//     de Rapports ; le résumé envoyé à l'assistant du patron ; une vente
//     annulée ne compte plus.
//  3. La notification touchée ouvre la feuille des commandes (app ouverte :
//     message du service worker ; app fermée : /index.html?cmdwa).
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, ligneRapport, nombre } from './caisse.mjs';
import { infosBoutique, reglages } from '../../supabase/functions/agent/cerveau.js';
const { t, fin } = compteur('t398');
const { s, port } = await serveur();
const b = await chromium.launch();
const { p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique());
await p.evaluate(() => {
  window.__agt = { appels: [], rep: {} };
  const vrai = window.fetch;
  window.fetch = async (u, o) => {
    if (String(u).includes('/functions/v1/agent')) {
      const c = JSON.parse(o.body); window.__agt.appels.push(c);
      const r = typeof window.__agt.rep[c.action] === 'function' ? window.__agt.rep[c.action](c) : (window.__agt.rep[c.action] || { s: 503, j: { ok: false, motif: 'ferme' } });
      return new Response(JSON.stringify(r.j), { status: r.s, headers: { 'Content-Type': 'application/json' } });
    }
    return vrai(u, o);
  };
  try { localStorage.removeItem('myboutiq_agent'); } catch (e) {}
  _agt = { allume: false, ts: 0, code: '', message: '' }; _agtProps = [];
});

// ── 1. Régler mon vendeur ──
await p.evaluate(() => ouvrirReglagesVendeur());
t(await p.evaluate(() => !document.getElementById('ov-agt-regl').classList.contains('show') && __toasts.some(x => /pas encore ouvert/.test(x))), 'MyVendeur éteint : la feuille ne s\'ouvre pas, on le dit');
const ID1 = '11111111-1111-4111-8111-111111111111';
const props = [{ id: ID1, type: 'commande', cree_le: '2026-12-04', data: { id: 'wa_1', tel: '237677555444', nom: 'Paul', livraison: 'Akwa', total: 1750,
  lignes: [{ id: 2, vid: null, nm: 'Riz', qte: 2, px: 550, pxAffiche: 600 }, { id: 3, vid: null, nm: 'Savon Azur', qte: 1, px: 650, pxAffiche: 650 }] } }];
await p.evaluate(p0 => {
  window.__agt.rep.etat = { s: 200, j: { ok: true, allume: true, payant: false, reste_jour: 300, message: 'gratuit' } };
  window.__agt.rep.propositions = { s: 200, j: { ok: true, propositions: p0 } };
  window.__agt.rep.traiter = () => ({ s: 200, j: { ok: true } });
}, props);
await p.evaluate(() => agentEtat(true)); await p.waitForTimeout(300);
t(await p.evaluate(() => [...document.querySelectorAll('.agt-entree')].some(e => /Régler mon vendeur/.test(e.textContent) && e.style.display !== 'none')), 'MyVendeur allumé : « ⚙️ Régler mon vendeur » apparaît dans Réglages');
await p.evaluate(() => ouvrirReglagesVendeur()); await p.waitForTimeout(150);
const f0 = await p.evaluate(() => ({ ouvert: document.getElementById('ov-agt-regl').classList.contains('show'),
  remise: [...document.querySelectorAll('#agr-remise button')].map(x => x.textContent + (x.classList.contains('on') ? '*' : '')),
  ex: document.getElementById('agr-remise-ex').textContent,
  mis: [...document.querySelectorAll('#agr-mis button')].map(x => x.textContent.split(/\d| gratuit| bientôt/)[0].trim() + (x.classList.contains('on') ? '*' : '') + (x.disabled ? '!' : '')) }));
t(f0.ouvert && f0.remise.join('|') === 'Pas de remise|5 %|10 %*|15 %|20 %', 'la feuille s\'ouvre ; remise 10 % par défaut (comme le serveur) : ' + f0.remise.join(' '));
t(/→ jamais moins de/.test(f0.ex) && /\d/.test(f0.ex), 'la remise se montre sur un VRAI article de la boutique : « ' + f0.ex + ' »');
// 25.01 : la relance du jour est ouverte (cochable, pas cochée) ; rendez-vous et promos restent « bientôt ».
const relance = f0.mis.find(m => /Relancer/.test(m)) || '';
t(f0.mis[0].endsWith('*!') && f0.mis[1].endsWith('*') && f0.mis[2].endsWith('*') && !/[*!]$/.test(relance) && f0.mis.slice(3).filter(m => m !== relance).every(m => m.endsWith('!')),
  'missions : répondre (toujours), commandes et bilan cochés ; relances ouvertes mais pas cochées ; rendez-vous, promos « bientôt » ' + f0.mis.join(' '));
// Le patron règle : 20 %, livraison dictée/tapée (piégée), Orange + à la livraison, plus de commandes.
await p.evaluate(() => {
  document.querySelectorAll('#agr-remise button')[4].click();
  document.querySelectorAll('#agr-ton button')[2].click();
  document.getElementById('agr-prenom').value = 'Grâce';
  document.getElementById('agr-liv').value = 'Akwa 1 000 F, Bonamoussadi 1 500 F <img src=x onerror="window.__xss=1">';
  document.getElementById('agr-hor').value = '8 h – 20 h';
  const pay = [...document.querySelectorAll('#agr-pay button')]; pay[1].click(); pay[4].click();
  const mis = [...document.querySelectorAll('#agr-mis button')]; mis[1].click();
});
const ex20 = await p.evaluate(() => document.getElementById('agr-remise-ex').textContent);
t(ex20 !== f0.ex, 'l\'exemple suit la remise choisie : « ' + ex20 + ' »');
await p.evaluate(() => agtReglagesEnregistrer());
const a = await p.evaluate(() => JSON.parse(localStorage.getItem('myboutiq_v6')).cfg.agent);
t(a.remiseMax === 20 && a.ton === 'vous' && a.prenom === 'Grâce' && a.horaires === '8 h – 20 h' && JSON.stringify(a.paiement) === '["orange","livraison"]' && JSON.stringify(a.missions) === '["repondre","bilan"]',
  'enregistré dans la boutique (et dans le téléphone) : ' + JSON.stringify({ r: a.remiseMax, ton: a.ton, pay: a.paiement, mis: a.missions }));
t(!/[<>]/.test(a.livraison) && /Bonamoussadi 1 500 F/.test(a.livraison) && await p.evaluate(() => !window.__xss), '⚠️ les chevrons tapés sont retirés, rien ne s\'exécute');
// Ce que le SERVEUR en fait : le même DB passé au cerveau.
const dbServeur = await p.evaluate(() => JSON.parse(JSON.stringify(DB)));
const rg = reglages(dbServeur);
t(rg.remiseMax === 20 && rg.ton === 'vous' && rg.prenom === 'Grâce' && JSON.stringify(rg.missions) === '["repondre","bilan"]', 'le cerveau du serveur lit les mêmes réglages (remise 20 %, vous, Grâce, sans commandes)');
t(/Livraison : Akwa 1 000 F, Bonamoussadi 1 500 F/.test(rg.infos) && /Paiement : Orange Money, paiement à la livraison/.test(rg.infos) && /Horaires : 8 h – 20 h/.test(rg.infos), 'et le vendeur sait livrer et encaisser : « ' + rg.infos + ' »');
// Rouverte : tout est là.
await p.evaluate(() => ouvrirReglagesVendeur()); await p.waitForTimeout(100);
const f1 = await p.evaluate(() => ({ pre: document.getElementById('agr-prenom').value, on: [...document.querySelectorAll('#agr-remise button.on,#agr-pay button.on,#agr-ton button.on')].map(x => x.textContent) }));
t(f1.pre === 'Grâce' && f1.on.slice().sort().join('|') === ['Il vouvoie', '20 %', '🟠 Orange Money', '🛵 À la livraison'].sort().join('|'), 'rouverte, la feuille montre ce qui est enregistré : ' + f1.on.join(', '));
await p.evaluate(() => closeSheet('ov-agt-regl'));
// Depuis l'essai : « ⚙️ Régler » est là où le patron vient de voir son vendeur répondre.
t(await p.evaluate(() => !!document.querySelector('#ov-agt-essai [onclick*="ouvrirReglagesVendeur"]')), 'la feuille « Essayer mon vendeur » a son bouton « ⚙️ Régler »');

// ── 2. Le bilan en francs ──
await p.evaluate(() => agtChargerPropositions(true)); await p.waitForTimeout(200);
await p.evaluate(() => ouvrirCommandesWhatsApp()); await p.waitForTimeout(200);
t(await p.evaluate(() => document.getElementById('agc-bilan').innerHTML === ''), 'aucune commande WhatsApp vendue : pas de bandeau (rien à vanter)');
await p.evaluate(id => agtPreparer(id), ID1); await p.waitForTimeout(300);
await p.evaluate(() => agtValiderLivraison()); await p.waitForTimeout(800);
const c = await p.evaluate(() => { const c = DB.livraisons[DB.livraisons.length - 1]; return { agt: c.agt, maj: c.maj, stocke: JSON.parse(localStorage.getItem('myboutiq_v6')).livraisons.slice(-1)[0].agt }; });
t(c.agt === 1 && c.stocke === 1 && c.maj > 0, 'la commande préparée porte la marque de MyVendeur (c.agt), enregistrée, avec maj pour la fusion');
// Une vente au comptoir, sans WhatsApp, ne compte pas.
await p.evaluate(async () => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); viderPanier(); addPanier(DB.articles.find(a => a.id === 4), 0); ouvrirPanier(); ouvrirLivraisonNouvelle();
  document.getElementById('liv-nm').value = 'Brenda'; await validerLivraison(); });
await p.waitForTimeout(400);
const bil = await p.evaluate(() => agtBilan(7));
t(bil.n === 1 && bil.total === 1750, 'agtBilan(7) : 1 commande, 1 750 F — la livraison faite à la main n\'y est pas ' + JSON.stringify(bil));
await p.evaluate(() => ouvrirCommandesWhatsApp()); await p.waitForTimeout(200);
const band = await p.evaluate(() => document.getElementById('agc-bilan').innerText);
t(/Cette semaine, MyVendeur t'a fait vendre/.test(band) && nombre(band.split('vendre')[1].split('(')[0]) === 1750 && /1 commande/.test(band), 'le bandeau : « ' + band.replace(/\s+/g, ' ') + ' »');
const res = await p.evaluate(() => JSON.parse(localStorage.getItem('myboutiq_v6')).resume.myvendeur);
t(res && res.n === 1 && res.total === 1750, 'le résumé envoyé à l\'assistant du patron sur WhatsApp porte le même chiffre');
await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); navTo('rapports', null); });
await p.waitForTimeout(300);
t(nombre(await ligneRapport(p, 'vendu par MyVendeur')) === 1750 && nombre(await ligneRapport(p, 'Vendu en livraison')) > 1750, 'Rapports : « 🤖 Dont vendu par MyVendeur » 1 750, sous « Vendu en livraison »');
// La vente annulée : MyVendeur ne s'en vante plus.
await p.evaluate(() => { const c = DB.livraisons.find(x => x.agt); ventAnnulEnCours = c.venteId; confirmerAnnulVente(); });
await p.waitForTimeout(300);
t(await p.evaluate(() => agtBilan(7).n === 0 && _agtBilanHtml() === ''), 'vente annulée : elle ne compte plus dans ce que MyVendeur a fait vendre');

// ── 3. La notification touchée ──
await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show'));
  navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { mb: 'notif', u: '/index.html?cmdwa' } })); });
await p.waitForTimeout(300);
t(await p.evaluate(() => document.getElementById('ov-agt-cmds').classList.contains('show')), 'app ouverte : la notification touchée ouvre « Commandes WhatsApp »');
await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show'));
  navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { mb: 'notif', u: '/index.html' } })); });
await p.waitForTimeout(200);
t(await p.evaluate(() => !document.getElementById('ov-agt-cmds').classList.contains('show')), 'une autre notification (tournée du matin) n\'ouvre rien de plus');
// App fermée : /index.html?cmdwa, la boutique en mémoire, MyVendeur allumé.
await p.goto(`http://127.0.0.1:${port}/index.html?cmdwa`); await p.waitForTimeout(3500);
const z = await p.evaluate(() => ({ ouvert: document.getElementById('ov-agt-cmds').classList.contains('show'), url: location.pathname + location.search }));
t(z.ouvert && z.url === '/index.html', 'app fermée : /index.html?cmdwa ouvre la feuille, et l\'adresse redevient /index.html (un rechargement ne la rouvre pas) ' + JSON.stringify(z));
t(!errs.length, 'aucune erreur dans la page' + (errs.length ? ' : ' + errs[0] : ''));
await b.close(); s.close();
fin();
