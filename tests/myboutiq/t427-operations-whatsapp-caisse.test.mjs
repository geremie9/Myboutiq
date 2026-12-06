// t427 — LES OPÉRATIONS VENUES DE WHATSAPP, APPLIQUÉES PAR LA CAISSE (25.00).
// Le patron confirme sur WhatsApp (✅ + code) ; l'APP applique avec les
// écritures de ses écrans : mouvement de stock, dépense, encaissement, prix,
// article. Chaque écriture porte l'identifiant de l'opération : appliquée
// deux fois (deux téléphones, un réseau qui coupe), elle ne compte qu'une
// fois. Plus : le journal de MyVendeur, le bandeau des commandes en attente
// et le code WhatsApp (jamais gardé dans la boutique).
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre, stock } from './caisse.mjs';
const { t, fin } = compteur('t427');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique();
d.clients.push({ id: 2, nm: 'Bertin', tel: '699222222', credit: 0, points: 0, hist: [] });
d.cfg.agent = { waEcrit: true };
const { p, errs } = await ouvrirCaisse(b, port, d);
await vendre(p, { lignes: [[4, 2]], mode: 'credit', client: 2, avance: 0 });   // Bertin doit 2 600

const av = await p.evaluate(() => ({ biere: getStk(DB.articles.find(a => a.id === 1)), caisse: caisseAttendue(), dette: DB.clients.find(c => c.id === 2).credit }));
const ap = await p.evaluate(() => {
  const r = {};
  r.arr = _agtAppliquerOp({ op: 'arrivage', id: 'opA1', pid: 1, vid: null, qty: 24, paU: 500 });
  r.arr2 = _agtAppliquerOp({ op: 'arrivage', id: 'opA1', pid: 1, vid: null, qty: 24, paU: 500 });
  r.dep = _agtAppliquerOp({ op: 'depense', id: 'opD1', nm: 'Transport <b>x</b>', amt: 2000, caisse: true });
  r.dep2 = _agtAppliquerOp({ op: 'depense', id: 'opD1', nm: 'Transport', amt: 2000, caisse: true });
  r.remb = _agtAppliquerOp({ op: 'remboursement', id: 'opR1', clientId: 2, amt: 5000, mode: 'especes' });
  r.remb2 = _agtAppliquerOp({ op: 'remboursement', id: 'opR1', clientId: 2, amt: 5000, mode: 'especes' });
  r.prix = _agtAppliquerOp({ op: 'prix', id: 'opP1', pid: 3, vid: null, px: 700 });
  r.art = _agtAppliquerOp({ op: 'article', id: 'opN1', nm: 'Top ananas', px: 600, pa: 450, stk: 24 });
  r.art2 = _agtAppliquerOp({ op: 'article', id: 'opN1', nm: 'Top ananas', px: 600, pa: 450, stk: 24 });
  r.mauvais = [_agtAppliquerOp({ op: 'arrivage', id: 'opX1', pid: 999, qty: 3 }), _agtAppliquerOp({ op: 'depense', id: 'opX2', nm: 'x', amt: 0 }),
    _agtAppliquerOp({ op: 'remboursement', id: 'opX3', clientId: 1, amt: 100 }), _agtAppliquerOp({ op: 'inconnu', id: 'opX4' }), _agtAppliquerOp({ op: 'depense', nm: 'sans id', amt: 10 })];
  save(); recomputeStock();
  const top = DB.articles.find(a => a.nm === 'Top ananas');
  return { r, biere: getStk(DB.articles.find(a => a.id === 1)), pa: DB.articles.find(a => a.id === 1).pa, caisse: caisseAttendue(),
    dette: DB.clients.find(c => c.id === 2).credit, savon: DB.articles.find(a => a.id === 3).px, top: top ? { px: top.px, pa: top.pa, stk: getStk(top) } : null,
    nTop: DB.articles.filter(a => a.nm === 'Top ananas').length, dep: DB.depenses.filter(x => x.id === 'waop_opD1'),
    enc: DB.encaissements.filter(x => x.id === 'waop_opR1'), appros: DB.appros.filter(x => x.id === 'waop_opA1').length,
    jrn: DB.journal.slice(0, 8).map(j => j.act + ':' + j.art) };
});
t(ap.r.arr === true && ap.r.arr2 === true && ap.appros === 1 && ap.biere === av.biere + 24, 'arrivage : +24 bières (' + av.biere + ' → ' + ap.biere + '), appliqué deux fois = compté une fois');
t(ap.pa === 500, 'le prix d\'achat dit sur WhatsApp est gardé (500)');
t(ap.r.dep && ap.r.dep2 && ap.dep.length === 1 && !/[<>]/.test(ap.dep[0].nm), 'dépense : une seule, nom nettoyé des balises');
t(ap.r.remb && ap.dette === 0 && ap.enc.length === 1 && ap.enc[0].amt === 2600, 'remboursement de 5 000 sur une dette de 2 600 : 2 600 encaissés, dette soldée, une seule fois');
t(ap.caisse === av.caisse - 2000 + 2600, '⚠️ la caisse du soir suit : −2 000 (dépense du tiroir) +2 600 (remboursement en espèces) = ' + ap.caisse);
t(ap.savon === 700, 'nouveau prix du savon : 700');
t(ap.top && ap.top.px === 600 && ap.top.pa === 450 && ap.top.stk === 24 && ap.nTop === 1, 'nouvel article créé avec son stock de départ (24), une seule fois');
t(ap.r.mauvais.every(x => x === false), 'une opération impossible (article absent, montant nul, client sans dette, type inconnu, sans identifiant) : refusée, rien n\'est écrit');
t(ap.jrn.some(x => /^stock:.*WhatsApp/.test(x)) && ap.jrn.some(x => /^depense:.*WhatsApp/.test(x)) && ap.jrn.some(x => /^creation:Top ananas/.test(x)), 'le journal de la caisse dit « (WhatsApp) » : ' + ap.jrn.slice(0, 4).join(' | '));

// agtAppliquerOps : la vraie boucle, avec un faux serveur
const boucle = await p.evaluate(async () => {
  const appels = [];
  agentAppel = async (c) => { appels.push(c); if (c.action === 'ops') return { s: 200, j: { ok: true, ops: [
    { id: '11111111-1111-1111-1111-111111111111', data: { op: 'depense', id: 'opB1', nm: 'Loyer', amt: 30000, caisse: false } },
    { id: '22222222-2222-2222-2222-222222222222', data: { op: 'arrivage', id: 'opB2', pid: 999, qty: 3 } }] } };
    return { s: 200, j: { ok: true } }; };
  const n = await agtAppliquerOps(true);
  const deja = await agtAppliquerOps();   // moins de 2 min : pas de nouvel appel
  return { n, deja, traiter: appels.filter(a => a.action === 'traiter').map(a => a.id.slice(0, 4) + ':' + a.statut), nOps: appels.filter(a => a.action === 'ops').length,
    loyer: DB.depenses.filter(x => x.id === 'waop_opB1').length, stocke: JSON.parse(localStorage.getItem('myboutiq_v6')).depenses.some(x => x.id === 'waop_opB1') };
});
t(boucle.n === 1 && boucle.loyer === 1 && boucle.stocke, 'la boucle applique ce qui est possible et l\'enregistre dans le téléphone');
t(boucle.traiter.join(',') === '1111:appliquee,2222:refusee' && boucle.nOps === 1 && boucle.deja === 0, 'puis marque au serveur : appliquée / refusée ; pas de relecture avant 2 min');
const sansDrapeau = await p.evaluate(async () => { DB.cfg.agent.waEcrit = false; let c = 0; agentAppel = async () => { c++; return { s: 200, j: { ok: true, ops: [] } }; }; await agtAppliquerOps(true); DB.cfg.agent.waEcrit = true; return c; });
t(sansDrapeau === 0, 'sans code WhatsApp posé : aucun appel au serveur (pas de charge pour les autres boutiques)');

// Le code WhatsApp : posé au serveur, jamais gardé dans la boutique
const code = await p.evaluate(async () => {
  const appels = []; agentAppel = async (c) => { appels.push(JSON.parse(JSON.stringify(c))); return { s: 200, j: { ok: true, pose: true } }; };
  agentAllume = () => true;
  ouvrirReglagesVendeur(); await new Promise(r => setTimeout(r, 50));
  document.getElementById('agr-cwa').value = '12';
  await agtCodeWaPoser();
  document.getElementById('agr-cwa').value = '482917';
  await agtCodeWaPoser();
  return { appels: appels.map(a => a.action + (a.nouveau ? ':' + a.nouveau : '')), champ: document.getElementById('agr-cwa').value, drapeau: DB.cfg.agent.waEcrit,
    garde: /482917/.test(localStorage.getItem('myboutiq_v6')), et: document.getElementById('agr-cwa-et').textContent };
});
t(code.appels.includes('code_wa:482917') && !code.appels.includes('code_wa:12'), 'le code part au serveur (un code de 2 chiffres est refusé avant)');
t(code.champ === '' && code.drapeau === true && !code.garde && /Code posé/.test(code.et), '⚠️ le champ est vidé, le code n\'est PAS gardé dans la boutique (seulement « waEcrit »)');

// Le journal de MyVendeur : texte venu du serveur, échappé
const jr = await p.evaluate(async () => {
  agentAppel = async () => ({ s: 200, j: { ok: true, journal: [{ ts: Date.now(), t: 'remise', txt: 'Remise accordée <img src=x onerror=alert(1)>', qui: 'Awa<script>' }] } });
  await ouvrirJournalVendeur();
  const z = document.getElementById('agj-liste');
  return { html: z.innerHTML, img: z.querySelectorAll('img,script').length, txt: z.textContent };
});
t(jr.img === 0 && /Remise accordée/.test(jr.txt) && /🏷️/.test(jr.txt), 'le journal s\'affiche (🏷️ remise) et le texte du serveur est échappé (aucune balise)');

// Le bandeau des commandes en attente
const bd = await p.evaluate(() => { sessionStorage.removeItem('mb_agt_bandeau'); _agtProps = [{ id: 'a', type: 'commande', data: {} }, { id: 'b', type: 'commande', data: {} }, { id: 'c', type: 'main', data: {} }];
  _agtBandeau(); const e = document.getElementById('agt-bandeau'); const txt = e ? e.textContent : '';
  e.querySelector('button').click(); const apres = !!document.getElementById('agt-bandeau'); _agtBandeau(); return { txt, apres, encore: !!document.getElementById('agt-bandeau') }; });
t(/2 commandes WhatsApp t'attendent/.test(bd.txt) && !bd.apres && !bd.encore, 'bandeau « 2 commandes WhatsApp t\'attendent » ; fermé, il ne revient pas dans la même ouverture');
t(errs.length === 0, 'aucune erreur dans la page' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await b.close(); s.close();
fin();
