// t377 — « PIN OUBLIÉ » : LE MESSAGE AU SUPPORT PORTE LE BON CODE (24.64).
// Le patron, le 29/11/2026, a reçu sur le WhatsApp du support :
//   « Je demande une réinitialisation PIN serveur. Téléphone: 658137167
//     Code boutique: 00000 00000 »
// puis : « peut-être c'est notre application qui envoie mal le message ».
// C'était bien elle : 00000 00000 est le code de la boutique d'exemple. Sur
// l'écran « PIN oublié », le commerçant n'est pas connecté, et le message
// prenait le code de la boutique EN MÉMOIRE — la démo s'il l'avait essayée.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t377');
const { s, port } = await serveur();
const b = await chromium.launch();
const { ctx, p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique());
const CODE = await p.evaluate(() => DB.cfg.code);
// Le bouton « 📞 Écrire au support » de l'écran « PIN oublié », tel qu'il est.
const demander = (tel) => p.evaluate((tel) => {
  window.__toasts = []; let u = ''; const o = window.open; window.open = x => { u = x; };
  try { ouvrirResetPin(); document.getElementById('rp-tel').value = tel; demanderResetSupport(); } finally { window.open = o; fermerResetPin(); }
  const m = decodeURIComponent((u.split('?text=')[1]) || '');
  return { m, envoye: !!u, toasts: window.__toasts.join(' / ') };
}, tel);

// ── 1. Sa boutique est ouverte : son code, comme avant ──
let r = await demander('658137167');
t(r.envoye && r.m.includes('Code boutique: ' + CODE) && /Ets Marie/.test(r.m), `boutique ouverte : le message porte son code et son nom (« ${r.m.split('\n').find(l => /Code/.test(l))} »)`);
t(/Téléphone: \+?\d*658137167/.test(r.m), 'et le numéro qu\'il a écrit');
t(!/Justificatif/.test(r.m) && /Réf: RP-\d{6}/.test(r.m), 'la référence n\'est plus appelée « justificatif » : elle ne prouve rien, c\'est un numéro de demande');

// ── 2. Il a essayé la démo, puis a oublié son PIN : SON code, pas 00000 00000 ──
await p.evaluate(async () => { document.querySelectorAll('.ov').forEach(x => x.classList.remove('show')); await entrerDemo(); });
const demo = await p.evaluate(() => ({ code: DB.cfg.code, demo: estDemo() }));
t(demo.demo && demo.code === '00000 00000', `la démo est ouverte (code ${demo.code})`);
r = await demander('658137167');
t(r.envoye && !r.m.includes('00000 00000'), `le code de la démo n'est plus jamais envoyé (avant : « Code boutique: 00000 00000 »)`);
t(r.m.includes(CODE) && /Ets Marie/.test(r.m), `c'est sa vraie boutique, mise de côté pendant la démo, qui est envoyée (« ${r.m.split('\n').find(l => /Code/.test(l))} »)`);

// ── 3. Un téléphone qui n'a jamais eu de vraie boutique : on le dit ──
// (données simulées : la copie de côté et la liste des boutiques sont effacées)
await p.evaluate(() => { ['myboutiq_v6_avant_demo', 'myboutiq_mesboutiques'].forEach(k => localStorage.removeItem(k)); });
r = await demander('658137167');
t(r.envoye && /Code boutique: inconnu sur ce téléphone/.test(r.m) && !/00000/.test(r.m), `aucune boutique connue : « inconnu sur ce téléphone », au lieu d'un code faux`);

// ── 4. Une boutique ouverte avant avec CE numéro sur ce téléphone : retrouvée ──
await p.evaluate(() => { localStorage.setItem('myboutiq_mesboutiques', JSON.stringify([
  { code: '11111 22222', nom: 'Chez Paul', prop: 'tel:58137167' },
  { code: '33333 44444', nom: 'Autre patron', prop: 'tel:99887766' }])); });
r = await demander('+237 658 137 167');
t(r.m.includes('11111 22222 (Chez Paul)'), `la boutique déjà ouverte avec ce numéro est envoyée (« ${r.m.split('\n').find(l => /Code/.test(l))} »)`);
t(!r.m.includes('33333 44444'), 'pas celle d\'un autre patron qui a utilisé ce téléphone');

// ── 5. Sans numéro, rien ne part : le support ne pourrait rien vérifier ──
r = await demander('');
t(!r.envoye && /numéro/.test(r.toasts), `numéro vide : pas de message, « ${r.toasts} »`);
r = await demander('12 34');
t(!r.envoye, 'numéro trop court : pas de message non plus');

// ── 6. Côté patron administrateur : la ligne 🔑 se voit en ouvrant les Réglages ──
// Le patron : « Où précisément dans admin ? » puis « Je ne vois pas ». Les
// lignes admin n'étaient montrées qu'une fois, 4 s après le démarrage.
// (le téléphone a déjà eu la réponse « administrateur » du serveur : mb_admin = 1)
const adm = await p.evaluate(() => {
  quitterDemo && estDemo() && (DB = JSON.parse(localStorage.getItem('myboutiq_v6') || 'null') || DB);
  ['row-repin', 'row-annonce'].forEach(id => { const e = document.getElementById(id); if (e) e.style.display = 'none'; });
  localStorage.setItem('mb_admin', '1'); role = 'patron';
  goSt();
  const r = document.getElementById('row-repin'), pane = r && r.closest('[id^="pane-"]');
  const onglet = pane && document.getElementById('tb-' + pane.id.replace('pane-', ''));
  const sec = r && r.closest('.stsc'), titre = sec && sec.querySelector('.sttit');
  const res = { vu: !!r && r.style.display !== 'none', onglet: onglet ? onglet.textContent : '', section: titre ? titre.textContent : '', annonce: document.getElementById('row-annonce').style.display !== 'none' };
  localStorage.setItem('mb_admin', '0');
  ['row-repin', 'row-annonce'].forEach(id => { document.getElementById(id).style.display = 'none'; });
  goSt(); res.cacheNon = document.getElementById('row-repin').style.display !== 'none';
  return res;
});
t(adm.vu && adm.annonce, `téléphone administrateur : en ouvrant les Réglages, « 🔑 Réinitialiser le PIN » se montre (avant : seulement si le serveur avait répondu dans les 4 s du démarrage)`);
t(/Compte/.test(adm.onglet) && /Sauvegarde/.test(adm.section), `elle est dans l'onglet « ${adm.onglet} », section « ${adm.section} »`);
t(!adm.cacheNon, 'un téléphone qui n\'est pas administrateur ne la voit pas');

t(!errs.length, `aucune erreur JavaScript (${errs.slice(0, 2).join(' / ')})`);
await ctx.close(); await b.close(); s.close();
fin();
