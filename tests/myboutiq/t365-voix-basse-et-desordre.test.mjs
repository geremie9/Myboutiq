// t365 — LA VOIX À BASSE VOIX ET DANS LE DÉSORDRE (24.48).
// Le patron, le 28/11/2026 : « rejoue la dictée à basse voix et de façon non
// ordonnée, du genre : un pain et un kilogramme de sucre, oooh pardon, deux
// kilogrammes de sucre ». Mesuré avant : 10 phrases justes sur 24. La
// correction était ignorée (1 kg au lieu de 2) ou jetait tout le morceau
// (« deux coca euh non trois coca » → rien) ; à voix basse, des mots se
// perdent (« pain sucre deux kilos ») ou se déforment (« pin »).
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t365');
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

// Ce qu'attend chaque phrase : clé du panier → quantité (kg pour le sucre).
const P = '7-0', SU = '12-0', CO = '1-1', SA = '6-0';
const cas = [
  ['un pain et un kilogrammes de sucre oooh pardon deux kilogrammes de sucre', { [P]: 1, [SU]: 2 }, 'sa phrase : « oooh pardon, deux kilogrammes » remplace le kilo'],
  ['un pain et un kilo de sucre oh pardon deux kilos', { [P]: 1, [SU]: 2 }, '« oh pardon, deux kilos » sans redire « sucre » : au dernier article'],
  ['un pain un kilo de sucre pardon deux', { [P]: 1, [SU]: 2 }, '« pardon, deux » tout court, sans « et » entre pain et sucre'],
  ['un pain et un kilo de sucre non deux kilos de sucre', { [P]: 1, [SU]: 2 }, '« non, deux kilos de sucre »'],
  ['deux coca euh non trois coca', { [CO]: 3 }, '« deux coca euh non trois coca » (avant : rien du tout)'],
  ['deux coca euh non trois', { [CO]: 3 }, '« euh non, trois » : au dernier article'],
  ['sucre deux kilos et pain un', { [SU]: 2, [P]: 1 }, 'dans le désordre : le nom avant la quantité'],
  ['coca trois', { [CO]: 3 }, '« coca trois »'],
  ['pain sucre deux kilos', { [P]: 1, [SU]: 2 }, 'deux articles collés (des mots perdus à voix basse)'],
  ['un pin et deux kilos de sucre', { [P]: 1, [SU]: 2 }, 'à voix basse « pain » entendu « pin » : ça sonne pareil'],
  ['un pain et deux kilos de sucres', { [P]: 1, [SU]: 2 }, '« sucres » au pluriel'],
  ['deux kilogrammes de sucre en fait trois', { [SU]: 3 }, '« en fait, trois »'],
  ['un pain ah non deux pains', { [P]: 2 }, '« ah non, deux pains » (avant : rien)'],
  ['trois sardines je veux dire deux sardines', { [SA]: 2 }, '« je veux dire deux » (avant : 5)'],
  ['1 pain + 2 kg sucre', { [P]: 1, [SU]: 2 }, '« 1 pain + 2 kg sucre » écrit en chiffres par la dictée'],
  ['un pain deux kilogrammes de sucre non trois', { [P]: 1, [SU]: 3 }, '« … non, trois » (avant : rien)'],
  ['un kilo et demi de sucre', { [SU]: 1.5 }, '« un kilo et demi » (avant : 0,5 et « kilo » pas trouvé)'],
  ['euh euh un pain hmm et puis euh deux kilos de sucre voilà', { [P]: 1, [SU]: 2 }, 'les « euh », « hmm », « voilà » ne gênent pas'],
  ['donne moi un pain oh pardon deux pains et un coca', { [P]: 2, [CO]: 1 }, '« un pain, oh pardon deux pains, et un coca » (avant : 3 pains)'],
  ['deux sardines trois pains oh non quatre pains', { [SA]: 2, [P]: 4 }, 'trois commandes et une correction au milieu'],
  ['un pain et un coca et et deux sardine', { [P]: 1, [CO]: 1, [SA]: 2 }, '« et et » répété'],
  ['un kilo sucre deux pain', { [SU]: 1, [P]: 2 }, '« un kilo sucre deux pain », sans liaison'],
  ['un coca oh pardon un fanta', { '1-2': 1 }, '« un coca, oh pardon, un fanta » : le coca sort, la fanta entre'],
  ['un casier de 33 export pardon deux', { '2-0': 24 }, '« un casier de 33, pardon, deux » : deux casiers, pas deux bouteilles'],
  ['deux coca plutôt quatre', { [CO]: 4 }, '« plutôt quatre »'],
  ['non pas trois coca, quatre coca', { [CO]: 4 }, '« non pas trois coca, quatre coca » marche toujours'],
  ['trois pains chargés', { '9-0': 3 }, '« trois pains chargés » reste UN article (pas pain + chargé)'],
];
for (const [txt, att, lib] of cas) {
  const r = await p.evaluate(txt => { viderPanier(); let R; try { R = _voixPanier(txt); } catch (e) { return { err: String(e) }; }
    return { panier: JSON.parse(JSON.stringify(panier)), abs: R.absents, total: calcTotal() }; }, txt);
  const ok = !r.err && Object.keys(att).length === Object.keys(r.panier).length && Object.entries(att).every(([k, q]) => Math.abs((r.panier[k] || 0) - q) < 1e-6) && !(r.abs || []).length;
  t(ok, `${lib} — « ${txt} » → ${JSON.stringify(r.panier)}${r.abs && r.abs.length ? ' pas trouvé : ' + r.abs.join('|') : ''}${r.err || ''}`);
}
// La relecture ne compte que ce qui reste (le kilo corrigé n'est pas dit).
const rl = await p.evaluate(() => { viderPanier(); const R = _voixPanier('un pain et un kilo de sucre oh pardon deux kilos'); return R.ajoutes.map(x => x.p.nm + ':' + x.q).join(','); });
t(rl === 'Pain:1,Sucre:2', `la relecture dit « 1 pain, 2 kg de sucre », pas le kilo corrigé (${rl})`);
t(!errs.length, `aucune erreur JavaScript (${errs.slice(0, 2).join(' / ')})`);
await b.close(); s.close();
fin();
