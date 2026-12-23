// t397 — LES COMMANDES DE MYVENDEUR DANS LA CAISSE (24.90, « go pour tout »).
// Un client commande sur WhatsApp ; le serveur PROPOSE (faux serveur ici,
// dans la page). On vérifie : la pastille « 💬 » n'apparaît que si
// MyVendeur est allumé ; « Préparer » remplit le panier AU PRIX NÉGOCIÉ et
// ouvre la feuille « À livrer » remplie ; la confirmation passe par la
// vraie vente à crédit de la 24.85 (stock, total, livraison) et marque la
// proposition faite ; un article absent ne fabrique rien ; le texte venu du
// serveur est échappé.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, stock } from './caisse.mjs';
const { t, fin } = compteur('t397');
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
const ID1 = '11111111-1111-4111-8111-111111111111', ID2 = '22222222-2222-4222-8222-222222222222', ID3 = '33333333-3333-4333-8333-333333333333';
const props = [
  { id: ID1, type: 'commande', cree_le: '2026-12-04', data: { id: 'wa_1', tel: '237677555444', nom: '<img src=x onerror="window.__xss=1">Paul', nomWhatsApp: 'Paul', livraison: 'Akwa, derrière la pharmacie', total: 1750,
    lignes: [{ id: 2, vid: null, nm: 'Riz', qte: 2, px: 550, pxAffiche: 600 }, { id: 3, vid: null, nm: 'Savon Azur', qte: 1, px: 650, pxAffiche: 650 }] } },
  { id: ID2, type: 'main', cree_le: '2026-12-04', data: { tel: '237699111222', nom: 'Awa', raison: 'reclamation', resume: 'Savon reçu abîmé' } },
  { id: ID3, type: 'commande', cree_le: '2026-12-04', data: { tel: '237655000111', nom: 'Jo', total: 900, lignes: [{ id: 99, vid: null, nm: 'Article supprimé', qte: 1, px: 900, pxAffiche: 900 }] } },
];
const pastille = () => p.evaluate(() => { const b = document.querySelector('#cote-bar .agt-pa'); const bar = document.getElementById('cote-bar'); return b && !bar.hidden ? b.textContent.replace(/\s/g, '') : null; });
await p.evaluate(() => majCote());
t(await pastille() === null, 'MyVendeur éteint : pas de pastille 💬');

await p.evaluate(p0 => {
  window.__agt.rep.etat = { s: 200, j: { ok: true, allume: true, payant: false, reste_jour: 300, message: 'gratuit' } };
  window.__agt.rep.propositions = { s: 200, j: { ok: true, propositions: p0 } };
  window.__agt.rep.traiter = (c) => ({ s: 200, j: { ok: true } });
}, props);
await p.evaluate(() => agentEtat(true)); await p.waitForTimeout(300);
t(await pastille() === '💬3', 'MyVendeur allumé : la pastille « 💬 3 » sur la caisse (2 commandes + 1 client qui veut le patron)');
await p.evaluate(() => ouvrirCommandesWhatsApp()); await p.waitForTimeout(200);
const vue = await p.evaluate(() => ({ cartes: document.querySelectorAll('#agc-liste .agc-c').length, html: document.getElementById('agc-liste').innerHTML, txt: document.getElementById('agc-liste').innerText }));
t(vue.cartes === 3 && /Akwa, derrière la pharmacie/.test(vue.txt) && /négocié/.test(vue.txt) && /Savon reçu abîmé/.test(vue.txt), 'la liste : la commande (avec « négocié » et l\'adresse), le client qui veut le patron');
t(await p.evaluate(() => !window.__xss) && vue.html.includes('&lt;img'), '⚠️ un nom piégé venu du serveur est échappé');

// Préparer : panier au prix négocié, feuille « À livrer » remplie.
const stk2 = await stock(p, 2), stk3 = await stock(p, 3);
await p.evaluate(id => { localStorage.setItem('mb_cmd_mode', 'retrait'); agtPreparer(id); }, ID1); await p.waitForTimeout(300);   // 25.23 : son dernier geste était « il vient chercher »
const prep = await p.evaluate(() => ({ total: calcTotal(), riz: panier['2-0'], savon: panier['3-0'], ouvert: document.getElementById('ov-liv-new').classList.contains('show'),
  nm: document.getElementById('liv-nm').value, tel: document.getElementById('liv-tel').value, adr: document.getElementById('liv-adr').value, ok: document.getElementById('liv-ok').getAttribute('onclick') }));
t(prep.riz === 2 && prep.savon === 1 && prep.total === 1750, 'le panier : 2 Riz au prix négocié (550) + 1 Savon = 1 750 (au lieu de 1 850) — total ' + prep.total);
t(prep.ouvert && /Paul/.test(prep.nm) && prep.tel.replace(/\D/g, '') === '237677555444' && prep.adr === 'Akwa, derrière la pharmacie', 'la feuille « À livrer » s\'ouvre remplie : client, numéro WhatsApp, adresse');
t(prep.ok === 'agtValiderLivraison()', 'le bouton de la feuille confirme ET marque la commande WhatsApp comme faite');
await p.evaluate(() => { document.getElementById('liv-nm').value = 'Paul'; });
await p.evaluate(() => agtValiderLivraison()); await p.waitForTimeout(800);
const apres = await p.evaluate(() => { const c = (DB.livraisons || [])[DB.livraisons.length - 1]; const v = c && DB.ventes.find(x => x.id === c.venteId);
  return { n: (DB.livraisons || []).length, adr: c && c.adresse, total: v && v.total, mode: v && v.paiement && v.paiement.mode, traite: window.__agt.appels.filter(a => a.action === 'traiter').map(a => a.id + ':' + a.statut) }; });
t(apres.n === 1 && apres.total === 1750 && apres.mode === 'credit' && apres.adr === 'Akwa, derrière la pharmacie', 'confirmé : une vraie vente « À livrer » à crédit de 1 750 F, avec l\'adresse');
t(await stock(p, 2) === stk2 - 2 && await stock(p, 3) === stk3 - 1, 'le stock sort par la vraie caisse (Riz −2, Savon −1)');
t(apres.traite.includes(ID1 + ':appliquee'), 'la proposition est marquée « faite » au serveur');
t(await pastille() === '💬2', 'la pastille descend à 💬 2');

// Un article qui n'existe plus : rien n'est fabriqué.
const nv = await p.evaluate(() => DB.ventes.length);
await p.evaluate(id => agtPreparer(id), ID3); await p.waitForTimeout(200);
t(await p.evaluate(n => panierVide() && DB.ventes.length === n && !document.getElementById('ov-liv-new').classList.contains('show') && __toasts.some(x => /Pas possible/.test(x)), nv), 'un article absent de la boutique : « pas possible », panier vide, aucune vente');
// Le client qui veut le patron : répondre ouvre WhatsApp sur lui, « vu » le retire.
await p.evaluate(() => { window.__ouv = []; window.open = (u) => { window.__ouv.push(String(u)); return null; }; });
await p.evaluate(id => agtRepondreClient(id), ID2);
t(await p.evaluate(() => window.__ouv[0] === 'https://wa.me/237699111222'), '« 💬 Répondre » ouvre WhatsApp sur ce client');
await p.evaluate(id => agtTraiter(id, 'appliquee'), ID2);
await p.evaluate(id => agtTraiter(id, 'refusee'), ID3);
t(await pastille() === null && await p.evaluate(() => window.__agt.appels.some(a => a.action === 'traiter' && a.statut === 'refusee')), '« Vu » et « Refuser » : plus rien en attente, la pastille disparaît');
t(!errs.length, 'aucune erreur dans la page' + (errs.length ? ' : ' + errs[0] : ''));
await b.close(); s.close();
fin();
