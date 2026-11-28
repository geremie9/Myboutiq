// t364 — LA VOIX COMPREND LES COMMANDES COMPLEXES (24.47).
// Le patron, le 28/11/2026 : « joue la voix au banc avec des cas complexes…
// l'objectif est que ça se réalise de façon très fluide, sensible, logique :
// entend, analyse, met dans le panier, même trois commandes en une ». Sur 20
// commandes, le téléphone en comprenait 11, et ses fautes étaient sûres
// d'elles (« un casier de 33 export » → 1 bouteille, « enlève un pain » → un
// pain de plus) : elles n'allaient jamais au serveur.
//   · étape 1 — le téléphone seul, sans réseau : les 20 commandes ;
//   · étape 2 — avec réseau, une phrase qui se corrige ou retire part ENTIÈRE
//     au serveur ; le téléphone revérifie, et reste le secours.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t364');
const { s, port } = await serveur();
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const URL_VOIX = 'https://bbncilovxzkcvlxvoqtg.supabase.co/functions/v1/voix';
const A = (id, nm, px, x) => Object.assign({ id, nm, e: '', cat: 'Divers', px, pa: 0, stk0: 100, al: 0, vd: 0, vr: [], rt: true }, x || {});
const d = nouvelleBoutique();
d.articles = [
  A(1, 'Sucrerie', 0, { vr: [{ id: 1, nm: 'Coca', px: 600, stk0: 50, qBase: 1 }, { id: 2, nm: 'Fanta', px: 600, stk0: 50, qBase: 1 }, { id: 3, nm: 'Sprite', px: 600, stk0: 50, qBase: 1 }] }),
  A(2, '33 Export', 700, { umSac: 12, umCont: 'casier', pxGros: 8000 }),
  A(3, 'Riz', 0, { um: 'kg', vr: [{ id: 1, nm: 'Parfumé', px: 600, stk0: 50, qBase: 1 }, { id: 2, nm: 'Ordinaire', px: 450, stk0: 50, qBase: 1 }] }),
  A(4, 'Huile', 1300, { um: 'L' }),
  A(5, 'Savon', 0, { vr: [{ id: 1, nm: 'Azur', px: 650, stk0: 50, qBase: 1 }, { id: 2, nm: 'Mont Claire', px: 600, stk0: 50, qBase: 1 }] }),
  A(6, 'Sardine', 350), A(7, 'Pain', 150), A(8, 'Œuf', 100), A(9, 'Pain chargé', 300, { stk0: 0, rec: [{ pid: 7, q: 1 }, { pid: 8, q: 2 }] }),
  A(10, 'Lait Nido', 3200), A(11, 'Cube Maggi', 25), A(12, 'Sucre', 700, { um: 'kg' }), A(13, 'Omo', 150, { umSac: 10, umCont: 'paquet' }), A(14, 'Piment', 100), A(15, 'Spaghetti', 650),
];
const { p, errs } = await ouvrirCaisse(b, port, d);

// ── Étape 1 : le téléphone seul ──
const local = txt => p.evaluate(txt => {
  let R; try { R = _voixPanier(txt); } catch (e) { return { err: String(e) }; }
  return { panier: JSON.parse(JSON.stringify(panier)), total: calcTotal(), choix: R.aChoisir.map(x => x.nm), absents: R.absents, retires: (R.retires || []).length };
}, txt);
const vide = () => p.evaluate(() => viderPanier());
const cas = [
  ['donne-moi trois coca et deux fanta', r => r.panier['1-1'] === 3 && r.panier['1-2'] === 2, '3 Coca + 2 Fanta'],
  ['un casier de 33 export', r => r.panier['2-0'] === 12 && r.total === 8000, '1 casier = 12 bouteilles, 8 000 F (pas 1 bouteille à 700)'],
  ['deux kilos de riz parfumé et un litre d\'huile', r => r.panier['3-1'] === 2 && r.panier['4-0'] === 1, '2 kg de riz parfumé + 1 L d\'huile'],
  ['pour 500 de riz ordinaire', r => Math.abs(r.panier['3-2'] - 1.111) < 0.01, 'riz ordinaire pour 500 F'],
  ['trois pains chargés, deux sardines et un cube', r => r.panier['9-0'] === 3 && r.panier['6-0'] === 2 && r.panier['11-0'] === 1, '« un cube » → Cube Maggi (un mot qui n\'appartient qu\'à lui)'],
  ['un demi-kilo de sucre', r => r.panier['12-0'] === 0.5, 'un demi-kilo = 0,5 kg'],
  ['deux paquets de Omo', r => r.panier['13-0'] === 20, '2 paquets de 10 = 20 Omo'],
  ['cinq cents francs de piment', r => r.panier['14-0'] === 5, '500 F de piment = 5'],
  ['euh donne moi deux coca là', r => r.panier['1-1'] === 2 && !r.absents.length, '« euh donne-moi… là » : 2 Coca, rien de « pas trouvé »'],
  ['une fanta bien glacée', r => r.panier['1-2'] === 1 && !r.absents.length, '« bien glacée » n\'est pas un article'],
  ['deux savons azur et trois mont claire', r => r.panier['5-1'] === 2 && r.panier['5-2'] === 3, '2 Azur + 3 Mont Claire'],
  ['un savon', r => !Object.keys(r.panier).length && r.choix[0] === 'Savon', '« un savon » : on demande la sorte, on ne devine pas'],
  ['3 coca 2 sprite 1 nido', r => r.panier['1-1'] === 3 && r.panier['1-3'] === 2 && r.panier['10-0'] === 1, 'trois commandes sans « et » : 3 Coca + 2 Sprite + 1 Nido'],
  ['trois pains deux sardines', r => r.panier['7-0'] === 3 && r.panier['6-0'] === 2, 'en lettres, sans « et » : 3 pains + 2 sardines'],
  ['non pas trois coca, quatre coca', r => r.panier['1-1'] === 4, '« non pas trois coca, quatre » : 4 (pas 7)'],
  ['mets deux pains, enlève un pain', r => r.panier['7-0'] === 1 && r.retires === 1, '« mets deux pains, enlève un pain » : 1 (pas 3)'],
  ['un spaghetti, trois œufs et deux pains, c\'est tout', r => r.panier['15-0'] === 1 && r.panier['8-0'] === 3 && r.panier['7-0'] === 2 && !r.absents.length, '« c\'est tout » n\'est pas « pas trouvé »'],
  ['donne une Mutzig', r => !Object.keys(r.panier).length && r.absents.join() === 'Mutzig', 'un article absent est redit seul : « Mutzig », pas « donne une Mutzig »'],
  ['deux cent cinquante grammes de sucre', r => r.panier['12-0'] === 0.25, '« deux cent cinquante grammes » = 0,25 kg (pas 2 kg)'],
  ['trois quarts de litre d\'huile', r => r.panier['4-0'] === 0.75, '« trois quarts de litre » = 0,75 L'],
];
await p.evaluate(() => { DB.articles.push({ id: 16, nm: 'Pampers 3', e: '', cat: 'Divers', px: 4500, pa: 0, stk0: 20, al: 0, vd: 0, vr: [], rt: true });});
cas.push(['deux Pampers 3 et un pain', r => r.panier['16-0'] === 2 && r.panier['7-0'] === 1, 'un chiffre du NOM ne coupe pas la commande : 2 Pampers 3 + 1 pain']);
for (const [txt, ok, lib] of cas) { await vide(); const r = await local(txt); t(!r.err && ok(r), `${lib} — « ${txt} » → ${JSON.stringify(r.panier)}`); }
// « la même chose » : la commande d'avant, ce qu'il en restait.
await vide(); await local('mets deux pains, enlève un pain'); await vide();
let r = await local('la même chose');
t(r.panier['7-0'] === 1 && Object.keys(r.panier).length === 1, `« la même chose » refait la commande d'avant, retrait compris (1 pain) → ${JSON.stringify(r.panier)}`);
// « la même chose » après un casier : un casier (8 000 F), pas 12 bouteilles (8 400 F).
await vide(); await local('un casier de 33 export'); await vide();
r = await local('la même chose');
t(r.panier['2-0'] === 12 && r.total === 8000, `« la même chose » après un casier : le prix du casier (${r.total} F)`);
// Le retrait ne descend jamais sous zéro, et retire ce qui est au panier seulement.
await vide(); r = await local('enlève trois sardines');
t(!Object.keys(r.panier).length && r.retires === 0, 'enlever ce qui n\'est pas au panier : rien ne bouge');

// ── Étape 2 : le serveur comprend la phrase entière ──
let texte = '', reponse = { ok: true, lignes: [] }, demandes = [];
await p.route(URL_VOIX, async rt => {
  const ct = rt.request().headers()['content-type'] || '';
  if (ct.includes('application/json')) {
    const c = JSON.parse(rt.request().postData() || '{}');
    if (c.action === 'comprendre') { demandes.push(c); return rt.fulfill({ status: reponse.status || 200, contentType: 'application/json', body: JSON.stringify(reponse) }); }
    return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, reste: 36000 }) });
  }
  return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, texte }) });
});
await p.evaluate(async () => { window._shopPin = '123456'; DB.cfg.voix = false; window.__dit = [];
  window.speechSynthesis.speak = u => window.__dit.push(u.text); window.speechSynthesis.cancel = () => {}; await voixProEtat(true); });
const dire = async (phrase, avant) => {
  texte = phrase;
  await p.evaluate(avant => { window.__dit = []; viderPanier(); if (avant) avant.forEach(([pid, vid, n]) => { const a = DB.articles.find(x => x.id === pid), v = vid ? a.vr.find(x => x.id === vid) : null; for (let i = 0; i < n; i++) addPanier(a, v); });
    document.getElementById('src-c').value = ''; document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); voiceSearch(); setTimeout(voixProArreter, 400); }, avant || null);
  await p.waitForFunction(() => window.__dit.length > 0 || (document.getElementById('src-c') || {}).value, null, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(300);
  return p.evaluate(() => ({ panier: JSON.parse(JSON.stringify(panier)), total: calcTotal(), dit: window.__dit.join(' | ') }));
};
// Une phrase simple ne coûte rien : pas d'appel au serveur.
demandes = [];
r = await dire('3 coca 2 sprite 1 nido');
t(demandes.length === 0 && r.panier['1-1'] === 3 && r.panier['10-0'] === 1, 'une phrase simple reste sur le téléphone : aucun appel payant');
// ⚠️ 24.49 — une phrase qui se corrige ne fait plus attendre le serveur
// (6 s au plus en 24.47) : le téléphone la comprend seul, tout de suite.
demandes = []; reponse = { ok: true, lignes: [], inconnus: [] };
r = await dire('non pas trois coca, quatre, enlève un pain, un casier de 33 et 250 grammes de sucre, deux cartons de spaghetti', [[1, 1, 3], [7, 0, 2]]);
t(demandes.length === 0, `la phrase qui se corrige est comprise sur le téléphone, sans attendre le serveur (${demandes.length} appel)`);
t(r.panier['1-1'] === 4 && r.panier['7-0'] === 1 && r.panier['2-0'] === 12 && r.panier['12-0'] === 0.25 && r.panier['15-0'] === 2,
  `4 Coca (pas 3 + 4), 2 pains − 1, 1 casier de 33 (le 33 tout seul suffit), 0,25 kg de sucre, 2 spaghetti (pas de carton) → ${JSON.stringify(r.panier)}`);
t(/Retiré/.test(r.dit) && /1 casier de 33 Export/.test(r.dit) && !/12 33 Export/.test(r.dit), `la relecture redit le contenant et ce qui a été retiré : « ${r.dit.slice(0, 140)} »`);
// Ce que le téléphone ne trouve pas part au serveur — et seulement cela ; ses
// lignes (remplacer / enlever / contenant / grammes) sont revérifiées.
demandes = [];
reponse = { ok: true, lignes: [
  { id: '2', action: 'ajouter', qte: 1, contenant: true },
  { id: '12', action: 'ajouter', qte: 250, unite: 'g' },
  { id: '7', action: 'enlever', qte: 1 },
  { id: '15', action: 'ajouter', qte: 2, contenant: true },
  { id: '1', sorte: '1', action: 'remplacer', qte: 5 },
], inconnus: [] };
r = await dire('deux fanta et le machin bizarre là', [[1, 1, 3], [7, 0, 2]]);
const env = demandes[0] || {};
t(demandes.length === 1 && /machin bizarre/.test(env.texte) && !/fanta/.test(env.texte), `seul le morceau pas compris part au serveur (« ${env.texte} »)`);
t((env.articles || []).some(a => a.id === '2' && a.c && a.c.mot === 'casier' && a.c.n === 12) && (env.articles || []).some(a => a.id === '13' && a.c && a.c.n === 10), 'le catalogue envoyé dit les contenants (casier de 12, paquet de 10)');
t(r.panier['1-2'] === 2, `les 2 Fanta comprises sur place (${r.panier['1-2']})`);
t(r.panier['1-1'] === 5, `« remplacer » : 5 Coca, pas 3 + 5 (${r.panier['1-1']})`);
t(r.panier['7-0'] === 1, `« enlever » : 2 pains − 1 = ${r.panier['7-0']}`);
t(r.panier['2-0'] === 12, `« contenant » : 1 casier = 12 bouteilles (${r.panier['2-0']})`);
t(r.panier['12-0'] === 0.25, `« 250 g » converti en 0,25 kg (${r.panier['12-0']})`);
t(r.panier['15-0'] === 2, `un contenant que l'article n'a pas (spaghetti) n'existe pas : 2 pièces (${r.panier['15-0']})`);
// Le serveur en panne : ce qui a été compris reste, rien ne casse.
reponse = { ok: false, status: 502 };
r = await dire('mets deux pains et le machin bizarre');
t(r.panier['7-0'] === 2 && /Pain/.test(r.dit) && /machin bizarre/i.test(r.dit), `serveur en panne : les 2 pains restent, « machin bizarre » est dit pas trouvé — « ${r.dit.slice(0, 80)} »`);
t(!errs.length, `aucune erreur JavaScript (${errs.slice(0, 2).join(' / ')})`);
await b.close(); s.close();
fin();
