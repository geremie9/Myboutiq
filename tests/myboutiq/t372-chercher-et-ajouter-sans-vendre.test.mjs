// t372 — CHERCHER UN ARTICLE QU'ON N'A PAS : L'AJOUTER SANS VENDRE (24.56).
// Le patron, le 29/11/2026 : « quand je cherche un article et qu'il n'existe
// pas, le serveur répond et me donne un article ; ce n'est pas seulement pour
// vendre, je peux tout simplement le configurer ». Depuis la recherche, on
// VENDAIT forcément : l'article tombait dans le panier.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t372');
const { s, port } = await serveur();
const b = await chromium.launch();
const { p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique());
const ouvert = id => p.evaluate(id => document.getElementById(id).classList.contains('show'), id);
const proposer = async q => {
  await p.evaluate(() => document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')));
  await p.locator('#src-c').fill(q); await p.waitForTimeout(500);
  return p.evaluate(() => Array.from(document.querySelectorAll('#pgrid [onclick]')).filter(e => /creerEnVendant\(\d+\)/.test(e.getAttribute('onclick'))).map(e => e.textContent.trim()));
};

// ── 1. Un article du catalogue, pas encore dans la boutique ──
const props = await proposer('maggi');
t(props.length >= 1, `chercher « maggi » propose des articles du catalogue (${props.slice(0, 3).join(' | ')})`);
await p.evaluate(() => { const x = Array.from(document.querySelectorAll('#pgrid [onclick]')).find(e => /creerEnVendant\(0\)/.test(e.getAttribute('onclick'))); x.click(); });
await p.waitForTimeout(300);
const pad = await p.evaluate(() => ({ ok: document.getElementById('ppd-ok').textContent, aj: document.getElementById('ppd-ajout'), nm: document.getElementById('ppd-nm').textContent }));
const ajVu = await p.evaluate(() => { const a = document.getElementById('ppd-ajout'); return a && a.style.display !== 'none' ? a.textContent : ''; });
t((await ouvert('ov-prixpad')) && /Vendre/.test(pad.ok) && /sans vendre/.test(ajVu), `la question du prix offre « ${pad.ok.trim()} » ET « ${ajVu} »`);
const nom = pad.nm;
await p.locator('#ppd-px').fill('50');
await p.locator('#ppd-ajout').click(); await p.waitForTimeout(700);
const r = await p.evaluate(nm => { const a = DB.articles.find(x => x.nm === nm); return { a: a ? { px: a.px, img: !!a.img, um: a.um, sac: a.umSac } : null, panier: Object.keys(panier).length, q: document.getElementById('src-c').value, rg: document.getElementById('ov-rgb').classList.contains('show'), rgId: (typeof _rg !== 'undefined' && _rg) ? _rg.ids[0] : null, id: a ? a.id : null }; }, nom);
t(r.a && r.a.px === 50, `« ${nom} » est ajouté à la boutique à 50 F`);
t(r.panier === 0, 'rien dans le panier : ce n\'est pas une vente');
t(r.q === '', 'la recherche est vidée');
t(r.rg && r.rgId === r.id, '« Ranger » s\'ouvre sur cet article : stock, prix d\'achat, gros');

// ── 2. « Vendre » marche toujours : dans le panier ──
const props2 = await proposer('omo');
t(props2.length >= 1, `chercher « omo » : ${props2.slice(0, 2).join(' | ')}`);
await p.evaluate(() => { const x = Array.from(document.querySelectorAll('#pgrid [onclick]')).find(e => /creerEnVendant\(0\)/.test(e.getAttribute('onclick'))); x && x.click(); });
await p.waitForTimeout(300);
const nom2 = await p.evaluate(() => document.getElementById('ppd-nm').textContent);
await p.locator('#ppd-px').fill('100'); await p.locator('#ppd-ok').click(); await p.waitForTimeout(500);
const r2 = await p.evaluate(nm => { const a = DB.articles.find(x => x.nm === nm); return { a: !!a, panier: a ? (panier[a.id + '-0'] || 0) : 0 }; }, nom2);
t(r2.a && r2.panier === 1, `« Vendre » : « ${nom2} » créé et mis au panier, comme avant`);

// ── 3. « Créer moi-même » : le même choix ──
await p.evaluate(() => viderPanier());
await p.locator('#src-c').fill('Tomate Fraîche Kribi'); await p.waitForTimeout(500);
await p.evaluate(() => { const x = Array.from(document.querySelectorAll('#pgrid [onclick]')).find(e => /creerEnVendant\(-1\)/.test(e.getAttribute('onclick'))); x.click(); });
await p.waitForTimeout(300);
t(await p.evaluate(() => document.getElementById('ppd-ajout').style.display !== 'none'), '« Créer moi-même » offre aussi « L\'ajouter sans vendre »');
await p.locator('#ppd-px').fill('200'); await p.locator('#ppd-ajout').click(); await p.waitForTimeout(500);
const r3 = await p.evaluate(() => ({ a: !!DB.articles.find(x => /Tomate Fraîche Kribi/i.test(x.nm)), panier: Object.keys(panier).length }));
t(r3.a && r3.panier === 0, 'son propre article ajouté, panier vide');

// ── 4. Depuis l'étagère ou « changer le prix », pas de bouton en trop ──
await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); ouvrirPrixPad({ nom: 'Bougie', etagere: true }); });
t(await p.evaluate(() => document.getElementById('ppd-ajout').style.display === 'none'), 'hors recherche (étagère de départ), le bouton n\'apparaît pas');
t(!errs.length, `aucune erreur JavaScript (${errs.slice(0, 2).join(' / ')})`);
await b.close(); s.close();
fin();
