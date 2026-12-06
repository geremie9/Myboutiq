// t403 — DANS LA CAISSE : LE CARTON, LE KILO, LE MÉTIER, LES PHOTOS (24.97,
// 07/12/2026, « go pour tous les blocs de correction »).
// Une commande WhatsApp de 2 cartons de savon au prix de gros et de 2,5 kg
// de sucre se prépare par les VRAIS chemins de la caisse (_ajouterLot, comme
// le pavé) : bon total, bon stock. « Ton commerce » se règle dans « Régler
// mon vendeur » et le cerveau le lit. Les photos de l'essai s'affichent,
// jamais une adresse étrangère.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, stock } from './caisse.mjs';
import { profilDe } from '../../supabase/functions/agent/cerveau.js';
const { t, fin } = compteur('t403');
const { s, port } = await serveur();
const b = await chromium.launch();
const db = nouvelleBoutique();
db.articles.push({ id: 8, nm: 'Sucre en poudre', e: '🍚', cat: 'Alimentation', px: 900, pa: 700, stk0: 30, stk: 30, al: 0, vd: 0, vr: [], rt: true, um: 'kg' });
const { p, errs } = await ouvrirCaisse(b, port, db);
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
const ID = '44444444-4444-4444-8444-444444444444';
const props = [{ id: ID, type: 'commande', cree_le: '2026-12-07', data: { id: 'wa_7', tel: '237677555444', nom: 'Paul', livraison: 'Akwa', total: 28125,
  lignes: [{ id: 6, vid: null, nm: 'Savon Mont Claire — carton de 24', qte: 2, px: 13000, pxAffiche: 13000, gros: 24, mot: 'carton' },
           { id: 8, vid: null, nm: 'Sucre en poudre', qte: 2.5, px: 850, pxAffiche: 900, um: 'kg' }] } }];
await p.evaluate(p0 => {
  window.__agt.rep.etat = { s: 200, j: { ok: true, allume: true, payant: false, reste_jour: 300, message: 'gratuit' } };
  window.__agt.rep.propositions = { s: 200, j: { ok: true, propositions: p0 } };
  window.__agt.rep.traiter = () => ({ s: 200, j: { ok: true } });
}, props);
await p.evaluate(() => agentEtat(true)); await p.waitForTimeout(300);
await p.evaluate(() => agtChargerPropositions(true)); await p.waitForTimeout(200);

// ── 1. Le carton et le kilo ──
const s6 = await stock(p, 6), s8 = await stock(p, 8);
await p.evaluate(id => agtPreparer(id), ID); await p.waitForTimeout(400);
const pan = await p.evaluate(() => ({ total: calcTotal(), ouvert: document.getElementById('ov-liv-new').classList.contains('show'), cle6: panier['6-0'], cle8: panier['8-0'] }));
t(pan.ouvert && pan.cle6 === 48 && pan.cle8 === 2.5, 'le panier : 2 cartons = 48 savons (par le chemin du carton de la caisse), 2,5 kg de sucre ' + JSON.stringify(pan));
t(pan.total === 26000 + 2125, '2 cartons au prix de gros (2 × 13 000) + 2,5 kg au prix négocié (850 le kg) = 28 125 — total ' + pan.total);
await p.evaluate(() => { document.getElementById('liv-nm').value = 'Paul'; });
await p.evaluate(() => agtValiderLivraison()); await p.waitForTimeout(800);
const v = await p.evaluate(() => { const c = DB.livraisons[DB.livraisons.length - 1]; const x = DB.ventes.find(y => y.id === c.venteId); return { total: x && x.total, agt: c.agt }; });
t(v.total === 28125 && v.agt === 1, 'confirmé : la vraie vente « À livrer » de 28 125, marquée MyVendeur');
t(await stock(p, 6) === s6 - 48 && Math.abs(await stock(p, 8) - (s8 - 2.5)) < 1e-9, 'le stock sort par la vraie caisse : savon −48, sucre −2,5 kg');

// ── 2. « Ton commerce » ──
await p.evaluate(() => ouvrirReglagesVendeur()); await p.waitForTimeout(150);
const m0 = await p.evaluate(() => [...document.querySelectorAll('#agr-metier button')].map(x => x.textContent + (x.classList.contains('on') ? '*' : '')));
t(m0.length === 9 && m0[0] === '🛒 Alimentation, ménage*', 'neuf commerces à toucher ; celui de l\'inscription (boutique) déjà choisi : ' + m0.join(' · '));
await p.evaluate(() => { [...document.querySelectorAll('#agr-metier button')].find(x => /Pharmacie/.test(x.textContent)).click(); agtReglagesEnregistrer(); });
const dbS = await p.evaluate(() => JSON.parse(localStorage.getItem('myboutiq_v6')));
t(dbS.cfg.agent.metier === 'pharmacie' && profilDe(dbS) === 'pharmacie', 'Pharmacie choisie : enregistrée, et le cerveau du serveur la lit');

// ── 3. Les photos de l'essai ──
await p.evaluate(() => { window.__agt.rep.essai = { s: 200, j: { ok: true, texte: 'Voici le savon', recus: [], photos: [
  { url: 'https://bbncilovxzkcvlxvoqtg.supabase.co/storage/v1/object/public/APP/products/savon.jpg', legende: 'Savon <b>Mont</b> Claire — 600 FCFA' },
  { url: 'https://pirate.example/x.jpg', legende: 'pirate' }] } }; });
await p.evaluate(() => { closeSheet('ov-agt-regl'); ouvrirEssaiVendeur(); document.getElementById('age-txt').value = 'montre le savon'; return agtEssaiEnvoyer(); });
await p.waitForTimeout(300);
const ph = await p.evaluate(() => ({ imgs: [...document.querySelectorAll('#age-fil img')].map(i => i.getAttribute('src')), txt: document.getElementById('age-fil').innerHTML }));
t(ph.imgs.length === 1 && /savon\.jpg$/.test(ph.imgs[0]) && /Savon &lt;b&gt;Mont&lt;\/b&gt; Claire/.test(ph.txt) && !ph.imgs.some(u => /pirate/.test(u)),
  'l\'essai montre la photo de notre stockage (légende échappée) ; l\'adresse étrangère n\'est jamais chargée ' + JSON.stringify(ph.imgs));
t(!errs.length, 'aucune erreur dans la page' + (errs.length ? ' : ' + errs[0] : ''));
await b.close(); s.close();
fin();
