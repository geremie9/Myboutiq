// t451 — LE CARNET DE COMMANDES (25.23).
// La simulation de 204 commerçants (23/12) : 14 métiers sur 51 — couture,
// pressing, réparateur, traiteur, menuisier, garage… — promettent une DATE,
// et l'app n'en gardait aucune. Ici, en vrais touchers : le jour, « il vient
// chercher », un acompte libre, une note, une photo ; puis le retard, le
// ticket, les rappels, l'archivage et les anciennes commandes sans date.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, stock, nombre } from './caisse.mjs';
const { t, fin } = compteur('t451');
const { s, port } = await serveur();
const b = await chromium.launch();
const { ctx, p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique());
await p.setViewportSize({ width: 390, height: 844 });
await p.evaluate(() => { window.__ouvert = []; window.open = u => { window.__ouvert.push(String(u)); return null; }; });
const fermer = () => p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); });
const feuille = async L => {
  await fermer();
  await p.evaluate(L => { viderPanier(); clientVente = null; for (const [id, q] of L) { const a = DB.articles.find(x => x.id === id); for (let i = 0; i < q; i++) addPanier(a, 0); } ouvrirPanier(); }, L);
  await p.waitForTimeout(200); await p.click('#btn-livrer'); await p.waitForTimeout(300);
};
const valider = async () => { await p.click('#liv-ok'); await p.waitForTimeout(700); };
const caisse = () => p.evaluate(() => caisseAttendue());
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4EIAAAxAgH+3fZKfQAAAABJRU5ErkJggg==', 'base64');

// ── 1) LA FEUILLE ───────────────────────────────────────────────────────
const stk0 = await stock(p, 4), cai0 = await caisse();
await p.evaluate(() => { DB.cfg.ouVend = 'boutique'; save(); });
await feuille([[3, 1]]);
t(await p.evaluate(() => document.querySelector('#liv-mo button.on').dataset.v) === 'retrait', 'il vend « En boutique » : la première commande propose « Il vient chercher »');
await p.evaluate(() => { delete DB.cfg.ouVend; save(); });
await feuille([[4, 2], [3, 1]]);                        // 2 × 1 300 + 650 = 3 250
const g = await p.evaluate(() => { const l = [...document.querySelectorAll('#liv-pour button')].map(b => b.getBoundingClientRect());
  return { n: l.length, l: Math.min(...l.map(r => r.width)), h: Math.min(...l.map(r => r.height)), large: document.getElementById('liv-new-z').scrollWidth <= document.getElementById('liv-new-z').clientWidth + 1 }; });
t(g.n === 8 && g.l >= 60 && g.h >= 48 && g.large, `sept jours et « Autre », assez larges pour le doigt (${Math.round(g.l)} × ${Math.round(g.h)} px)`);
await p.click('#liv-mo button[data-v="retrait"]');
t(!(await p.locator('#liv-adr').isVisible()) && /retrait/i.test(await p.locator('#liv-ac-rien').textContent()), '« Il vient chercher » : plus d\'adresse ni de frais, et on paie « au retrait »');
await p.fill('#liv-nm', 'Brenda'); await p.fill('#liv-tel', '699112233');
await p.locator('#liv-pour button').nth(0).click();
await p.click('#liv-ac button[data-v="libre"]'); await p.fill('#liv-ac-mt', '1000');
await p.fill('#liv-note', 'Taille 42, <b>tissu</b> bleu');
await p.setInputFiles('#liv-ph-in', { name: 'robe.png', mimeType: 'image/png', buffer: PNG }); await p.waitForTimeout(400);
t(await p.locator('#liv-ph-b img').count() === 1, 'la photo du modèle s\'affiche dans son bouton');
const tot = (await p.locator('#liv-new-tot').textContent()).replace(/[\s\u202f\u00a0]+/g, ' ');
t(/Payé maintenant 1 000/.test(tot) && /au retrait 2 250/.test(tot), `le total dit ce qui est payé et ce qui reste (« ${tot.trim()} »)`);
await valider();
const r1 = await p.evaluate(() => { const c = DB.livraisons[0], v = DB.ventes.find(x => x.id === c.venteId); return { c: JSON.parse(JSON.stringify(c)), jour: isoJour(new Date()), total: v.total, mode: v.paiement.mode, reste: livReste(c), ou: DB.cfg.ouVend || '' }; });
t(r1.total === 3250 && r1.mode === 'credit' && r1.reste === 2250, `une vraie vente de 3 250 F, 1 000 F reçus, 2 250 F à payer (reste ${r1.reste})`);
t(await stock(p, 4) === stk0 - 2 && await caisse() === cai0 + 1000, `le stock sort et l'acompte entre dans le tiroir (${cai0} → ${await caisse()})`);
t(r1.c.num === 1 && r1.c.mode === 'retrait' && r1.c.pour === r1.jour && r1.c.adresse === '' && /^data:image\/jpeg/.test(r1.c.ph) && r1.c.ph.length < 25000, `la commande n° 1 garde le jour, le mode et la photo (${r1.c.pour}, ${r1.c.ph.length} octets)`);
t(r1.ou !== 'les2', 'un retrait en boutique ne le déclare pas « vend en ligne »');

// ── 2) DEUX AUTRES : EN RETARD, ET SANS DATE ────────────────────────────
await feuille([[3, 1]]);
t(await p.evaluate(() => document.querySelector('#liv-mo button.on').dataset.v) === 'retrait', 'la feuille suivante garde son geste : « il vient chercher »');
await p.fill('#liv-nm', 'Paul'); await p.locator('#liv-pour button').nth(3).click(); await valider();
await feuille([[5, 1]]); await p.fill('#liv-nm', 'Awa'); await valider();
await p.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 2); DB.livraisons[1].pour = isoJour(d); save(); viderPanier(); majCote(); updateNotifBadge(); });   // on vieillit la promesse
await fermer();
const pa = await p.evaluate(() => { const x = document.querySelector('#cote-bar .liv-pa'); return { txt: x.textContent.trim(), urg: x.classList.contains('urg'), cloche: document.getElementById('notif-badge').classList.contains('show') }; });
t(pa.urg && /2/.test(pa.txt) && pa.cloche, `sur la caisse, la pastille rouge compte ce qui presse (« ${pa.txt} »), la cloche aussi`);
await p.click('#cote-bar .liv-pa'); await p.waitForTimeout(250);
const li = await p.evaluate(() => ({ g: [...document.querySelectorAll('#livs-z .liv-gr')].map(x => x.textContent), n: [...document.querySelectorAll('#livs-z .liv-c .liv-h b')].map(x => x.textContent.trim()), b: document.querySelectorAll('#livs-z .liv-nt b').length, txt: document.getElementById('livs-z').textContent }));
t(li.g.join('|') === 'En retard|Aujourd\'hui|Sans date', `rangées par urgence (${li.g.join(', ')})`);
t(/Paul/.test(li.n[0]) && /Brenda/.test(li.n[1]) && /Awa/.test(li.n[2]), `le retard d'abord (${li.n.join(', ')})`);
t(li.b === 0 && /Taille 42/.test(li.txt) && /2 × /.test(li.txt), 'la carte montre la note (en texte, jamais en HTML) et les articles');

// ── 3) LE TICKET DU CLIENT ──────────────────────────────────────────────
const tk = await p.evaluate(() => { livTicket(String(DB.livraisons[0].id).replace(/[^A-Za-z0-9_.-]/g, '')); return { ecran: document.getElementById('recu-cont').innerText.replace(/[\u202f\u00a0]/g, ' '), wa: _recuTexte(dernierRecu).replace(/[\u202f\u00a0]/g, ' '), html: document.querySelectorAll('#recu-cont b b').length }; });
for (const [ou, x] of [['à l\'écran', tk.ecran], ['sur WhatsApp', tk.wa]])
  t(/Commande n°/.test(x) && /Déjà payé[\s:]*1 000/.test(x) && /Reste à payer[\s:]*2 250/.test(x) && /Taille 42/.test(x), `le ticket ${ou} : numéro, date, note, payé, reste`);
t(tk.html === 0 && await p.evaluate(async () => { const im = await _recuImage(dernierRecu); return im.size > 1000; }), 'l\'image du ticket se dessine aussi');
const simple = await p.evaluate(async () => { const v = DB.ventes[0]; return _livRecuLignes(_livDuRecu({ id: 'rien' })).length; });
t(simple === 0, 'le reçu d\'une vente ordinaire ne change pas');

// ── 4) LES RAPPELS ──────────────────────────────────────────────────────
const rp = await p.evaluate(() => { DB.notifs = []; checkNotifications(); checkNotifications(); return DB.notifs.map(n => n.msg).filter(m => /commande/i.test(m)); });
t(rp.length <= 1 && await p.evaluate(() => Object.keys(DB.cfg.lastNotifCheck.sent).filter(k => /^cmd-/.test(k)).length) === 1, 'la commande du jour se rappelle une seule fois');

// ── 5) PRÊTE, REMISE, PAYÉE ─────────────────────────────────────────────
await fermer(); await p.evaluate(() => ouvrirLivraisons()); await p.waitForTimeout(200);
const id = await p.evaluate(() => String(DB.livraisons[0].id).replace(/[^A-Za-z0-9_.-]/g, ''));
const carte = p.locator(`[id="liv-c-${id}"]`);
t(await carte.locator('.liv-et span').count() === 3, 'au retrait, trois étapes : à faire, prête, remise (pas de moto)');
await carte.locator('.liv-suiv').click(); await p.waitForTimeout(150);
const wa = await p.evaluate(id => { window.__ouvert = []; livWhatsApp(id); return decodeURIComponent(window.__ouvert[0] || '').replace(/[\u202f\u00a0]/g, ' '); }, id);
t(/prête/.test(wa) && /venir la chercher/.test(wa) && /2 250/.test(wa), 'WhatsApp : « ta commande est prête, tu peux venir la chercher », avec le reste');
await carte.locator('.liv-suiv').click(); await p.waitForTimeout(150);
await carte.locator('.liv-pay').click(); await p.waitForTimeout(250);
const f5 = await p.evaluate(() => ({ e: DB.livraisons[0].etat, r: livReste(DB.livraisons[0]), f: livFinie(DB.livraisons[0]), ph: DB.livraisons[0].ph }));
t(f5.e === 'livree' && f5.r === 0 && f5.f && f5.ph === '', 'remise et payée : terminée, et la photo ne pèse plus dans la synchro');
t(await caisse() === cai0 + 3250, `la caisse a bien reçu 3 250 F en deux fois (${await caisse() - cai0})`);

// ── 6) L'ARCHIVAGE N'AVALE PAS UNE COMMANDE OUVERTE ─────────────────────
const ar = await p.evaluate(() => { const c = DB.livraisons[1]; archiverAnciennesVentes(Date.now() + 1000); return { v: !!DB.ventes.find(v => v.id === c.venteId), ouverte: livEnCours().some(x => x.id === c.id) }; });
t(ar.v && ar.ouverte, 'après l\'archivage, la commande promise a toujours sa vente');

// ── 7) UNE COMMANDE D'AVANT LA 25.23 (sans mode ni date) ────────────────
const v7 = await p.evaluate(() => { const c = DB.livraisons[2]; ['mode', 'pour', 'num', 'note', 'ph'].forEach(k => delete c[k]); c.etat = 'prete'; renderLivraisons(); const z = document.getElementById('liv-c-' + String(c.id).replace(/[^A-Za-z0-9_.-]/g, '')); return { n: z.querySelectorAll('.liv-et span').length, moto: /partie/.test(z.textContent), bad: /undefined|NaN/.test(z.textContent) }; });
t(v7.n === 4 && v7.moto && !v7.bad, 'une ancienne commande reste une livraison, avec ses quatre étapes');

t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
