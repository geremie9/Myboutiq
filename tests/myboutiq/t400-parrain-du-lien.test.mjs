// t400 — LE PARRAIN DU LIEN (24.94, « go pour tout »).
// Le lien du parrainage et le reçu de MyVendeur portent « ?p=CODE ». Avant,
// personne ne le lisait : une boutique venue par un parrain ne gardait
// aucune trace de lui, et rien ne pourrait jamais le récompenser. On
// vérifie, dans la vraie page : le code du VRAI message de parrainage est
// lu au premier passage, gardé jusqu'à la création de la boutique et gravé
// dans cfg.origine.par ; un second lien ne remplace pas le premier ; un
// code mal formé (ou piégé) est ignoré ; le code boutique n'y est jamais.
import { chromium, serveur, compteur, couperInternet } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t400');
const { s, port } = await serveur();
const b = await chromium.launch();

// Le parrain : le lien que SON message de parrainage envoie vraiment.
const { p: pp, ctx: c0 } = await ouvrirCaisse(b, port, nouvelleBoutique());
const msg = await pp.evaluate(() => messageParrainage());
const code = (msg.match(/[?&]p=([A-Z0-9]+)/) || [])[1];
const cb = await pp.evaluate(() => DB.cfg.code);
t(/^[A-HJ-NP-Z2-9]{6}$/.test(code || '') && !msg.includes(cb), 'le message de parrainage porte ?p=' + code + ' (6 caractères au hasard), jamais le code boutique');
await c0.close();

async function visite(url, avant) {
  const ctx = await b.newContext({ locale: 'fr-FR' });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
  await couperInternet(p, port);
  if (avant) { await p.goto(`http://127.0.0.1:${port}/robots.txt`); await p.evaluate(avant); }
  await p.goto(`http://127.0.0.1:${port}${url}`); await p.waitForTimeout(1200);
  return { ctx, p, errs };
}
const lu = (p) => p.evaluate(() => ({ par: JSON.parse(localStorage.getItem('mb_parrain') || 'null'), org: _origineBoutique() }));

// Le filleul arrive par le lien.
let v = await visite(`/?site&p=${code}`);
let r = await lu(v.p);
t(r.par && r.par.c === code && r.par.ts > 0, 'premier passage par le lien : le code du parrain est gardé dans le téléphone');
t(r.org.par === code && r.org.s === 'parrainage', 'à la création de la boutique, il est gravé dans cfg.origine (par = ' + r.org.par + ', source « parrainage »)');
// Il revient plus tard par le lien d'un autre : le premier parrain reste.
await v.p.goto(`http://127.0.0.1:${port}/?site&p=ZZZ234`); await v.p.waitForTimeout(800);
t(((await lu(v.p)).par || {}).c === code, 'un second lien, d\'un autre parrain : le premier reste');
// Trois mois plus tard, sans boutique : le parrain est oublié, le nouveau compte.
await v.p.evaluate(() => { const o = JSON.parse(localStorage.getItem('mb_parrain')); o.ts -= 91 * 86400e3; localStorage.setItem('mb_parrain', JSON.stringify(o)); });
t(!(await lu(v.p)).org.par, 'au-delà de 90 jours, le vieux parrain n\'est plus gravé');
await v.p.goto(`http://127.0.0.1:${port}/?site&p=ZZZ234`); await v.p.waitForTimeout(800);
t((await lu(v.p)).org.par === 'ZZZ234', 'et un nouveau lien prend sa place');
t(!v.errs.length, 'aucune erreur dans la page' + (v.errs.length ? ' : ' + v.errs[0] : ''));
await v.ctx.close();

// Des codes qui n'en sont pas.
for (const [q, l] of [['p=<script>alert(1)</script>', 'piégé'], ['p=64972', 'un bout de code boutique (chiffres)'], ['p=PR-ABC-12345', 'un ancien code PR-…'], ['p=ABCDEF0', 'trop long, avec un 0']]) {
  v = await visite(`/?site&${q}`);
  r = await lu(v.p);
  t(!r.par && !r.org.par, 'code ' + l + ' : ignoré');
  await v.ctx.close();
}
// En minuscules (recopié à la main) : reconnu.
v = await visite(`/?site&p=${code.toLowerCase()}`);
t((await lu(v.p)).org.par === code, 'tapé en minuscules : reconnu quand même');
await v.ctx.close();
// Sans lien : rien de plus qu'avant.
v = await visite('/?site');
r = await lu(v.p);
t(!r.par && !('par' in r.org), 'venu sans lien : aucune trace de parrain');
await v.ctx.close();

await b.close(); s.close();
fin();
