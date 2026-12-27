// t462 — 25.34 : CE QUE LE PRO FAIT GAGNER.
// Le patron, le 27/12 : « Corrige alors MyBoutiQ », sur l'étude « comment
// faire payer ». Les dettes récupérées dans Ma journée, le relevé de ventes
// pour un prêteur, la carte Pro par ce qu'elle rapporte, les durées affichées.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t462');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();
const auj = new Date(), jj = x => String(x).padStart(2, '0');
const fr = x => jj(x.getDate()) + '/' + jj(x.getMonth() + 1) + '/' + x.getFullYear();
d.clients[0].credit = 4000;
d.clients[0].hist = [
  { date: fr(auj), type: 'payment', amt: 3000 },
  { date: fr(auj), ts: Date.now(), type: 'payment', amt: 2000, annul: true },     // annulé : ne compte pas
  { date: '01/01/2020', type: 'payment', amt: 9999 },                            // trop vieux
];
d.ventes = [{ id: 'v1', date: fr(auj), total: 12000, lignes: [] }, { id: 'v2', date: fr(auj), total: 500, annulee: true, clientId: 1, lignes: [] }];
// 25.37 — 500 F remboursés puis RENDUS quand la vente à crédit a été annulée
d.clients[0].hist.push({ date: fr(auj), ts: new Date().toISOString(), type: 'payment', amt: 500, mode: 'especes', enc: 'e1' });
d.encaissements = [{ id: 'r1', ts: new Date().toISOString(), date: fr(auj), clientId: null, amt: -500, mode: 'especes', rendu: true, vente: 'v2' }];
const { ctx, p, errs } = await ouvrirCaisse(b, port, d, { tactile: true });
await p.setViewportSize({ width: 360, height: 720 });
const r = await p.evaluate(() => {
  const rec = dettesRecupereesMois(); navTo('rapports');
  const pj = document.getElementById('pro-jour').textContent;
  document.querySelector('#pro-jour .pj-rel').click();
  const ouvert = document.getElementById('ov-releve').classList.contains('show');
  return { rec, pj, ouvert, cartes: _htmlFormules() };
});
t(r.rec.tot === 3000 && r.rec.nb === 1, `dettes récupérées ce mois : 3 000, sans l'annulé, l'ancien ni les 500 rendus (${r.rec.tot})`);
t(/Dettes récupérées ce mois/.test(r.pj) && !/rappels WhatsApp aident/.test(r.pj) && /Relevé pour un prêteur/.test(r.pj), 'Ma journée montre les dettes récupérées et le relevé');
t(r.ouvert, 'le bouton de Ma journée ouvre le relevé pour un prêteur');
t(/Récupère tes dettes/.test(r.cartes) && !/par jour|\/jour/.test(r.cartes), 'la carte Pro commence par les dettes, prix au mois seulement (25.35)');
t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
