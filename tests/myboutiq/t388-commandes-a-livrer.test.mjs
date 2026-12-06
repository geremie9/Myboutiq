// t388 — LES COMMANDES À LIVRER (24.85).
// Le patron, le 03/12 : « Go ». La vente en ligne se conclut dans WhatsApp,
// le client paie à la livraison ou laisse un acompte, la livraison se fait à
// moto, et l'argent reste un moment chez le livreur. Ici, en vrais touchers :
// une commande depuis le panier, ses étapes, l'argent reçu, une annulation,
// la fusion entre deux téléphones, et un texte piégé dans l'adresse.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, stock, nombre } from './caisse.mjs';
const { t, fin } = compteur('t388');
const { s, port } = await serveur();
const b = await chromium.launch();
const { ctx, p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique());
await p.evaluate(() => { window.__ouvert = []; window.open = u => { window.__ouvert.push(String(u)); return null; }; });

const panierDe = L => p.evaluate(L => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); viderPanier(); clientVente = null; for (const [id, q] of L) { const a = DB.articles.find(x => x.id === id); for (let i = 0; i < q; i++) addPanier(a, 0); } ouvrirPanier(); }, L);
const caisse = () => p.evaluate(() => caisseAttendue());

// ── 1) UNE COMMANDE DEPUIS LE PANIER : ACOMPTE MOITIÉ EN ORANGE, LIVRAISON 500 ─
const stk0 = await stock(p, 4), cai0 = await caisse();
await panierDe([[4, 2], [3, 1]]);                       // 2 huiles (2 600) + 1 savon (650) = 3 250
await p.waitForTimeout(200);
t(await p.locator('#btn-livrer').isVisible(), 'dans le panier, le bouton « 🛵 À livrer » est là, à côté de « Mettre de côté »');
await p.click('#btn-livrer'); await p.waitForTimeout(250);
t(await p.evaluate(() => document.getElementById('ov-liv-new').classList.contains('show')), 'la feuille de la commande s\'ouvre');
await p.fill('#liv-nm', 'Brenda'); await p.fill('#liv-tel', '699112233');
await p.fill('#liv-adr', 'Bonamoussadi, après la pharmacie');
await p.click('#liv-frais button[data-v="500"]');
await p.click('#liv-ac button[data-v="moitie"]');
await p.click('#liv-mode button[data-v="orange"]');
const affiche = await p.evaluate(() => document.getElementById('liv-new-tot').textContent.replace(/\s+/g, ' '));
t(nombre(affiche.match(/Total\s*([\d\s  ]+)/)[1]) === 3750 && /Payé maintenant 1 875/.test(affiche.replace(/[  ]/g, ' ')), `la feuille dit le total avec la livraison et ce qui est payé maintenant (« ${affiche.trim()} »)`);
await p.click('#liv-ok'); await p.waitForTimeout(700);
const r1 = await p.evaluate(() => {
  const c = DB.livraisons[DB.livraisons.length - 1], v = DB.ventes.find(x => x.id === c.venteId), cl = DB.clients.find(x => x.id === c.clientId);
  const enc = DB.encaissements.filter(e => e.liv === c.id);
  return { c: JSON.parse(JSON.stringify(c)), v: JSON.parse(JSON.stringify(v)), cl: JSON.parse(JSON.stringify(cl)), enc, reste: livReste(c),
    ouvert: document.getElementById('ov-liv-new').classList.contains('show') };
});
t(r1.v && r1.v.paiement.mode === 'credit' && r1.v.total === 3750 && r1.v.lignes.some(l => /Livraison/.test(l.nm) && l.px === 500), `c'est une vraie vente à crédit de 3 750 F, livraison comprise (${r1.v && r1.v.total})`);
t(await stock(p, 4) === stk0 - 2, `les 2 huiles sortent du stock tout de suite : elles sont mises de côté pour de vrai (${stk0} → ${await stock(p, 4)})`);
t(r1.cl.nm === 'Brenda' && r1.cl.tel === '699112233', 'la cliente est créée avec son numéro WhatsApp');
t(r1.enc.length === 1 && r1.enc[0].amt === 1875 && r1.enc[0].mode === 'orange', `l'acompte est un vrai versement, en Orange Money (${JSON.stringify(r1.enc.map(e => [e.amt, e.mode]))})`);
t(r1.cl.credit === 1875 && r1.reste === 1875, `il reste 1 875 F à payer à la livraison (dette ${r1.cl.credit}, reste ${r1.reste})`);
t(await caisse() === cai0, 'l\'acompte en Orange n\'entre pas dans le tiroir : la caisse attendue ne bouge pas');
t(r1.c.etat === 'nouvelle' && r1.c.adresse === 'Bonamoussadi, après la pharmacie' && !r1.ouvert, 'la commande est enregistrée, « nouvelle », avec son adresse');

// ── 2) LA PASTILLE « 🛵 1 » ET LES ÉTAPES ────────────────────────────────
await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); viderPanier(); majCote(); });
await p.waitForTimeout(150);
t(await p.evaluate(() => { const b = document.querySelector('#cote-bar .liv-pa'); return !!b && !document.getElementById('cote-bar').hidden && /1/.test(b.textContent); }), 'sur la caisse, la pastille « 🛵 1 » montre la commande en cours');
await p.click('#cote-bar .liv-pa'); await p.waitForTimeout(200);
const res0 = await p.evaluate(() => [...document.querySelectorAll('#livs-z .liv-res b')].map(b => b.textContent));
t(res0[0] === '1' && nombre(res0[1]) === 1875 && nombre(res0[2]) === 0, `le résumé : 1 en cours, 1 875 à encaisser, rien encore chez les livreurs (${res0.join(' | ')})`);
for (const lbl of [/prête/i, /partie/i, /livrée/i]) { await p.click('#livs-z .liv-suiv'); await p.waitForTimeout(150); }
const r2 = await p.evaluate(() => ({ etat: DB.livraisons[DB.livraisons.length - 1].etat, res: [...document.querySelectorAll('#livs-z .liv-res b')].map(b => b.textContent),
  et: document.querySelectorAll('#livs-z .liv-et span.on').length }));
t(r2.etat === 'livree' && r2.et === 4, `trois touchers : prête, partie, livrée (${r2.etat})`);
t(nombre(r2.res[2]) === 1875, `livrée mais pas encore payée : 1 875 F sont « chez les livreurs » (${r2.res[2]})`);

// ── 3) L'ARGENT ARRIVE : EN ESPÈCES, DANS LE TIROIR ─────────────────────
await p.click('#livs-z .liv-mode button[data-v="especes"]'); await p.waitForTimeout(100);
await p.click('#livs-z .liv-pay'); await p.waitForTimeout(250);
const r3 = await p.evaluate(() => { const c = DB.livraisons[DB.livraisons.length - 1]; return { reste: livReste(c), finie: livFinie(c), credit: DB.clients.find(x => x.id === c.clientId).credit,
  enc: DB.encaissements.filter(e => e.liv === c.id).map(e => [e.amt, e.mode]), n: livEnCours().length }; });
t(r3.reste === 0 && r3.finie && r3.credit === 0 && r3.n === 0, `« Argent reçu » : la commande est payée et terminée (${JSON.stringify(r3.enc)})`);
t(await caisse() === cai0 + 1875, `les 1 875 F en espèces entrent dans le tiroir le jour où ils arrivent (${cai0} → ${await caisse()})`);
// 24.87 — il a livré : la boutique « vend aussi en ligne » (t390).
// 24.96 — le patron : « l'écran est encombré ». Plus de « 🛵 0 » par-dessus l'étagère.
{ const z = await p.evaluate(() => { majCote(); const bar = document.getElementById('cote-bar'); return { vu: !bar.hidden, ou: DB.cfg.ouVend, bliv: !!document.getElementById('btn-livrer') }; });
  t(!z.vu && z.ou === 'les2' && z.bliv, `plus de commande en cours : la pastille s'en va (aucun « 🛵 0 » sur les articles) ; « 🛵 À livrer » reste dans le panier`); }

// ── 4) UNE COMMANDE ANNULÉE : LE STOCK REVIENT ──────────────────────────
const stk1 = await stock(p, 5);
await panierDe([[5, 1]]);
await p.click('#btn-livrer'); await p.waitForTimeout(200);
await p.fill('#liv-nm', 'Awa'); await p.click('#liv-ok'); await p.waitForTimeout(600);
t(await stock(p, 5) === stk1 - 1, 'une deuxième commande, pour Awa (cliente déjà connue), sort un lait du stock');
const awa = await p.evaluate(() => DB.clients.filter(c => c.nm === 'Awa').length);
t(awa === 1, `Awa n'est pas créée une deuxième fois (${awa})`);
await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); ouvrirLivraisons(); });
await p.click('#livs-z .liv-x'); await p.waitForTimeout(400);
const r4 = await p.evaluate(() => { const c = DB.livraisons[DB.livraisons.length - 1]; return { etat: c.etat, annulee: DB.ventes.find(v => v.id === c.venteId).annulee, credit: DB.clients.find(x => x.id === c.clientId).credit }; });
t(r4.etat === 'annulee' && r4.annulee && r4.credit === 0, `annulée : la vente l'est aussi, Awa ne doit plus rien (${JSON.stringify(r4)})`);
t(await stock(p, 5) === stk1, 'et le lait revient dans le stock');

// ── 4 bis) LE BANDEAU « ANNULER LA VENTE » ANNULE AUSSI LA COMMANDE ───
await panierDe([[3, 1]]);
await p.click('#btn-livrer'); await p.waitForTimeout(200);
await p.fill('#liv-nm', 'Awa'); await p.click('#liv-ok'); await p.waitForTimeout(600);
const n4 = await p.evaluate(() => livEnCours().length);
await p.evaluate(async () => { try { annulerDerniereVente(); } catch (e) {} await new Promise(r => setTimeout(r, 200)); try { confirmerAnnulVente(); } catch (e) {} });
await p.waitForTimeout(300);
const r4b = await p.evaluate(() => { const c = DB.livraisons[DB.livraisons.length - 1]; return { venteAnnulee: DB.ventes.find(v => v.id === c.venteId).annulee, enCours: livEnCours().length, fini: livFinie(c) }; });
t(r4b.venteAnnulee && r4b.fini && r4b.enCours === n4 - 1, `« Annuler la vente » juste après : la commande n'est plus en cours (${JSON.stringify(r4b)})`);

// ── 5) DEUX TÉLÉPHONES : LA PLUS RÉCENTE GAGNE, UNE ANNULATION COLLE ─────
const r5 = await p.evaluate(() => {
  const base = JSON.parse(JSON.stringify(DB)), autre = JSON.parse(JSON.stringify(DB));
  const id = 'devA_' + Date.now() + '_zz';
  base.livraisons.push({ id, venteId: null, etat: 'prete', maj: 1000, nm: 'X' });
  autre.livraisons.push({ id, venteId: null, etat: 'route', maj: 2000, nm: 'X' });
  const m1 = mergeDB(JSON.parse(JSON.stringify(base)), JSON.parse(JSON.stringify(autre))).livraisons.find(c => c.id === id).etat;
  autre.livraisons.find(c => c.id === id).etat = 'annulee'; autre.livraisons.find(c => c.id === id).maj = 500;
  base.livraisons.find(c => c.id === id).maj = 9000;
  const m2 = mergeDB(JSON.parse(JSON.stringify(base)), JSON.parse(JSON.stringify(autre))).livraisons.find(c => c.id === id).etat;
  return { m1, m2 };
});
t(r5.m1 === 'route', `la fusion garde l'étape la plus récente (${r5.m1})`);
t(r5.m2 === 'annulee', `une annulation colle, même plus ancienne (${r5.m2})`);

// ── 6) UNE ADRESSE PIÉGÉE NE S'EXÉCUTE PAS ──────────────────────────────
await panierDe([[2, 1]]);
await p.click('#btn-livrer'); await p.waitForTimeout(200);
await p.fill('#liv-nm', 'Test'); await p.fill('#liv-adr', '<img src=x onerror="window.__pirate=1">Rue');
await p.click('#liv-ok'); await p.waitForTimeout(600);
await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); ouvrirLivraisons(); }); await p.waitForTimeout(300);
t(await p.evaluate(() => !window.__pirate && !document.querySelector('#livs-z img')), 'une adresse piégée s\'affiche comme du texte, rien ne s\'exécute');

// ── 7) LE MESSAGE WHATSAPP AU CLIENT ────────────────────────────────────
const w = await p.evaluate(() => { const c = DB.livraisons.find(x => x.nm === 'Brenda'); window.__ouvert = []; livWhatsApp(String(c.id).replace(/[^A-Za-z0-9_.-]/g, '')); return window.__ouvert[0] || ''; });
t(/^https:\/\/wa\.me\/237699112233\?text=/.test(w) && /Merci%20Brenda/.test(w), `« 💬 WhatsApp » ouvre la conversation de Brenda avec un message déjà écrit (${w.slice(0, 60)}…)`);

t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
