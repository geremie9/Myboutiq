// t453 — LA FACTURE (25.25).
// Le patron, le 25/12/2026 : « Commence la facture ». Le diagnostic aux 204
// commerçants simulés : 17 métiers perdent le client qui dit « fais-moi une
// facture » — le papier disait « Reçu », sans nom ni NIU du client.
// On rejoue, sur la vraie caisse : la vente, le reçu, « Facture », le nom, le
// PDF. Et ce qui ferait perdre de l'argent ou la confiance : un total qui ne
// tombe pas juste, une dette mal dite, un nom effacé par la synchro.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre } from './caisse.mjs';
const { t, fin } = compteur('t453');
const { s, port } = await serveur();
const b = await chromium.launch();
const { ctx, p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique());
const net = x => String(x || '').replace(/[\u202f\u00a0\s]+/g, ' ');
const page = () => p.evaluate(() => document.getElementById('fac-print').innerText).then(net);
const juste = () => p.evaluate(() => { const m = _facModele(_facVente()); return Math.abs(m.brut + m.moins.reduce((s, x) => s + x[1], 0) - m.total) < 0.01 && !m.moins.some(x => /Ajustement/.test(x[0])) && Math.abs(m.paye + m.reste - m.aPayer) < 0.01; });

// ── 1. Du reçu à la facture, une seule question ──
await vendre(p, { lignes: [[2, 3], [3, 2]], lots: [[6, 24]], remise: 500 });
await p.evaluate(() => { document.getElementById('succ').classList.remove('show'); afficherRecu(); });
await p.click('#btn-facture'); await p.waitForTimeout(400);
const o1 = await p.evaluate(() => { const vu = id => { const e = document.getElementById(id); return !!(e && e.offsetParent); }; const r = document.getElementById('fac-envoyer').getBoundingClientRect();
  return { ouv: document.getElementById('ov-fac').classList.contains('show'), recu: document.getElementById('ov-recu').classList.contains('show'), q: vu('fac-nm'), niu: vu('fac-niu'), env: r.top > 0 && r.bottom <= innerHeight, noms: [...document.querySelectorAll('#fac-noms button')].map(x => x.textContent), num: _facVente().num }; });
t(o1.ouv && !o1.recu, 'le reçu a un bouton « Facture » : la feuille s\'ouvre à la place du reçu');
t(o1.q && !o1.niu, 'une seule question : « À quel nom ? » (le NIU attend derrière « + »)');
t(o1.env, '« Envoyer la facture » est sous le pouce sans défiler, même avant de répondre');
t(o1.noms.includes('Awa'), 'ses clients sont proposés à toucher (Awa)');
let x = await page();
t(x.includes('FACTURE') && x.includes('n° ' + o1.num) && /Client comptoir/.test(x), `le numéro est celui du reçu (${o1.num}) ; sans nom : « Client comptoir »`);

// ── 2. Il écrit le nom : la page se remplit sous ses yeux ──
await p.fill('#fac-nm', 'Kamga & Fils <b>SARL</b>');
x = await page(); t(/Kamga & Fils <b>SARL<\/b>/.test(x) && await p.evaluate(() => !document.querySelector('#fac-print .fac-cn b')), 'le nom s\'écrit sur la page pendant qu\'il tape, et une balise reste du texte');
await p.fill('#fac-nm', 'Kamga & Fils SARL'); await p.click('#fac-plus-b'); await p.fill('#fac-niu', 'M012345678901X'); await p.click('#fac-ok'); await p.waitForTimeout(300);
x = await page();
t(/Kamga & Fils SARL/.test(x) && /NIU M012345678901X/.test(x), 'le nom et le NIU du client sont sur la facture');
t(await p.evaluate(() => { const f = JSON.parse(localStorage.getItem('myboutiq_v6')).ventes[0].fac; return f && f.nm === 'Kamga & Fils SARL' && f.niu === 'M012345678901X' && f.t > 0; }), 'enregistrés avec la vente (dans le téléphone, et datés pour la synchro)');

// ── 3. Les chiffres ──
t(/Riz 3 600 1 800/.test(x) && /Savon Azur 2 650 1 300/.test(x) && /carton de 24 1 carton 13 000 13 000/.test(x), 'chaque ligne : quantité, prix, montant ; le carton compte pour 1 carton');
t(/Sous-total 16 100/.test(x) && /Remise −500/.test(x) && /TOTAL 15 600/.test(x) && await juste(), 'sous-total 16 100 − remise 500 = 15 600 : la facture tombe juste');
t(/PAYÉE · Espèces/.test(x) && /quinze mille six cents francs CFA/.test(x), 'payée en espèces, et le montant en lettres');
t(!/TVA|normalis/i.test(x), 'pas de TVA si la boutique ne la facture pas, et jamais « normalisée »');

// ── 4. Les nombres en lettres ──
const L = await p.evaluate(() => [1, 21, 71, 80, 81, 91, 100, 200, 203, 1000, 1999, 80000, 200000, 1000000, 2300080, 675471].map(n => _enLettresFr(n)).concat([_montantEnLettres(1000000), _montantEnLettres(1), _montantEnLettres(12.5), _montantEnLettres(0)]));
const V = ['un', 'vingt et un', 'soixante et onze', 'quatre-vingts', 'quatre-vingt-un', 'quatre-vingt-onze', 'cent', 'deux cents', 'deux cent trois', 'mille', 'mille neuf cent quatre-vingt-dix-neuf', 'quatre-vingt mille', 'deux cent mille', 'un million', 'deux millions trois cent mille quatre-vingts', 'six cent soixante-quinze mille quatre cent soixante et onze', 'un million de francs CFA', 'un franc CFA', '', ''];
const faux = V.map((v, i) => v === L[i] ? '' : `${v} ≠ ${L[i]}`).filter(Boolean);
t(!faux.length, 'vingt montants écrits en lettres comme à l\'école ' + faux.join(' ; '));

// ── 5. Sa boutique : ce qui manque se touche sur la page ──
await p.evaluate(() => document.querySelector('#fac-print .fac-aj').click()); await p.waitForTimeout(200);
await p.fill('#fac-m-adr', 'Marché Mokolo, Yaoundé'); await p.fill('#fac-m-niu', 'P098765432109Z'); await p.fill('#fac-m-rccm', 'RC/YAO/2024/A/123'); await p.click('#fac-moi-ok');
x = await page();
t(/Marché Mokolo, Yaoundé/.test(x) && /NIU P098765432109Z/.test(x) && /RCCM RC\/YAO\/2024\/A\/123/.test(x) && !/\+ ton NIU/.test(x), 'adresse, NIU et RCCM de la boutique : une fois, et sur toutes les factures');

// ── 6. La TVA, figée une fois la facture remise ──
await p.evaluate(() => { basculerTVA(); _facRendre(); }); x = await page();
t(/Total HT 13 082/.test(x) && /TVA 19,25 % 2 518/.test(x) && /TOTAL TTC 15 600/.test(x), 'TVA allumée : HT 13 082 + TVA 2 518 = TTC 15 600');
const envoi = () => p.evaluate(async () => { let f = null; navigator.canShare = () => true; navigator.share = async q => { f = q.files[0]; }; await envoyerFacture();
  if (!f) return null; const u = new Uint8Array(await f.arrayBuffer()); let q = ''; u.forEach(c => q += String.fromCharCode(c)); const xr = +q.match(/startxref\n(\d+)/)[1];
  const pos = [...q.slice(xr).matchAll(/^(\d{10}) 00000 n/gm)].map(m => +m[1]); return { nom: f.name, type: f.type, txt: q, pages: (q.match(/\/Type \/Page /g) || []).length, juste: q.slice(xr, xr + 4) === 'xref' && pos.every((o, i) => q.slice(o).startsWith((i + 1) + ' 0 obj')) }; });
const e6 = await envoi();
t(e6 && e6.type === 'application/pdf' && /^facture-.+-Kamga-Fils-SARL\.pdf$/.test(e6.nom), `« Envoyer » partage un PDF (${e6 && e6.nom})`);
t(e6.juste && e6.pages === 1 && /quinze mille six cents francs CFA/.test(e6.txt) && /M012345678901X/.test(e6.txt), 'un PDF valide d\'une page, avec le NIU du client et le montant en lettres');
await p.evaluate(() => { basculerTVA(); _facRendre(); }); x = await page();
t(/TVA 19,25 % 2 518/.test(x), 'TVA éteinte ensuite : la facture déjà remise ne change pas');

// ── 7. Le logo dans le PDF ──
await p.evaluate(() => { const cv = document.createElement('canvas'); cv.width = 200; cv.height = 120; cv.getContext('2d').fillRect(0, 0, 200, 120); DB.cfg.logo = cv.toDataURL('image/jpeg'); });
const e7 = await envoi(); t(e7.juste && /\/DCTDecode/.test(e7.txt) && /\/I1 Do/.test(e7.txt), 'le logo de la boutique est dans le PDF');

// ── 8. Le crédit : ce qui reste dû sur CETTE vente ──
const idv = () => p.evaluate(() => { document.getElementById('succ').classList.remove('show'); return DB.ventes[DB.ventes.length - 1].id; });
await vendre(p, { lignes: [[4, 3]], mode: 'credit', client: 1, avance: 900 }); const c1 = await idv();
await vendre(p, { lignes: [[5, 1]], mode: 'credit', client: 1 }); const c2 = await idv();
await p.evaluate(id => ouvrirFacture(id), c1); x = await page();
t(/Awa/.test(x) && /Déjà payé 900/.test(x) && /Reste à payer 3 000/.test(x) && await juste(), 'vente à crédit : le nom du client est déjà là, 900 payés, reste 3 000');
await p.evaluate(() => { ouvrirDetCli(1); document.getElementById('cli-pmt').value = 3500; enregPmt(); });
const r8 = await p.evaluate(([a, b]) => [a, b].map(i => _resteVente(DB.ventes.find(v => v.id === i))), [c1, c2]);
t(r8[0] === 0 && r8[1] === 2700, `Awa rend 3 500 : la première facture est payée, il reste ${r8[1]} sur la seconde`);

// ── 9. Le NIU revient avec le nom la fois d'après ──
await vendre(p, { lignes: [[2, 1]] }); const c9 = await idv();
await p.evaluate(id => ouvrirFacture(id), c9);
await p.evaluate(() => [...document.querySelectorAll('#fac-noms button')].find(q => /Kamga/.test(q.textContent)).click()); x = await page();
t(/Kamga & Fils SARL/.test(x) && /M012345678901X/.test(x), 'le client déjà facturé se touche : son NIU revient avec son nom');

// ── 10. Consigne, article rendu, commande, vente annulée ──
await vendre(p, { lignes: [[1, 2]], consigne: { prises: 2 } }); await p.evaluate(id => ouvrirFacture(id), await idv()); x = await page();
t(/TOTAL 1 300/.test(x) && /Consigne 200/.test(x) && /À PAYER 1 500/.test(x) && /mille cinq cents francs CFA/.test(x) && await juste(), 'la consigne est à part : total 1 300 + consigne 200 = à payer 1 500');
await vendre(p, { lignes: [[3, 3]] }); const c10 = await idv();
await p.evaluate(id => { const v = DB.ventes.find(q => q.id === id); DB.ventes.push({ id: genVenteId(), retour: true, ref: id, total: -650, lignes: [], date: v.date, paiement: { mode: 'especes' } }); ouvrirFacture(id); }, c10); x = await page();   // un retour, posé à la main
t(/Articles rendus −650/.test(x) && /TOTAL 1 300/.test(x) && await juste(), 'un article rendu est retiré de la facture (1 950 − 650 = 1 300)');
const a10 = await p.evaluate(id => { closeSheet('ov-fac'); DB.ventes.find(q => q.id === id).annulee = true; window.__toasts = []; ouvrirFacture(id); return { o: document.getElementById('ov-fac').classList.contains('show'), d: __toasts.join() }; }, c10);
t(!a10.o && /Pas de facture/.test(a10.d), 'une vente annulée n\'a pas de facture');

const c11 = await p.evaluate(async () => { viderPanier(); clientVente = null; addPanier(DB.articles.find(q => q.id === 4), 0); ouvrirLivraisonNouvelle(); livChoixMode('retrait'); document.getElementById('liv-nm').value = 'Paul'; const c = await validerLivraison(); _livVerser(c, 500, 'orange'); livTicket(c.id); document.getElementById('btn-facture').click(); return document.getElementById('fac-print').innerText; });
t(/Commande n° 1/.test(net(c11)) && /Paul/.test(c11) && /Déjà payé 500/.test(net(c11)) && /Reste à payer 800/.test(net(c11)) && !/N\/A/.test(c11), 'une commande avec acompte : son numéro, 500 payés, reste 800 (et pas « Tél. N/A »)');

// ── 11. Deux téléphones ──
const f11 = await p.evaluate(() => { const c = q => JSON.parse(JSON.stringify(q)), v0 = DB.ventes[0].id, A = c(DB), B = c(DB), va = q => q.ventes.find(z => z.id === v0);
  delete va(A).fac; delete A.cfg.entete; A.cfg.numFiscal = ''; const u = mergeDB(c(A), c(B)), w = mergeDB(c(B), c(A)); va(B).fac.nm = 'Plus récent'; va(B).fac.t += 1000; const z = mergeDB(c(DB), c(B));
  return [va(u).fac && va(u).fac.nm, va(w).fac && va(w).fac.nm, va(z).fac.nm, u.cfg.numFiscal, (u.cfg.entete || {}).rccm]; });
t(f11[0] === 'Kamga & Fils SARL' && f11[1] === f11[0] && f11[2] === 'Plus récent', 'la synchro garde la facture la plus récente, dans les deux sens');
t(f11[3] === 'P098765432109Z' && /RC\/YAO/.test(f11[4]), 'l\'adresse, le NIU et le RCCM de la boutique survivent à une relecture du serveur');

// ── 12. Une longue facture, l'impression, l'anglais ──
await p.evaluate(() => { for (let i = 0; i < 45; i++) DB.articles.push({ id: 300 + i, nm: 'Article ' + i, px: 1000 + i, pa: 0, stk0: 50, al: 0, vd: 0, cat: 'Autre' }); });
await vendre(p, { lignes: Array.from({ length: 45 }, (_, i) => [300 + i, 1]) }); await p.evaluate(id => ouvrirFacture(id), await idv());
const e12 = await envoi(); t(e12.juste && e12.pages === 2 && /1\/2/.test(e12.txt) && (e12.txt.match(/\(D\\351signation\)/g) || []).length === 2, '45 articles : deux pages numérotées, l\'en-tête du tableau revient');
const imp = await p.evaluate(() => { let h = ''; const o = window.open; window.open = () => ({ document: { write: q => { h += q; }, close() {} }, print() {}, close() {}, closed: true }); imprimerFacture(); window.open = o; return h; });
t(/size:A4/.test(imp) && /FACTURE/.test(imp) && !/<button|✏️/.test(imp), 'imprimée en A4, sans les boutons « + » de l\'écran');
const en = await p.evaluate(() => { lang = 'en'; ouvrirFacture(DB.ventes[0].id); const q = document.getElementById('ov-fac').innerText; lang = 'fr'; return q; });
t(/INVOICE/i.test(en) && /fifteen thousand six hundred CFA francs/.test(en) && !/Facturé|Reste à payer|Envoyer/i.test(en), 'en anglais aussi, montant en lettres compris');

// ── 13. Le vendeur ──
await ctx.close();
const w = await ouvrirCaisse(b, port, nouvelleBoutique(), { vendeur: 'Ibrahim' });
await vendre(w.p, { lignes: [[2, 1]] });
const o13 = await w.p.evaluate(() => { ouvrirFacture(DB.ventes[0].id); const o = document.getElementById('ov-fac').classList.contains('show'), a = !!document.querySelector('#fac-print .fac-aj'); facToucherMoi(); return { o, a, m: document.getElementById('fac-moi').style.display }; });
t(o13.o && !o13.a && o13.m === 'none', 'le vendeur fait une facture, mais ne change pas l\'en-tête de la boutique');
t(!errs.length && !w.errs.length, 'aucune erreur JS ' + errs.concat(w.errs).join(' | '));
await b.close(); s.close(); fin();
