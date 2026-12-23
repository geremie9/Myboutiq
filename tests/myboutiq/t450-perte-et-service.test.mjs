// t450 — LE BILAN DIT TOUTE LA VÉRITÉ (25.22).
// Trouvé par la simulation de 204 commerçants (23/12) :
//  · 4 articles périmés sortaient du stock, l'argent perdu n'apparaissait nulle part ;
//  · la couturière vendait 101 900 F et lisait « J'ai gagné −1 000 » : l'app
//    réclamait le prix d'achat d'une retouche ;
//  · « Robe » et « Coupe homme » allaient au rayon Alimentation.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre, nombre } from './caisse.mjs';
const { t, fin } = compteur('t450');
const { s, port } = await serveur();
const b = await chromium.launch();
const { p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique());
const net = () => p.evaluate(() => { _rptPer = 'jour'; recalcTotaux(); renderRpt(); return document.querySelector('#rpt-cont .rpt-net').textContent; }).then(nombre);
const sortir = (id, q, motif) => p.evaluate(({ id, q, motif }) => { const a = DB.articles.find(x => x.id === id); ouvrirStk(a); stkSens('out'); document.getElementById('inp-sqte').value = q; stkMotif(motif); saveStk(); return getStk(DB.articles.find(x => x.id === id)); }, { id, q, motif });

// ── la perte ──
await vendre(p, { lignes: [[2, 3]] }); await p.evaluate(() => { try { fermerSucces(); } catch (e) {} });
const pa = await p.evaluate(() => DB.articles.find(x => x.id === 2).pa);
const n0 = await net(), c0 = await p.evaluate(() => caisseAttendue());
await sortir(2, 2, 'Périmé');
const n1 = await net();
t(n0 - n1 === 2 * pa, `2 périmés à ${pa} : « J'ai gagné » passe de ${n0} à ${n1}`);
t(await p.evaluate(() => /Perdu/.test(document.querySelector('#rpt-cont .rpt-perdu').textContent)), `le bilan a sa ligne « Perdu »`);
t(await p.evaluate(() => caisseAttendue()) === c0, `la caisse attendue ne bouge pas : l'argent n'est pas sorti du tiroir`);
await sortir(2, 1, 'Retour');
t(await net() === n1, `un retour au fournisseur n'est pas une perte`);
await p.evaluate(() => { _rptPer = 'mois'; renderRpt(); });
t(await p.evaluate(() => !!document.querySelector('#rpt-cont .rpt-perdu')), `la perte se voit aussi sur le mois`);
// la fusion garde la perte et sa clôture
const f = await p.evaluate(() => {
  const vieux = JSON.parse(JSON.stringify(DB)); pertesDuJour().forEach(a => { a.cloturee = true; });
  const r = mergeDB(vieux, JSON.parse(JSON.stringify(DB))); const x = r.appros.filter(a => a.perte);
  return { n: x.length, clo: x.every(a => a.cloturee), pv: x.reduce((s, a) => s + a.pv, 0) };
});
t(f.n === 1 && f.clo && f.pv === 2 * pa, `un téléphone en retard ne rouvre pas une perte clôturée (${JSON.stringify(f)})`);
await p.evaluate(() => { DB.appros.forEach(a => { if (a.perte) delete a.cloturee; }); ouvrirClot(); });
await p.evaluate(() => { validerClot(); });
t(await p.evaluate(() => pertesDuJour().length === 0 && totalPertesJour() === 0), `la clôture range les pertes du jour`);

// ── le service (l'article 7 n'a pas de prix d'achat) ──
await vendre(p, { lignes: [[7, 2]] }); await p.evaluate(() => { try { fermerSucces(); } catch (e) {} });
const av = await p.evaluate(() => { _rptPer = 'jour'; recalcTotaux(); return { g: totalB, inc: getCaisseSales().reduce((s, v) => s + getSaleCAInconnu(v), 0), v: totalV }; });
t(av.g === 0 && av.inc === av.v, `avant : ${av.v} F vendus, gain inconnu`);
await p.evaluate(() => { navTo('rapports', null); renderRpt(); ouvrirReparerBenefice(); });
const bt = p.locator('#rep-ben-lst .rb-svc').first();
const h = await bt.evaluate(e => e.getBoundingClientRect().height);
t(h >= 44, `« C'est un service » sous l'article, de la taille d'un pouce (${h} px)`);
await bt.click(); await p.waitForTimeout(300);
const ap = await p.evaluate(() => ({ g: totalB, inc: getCaisseSales().reduce((s, v) => s + getSaleCAInconnu(v), 0), v: totalV, ov: document.getElementById('ov-rep-ben').classList.contains('show') }));
t(ap.g === ap.v && ap.inc === 0 && !ap.ov, `un toucher : les ${ap.v} F sont gagnés, la question se ferme`);
t(await p.evaluate(() => { DB = migrateDBData(JSON.parse(JSON.stringify(DB))); recalcTotaux(); return totalB === totalV; }), `le choix tient après une synchronisation`);
t(await p.evaluate(() => { const a = DB.articles.find(x => x.id === 7); return getSaleBenef({ lignes: [{ pid: 7, px: 1000, pa: 600, qte: 1 }] }) === 400 && !!a.svc; }), `un prix d'achat noté reprend la main (1 000 − 600 = 400)`);

// ── les rayons ──
const c = await p.evaluate(() => Object.fromEntries(['Robe de soirée', 'Coupe homme', 'Baskets', 'Ciment', 'Collier', 'Lunettes', 'Cahier 100 pages', 'Foie', 'Tomates', 'Riz sauce tomate', 'Ananas', 'Croissant', 'Miel', 'Coca-Cola', 'Savon'].map(n => [n, categorieDepuisNomProduit(n)])));
t(['Robe de soirée', 'Coupe homme', 'Baskets', 'Ciment', 'Collier', 'Lunettes', 'Cahier 100 pages'].every(n => c[n] === 'Autre'), `robe, coupe, baskets, ciment : « Autre », plus « Alimentation »`);
t(['Foie', 'Tomates', 'Riz sauce tomate', 'Ananas', 'Croissant', 'Miel'].every(n => c[n] === 'Alimentation') && c['Coca-Cola'] === 'Boissons' && c['Savon'] === 'Ménage', `ce qui se mange reste en Alimentation`);
t(errs.length === 0, 'aucune erreur JS ' + errs.join(' | '));
await b.close(); s.close(); fin();
