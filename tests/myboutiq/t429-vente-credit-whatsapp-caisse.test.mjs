// t429 — 25.01 : LA VENTE À CRÉDIT PRÉPARÉE SUR WHATSAPP PASSE PAR LA VRAIE
// CAISSE. « Bertin a pris 2 huiles à crédit, avant vendredi » : la commande
// attend dans « Commandes WhatsApp » ; un appui remplit le panier, choisit le
// client et le crédit ; le patron touche Encaisser. Reçu, stock, dette :
// les fonctions de toujours. Plus : le badge « Payé » (l'opérateur, jamais une
// capture) et la mission « Relancer les clients » qu'on peut cocher.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t429');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();
d.clients.push({ id: 2, nm: 'Bertin', tel: '699222222', credit: 1000, points: 0, hist: [] });
const { p, errs } = await ouvrirCaisse(b, port, d);

const av = await p.evaluate(() => ({ riz: getStk(DB.articles.find(a => a.id === 2)), dette: DB.clients.find(c => c.id === 2).credit, n: DB.ventes.length }));
const r = await p.evaluate(async () => {
  const appels = []; agentAppel = async (c) => { appels.push(c); return { s: 200, j: { ok: true } }; };
  _agtProps = [{ id: '33333333-3333-3333-3333-333333333333', type: 'commande', data: { source: 'patron', nom: 'Bertin', total: 1200, credit: { clientId: 2, echeance: '2026-12-11' },
    lignes: [{ id: 2, vid: null, nm: 'Riz', qte: 2, px: 600, pxAffiche: 600 }] } },
    { id: '44444444-4444-4444-4444-444444444444', type: 'commande', data: { nom: 'Awa', total: 3200, tel: '677111111', paye: { montant: 3200, operateur: 'Orange <b>' }, lignes: [{ id: 5, vid: null, nm: 'Lait Nido', qte: 1, px: 3200, pxAffiche: 3200 }] } }];
  document.getElementById('ov-agt-cmds').classList.add('show'); agtRendreCommandes();
  const html = document.getElementById('agc-liste').innerHTML, txt = document.getElementById('agc-liste').textContent;
  agtPreparerCredit('33333333-3333-3333-3333-333333333333');
  const panierAvant = JSON.parse(JSON.stringify(panier)), mode = pmntModeVente, cli = clientVente && clientVente.nm;
  await encaisser();
  document.querySelectorAll('.ov').forEach(x => x.classList.remove('show'));
  await new Promise(r => setTimeout(r, 1500));
  const v = DB.ventes[DB.ventes.length - 1];
  return { txt, b: (html.match(/<b>/g) || []).length, panierAvant, mode, cli, v: { mode: v.paiement.mode, du: v.paiement.du, clientId: v.clientId, total: v.total },
    dette: DB.clients.find(c => c.id === 2).credit, date: DB.clients.find(c => c.id === 2).date, riz: getStk(DB.articles.find(a => a.id === 2)), n: DB.ventes.length,
    traiter: appels.filter(a => a.action === 'traiter').map(a => a.id.slice(0, 4) + ':' + a.statut) };
});
t(/Vente à crédit préparée par toi sur WhatsApp/.test(r.txt) && /à payer avant le 11\/12\/2026/.test(r.txt) && /Enregistrer la vente à crédit/.test(r.txt), 'la carte dit « vente à crédit », l\'échéance, et le bouton « Enregistrer la vente à crédit »');
t(/💰 Payé 3\s200 FCFA/.test(r.txt.replace(/[  ]/g, ' ')) && /confirmé par l'opérateur/.test(r.txt) && /Orange <b>/.test(r.txt) && r.b === 0, 'le badge « Payé — confirmé par l\'opérateur » ; « Orange <b> » venu du serveur reste du texte');
t(r.panierAvant['2-0'] === 2 && r.mode === 'credit' && r.cli === 'Bertin', 'un appui : panier rempli (2 riz), mode crédit, client Bertin déjà choisi');
t(r.n === av.n + 1 && r.v.mode === 'credit' && r.v.clientId === 2 && r.v.total === 1200 && r.v.du === 1200, 'Encaisser : une VRAIE vente à crédit de 1 200, au nom de Bertin');
t(r.dette === av.dette + 1200 && r.riz === av.riz - 2, 'la dette monte (1 000 → 2 200) et le stock baisse (−2 riz), comme au comptoir');
t(r.date === '2026-12-11' && r.traiter.join(',') === '3333:appliquee', 'l\'échéance va sur la fiche du client, et la commande est marquée faite au serveur');

const mis = await p.evaluate(() => { agentAllume = () => true; DB.cfg.agent = { missions: ['repondre', 'commandes', 'bilan'] }; ouvrirReglagesVendeur();
  const btn = [...document.querySelectorAll('#agr-mis button')].find(x => /Relancer/.test(x.textContent)); const avant = !btn.disabled; btn.click();
  agtReglagesEnregistrer(); return { actif: avant, coche: DB.cfg.agent.missions.includes('relances') }; });
t(mis.actif && mis.coche, 'la mission « 🔁 Relancer les clients » se coche (elle n\'est plus « bientôt »)');
t(errs.length === 0, 'aucune erreur dans la page' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await b.close(); s.close();
fin();
