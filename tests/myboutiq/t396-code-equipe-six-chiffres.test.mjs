// t396 — 24.93 : TOUT NOUVEAU CODE ÉQUIPE A SIX CHIFFRES (audit O1, 04/12/2026).
// Le code équipe ouvre la lecture de toute la boutique (clients et dettes
// compris) à qui connaît aussi le code boutique. Le serveur laisse 120 essais
// par code et par jour, et le patron refuse le blocage après des erreurs :
// 4 chiffres tombent en 42 jours en moyenne, 6 en 11 ans.
//  · Le code tiré au sort par « Nouveau » a 6 chiffres, jamais le PIN du patron.
//  · Les codes à 4 chiffres déjà donnés restent valables : personne dehors.
//  · Le champ « PIN équipe » de la porte acceptait 4 caractères seulement :
//    un code à 6 y était coupé. Mesuré avant : « 482913 » tapé → « 4829 ».
import { chromium, serveur, compteur, couperInternet } from './lib.mjs';
import { nouvelleBoutique } from './caisse.mjs';
import { fauxSupaScript } from './faux-supa.mjs';
const { t, fin } = compteur('t396');
const { s, port } = await serveur();
const b = await chromium.launch();
const CODE = 'MARI0001', PIN = '123456';

async function telephone(db, { equipe }) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fr-FR', timezoneId: 'Africa/Douala' });
  await ctx.addInitScript(fauxSupaScript());
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
  await couperInternet(p, port);
  await p.goto(`http://127.0.0.1:${port}/politique-confidentialite.html`);
  await p.evaluate(db => { localStorage.clear(); localStorage.setItem('myboutiq_v6', JSON.stringify(db)); }, db);
  await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForTimeout(1200);
  return { ctx, p, errs, equipe };
}
const rangee = d => ({ id: 'r1', code: CODE, nom: 'Ets Marie', owner_id: 'x', actif: true, plan: 'gratuit', updated_at: new Date().toISOString(), data: JSON.parse(JSON.stringify(d)), pin_vendeur_clair: null });

// ── 1. Le téléphone du patron, avec un vieux code à 4 chiffres ──────────
const base = nouvelleBoutique(); base.cfg.code = CODE; base.cfg.pinVendeur = '4321'; base.cfg.pvPose = 1;
const P = await telephone(base, { equipe: '4321' });
await P.p.evaluate(([rg, PIN, CODE]) => {
  __fs.boutiques = [rg]; __fs.pins[CODE] = PIN; __fs.pinsVendeur[CODE] = '4321';
  // ⚠️ Le faux serveur ne joue pas le déclencheur `_maj_empreintes_pin` du
  // vrai (le patron écrit cfg.pinVendeur → le serveur en garde l'empreinte).
  // On le joue ici, sur la seule écriture du patron, pour que la vérification
  // « essayer la porte avec ce code » réponde comme en production.
  const c = window.supabase.createClient('u', 'k'), rpc = c.rpc;
  c.rpc = function (nom, a) {
    if (nom === 'boutique_ecrire2' && a && String(a.p_pin) === PIN && a.p_data && a.p_data.cfg && String(a.p_data.cfg.pinVendeur || '').length >= 4)
      __fs.pinsVendeur[a.p_code] = String(a.p_data.cfg.pinVendeur);
    return rpc.apply(this, arguments);
  };
  window.__toasts = []; const st = window.showToast; window.showToast = function (m) { window.__toasts.push(String(m)); try { return st.apply(this, arguments); } catch (e) {} };
  window.parler = () => {}; window.confirm = () => true; window.alert = () => {}; _demarre = true;
  try { assurerConnexionSupa(); } catch (e) {}
  role = 'patron'; _shopPin = PIN; lancerApp();
}, [rangee(base), PIN, CODE]);
await P.p.waitForTimeout(800);

const a = await P.p.evaluate(() => { DB = migrateDBData(DB); save(); _teamCodeShown = false; revealTeamCode();
  return { ok: assurerPinVendeur(), pin: DB.cfg.pinVendeur, vu: document.getElementById('teamcode-val').textContent }; });
t(a.ok && a.pin === '4321' && a.vu === '4321', `un code à 4 chiffres déjà donné reste valable et lisible : personne n'est mis dehors (${a.vu})`);

// ── 2. « Nouveau code » : six chiffres, vérifiés au serveur ─────────────
await P.p.evaluate(() => { window.__toasts = []; _suppressSync = false; creerNouveauCodeEquipe(); });
await P.p.waitForTimeout(2500);
const n = await P.p.evaluate(() => ({ pin: String(DB.cfg.pinVendeur), vu: document.getElementById('teamcode-val').textContent, toast: __toasts.join(' / '), serveur: __fs.pinsVendeur[DB.cfg.code] }));
t(/^\d{6}$/.test(n.pin), `le nouveau code équipe a 6 chiffres (${n.pin}) — avant : 4`);
t(n.serveur === n.pin && /le serveur l'accepte/.test(n.toast), `il n'est annoncé qu'une fois le serveur d'accord (« ${n.toast.slice(0, 90)} »)`);
t(n.vu === n.pin.slice(0, 3) + ' ' + n.pin.slice(3) && n.toast.includes(n.pin.slice(0, 3) + ' ' + n.pin.slice(3)),
  `il se lit en deux paquets de trois, comme un numéro de téléphone (« ${n.vu} »)`);

// Le hasard tombe sur le PIN du patron : on prend le suivant. Et sans `crypto`, toujours 6 chiffres.
const h = await P.p.evaluate(async () => {
  _suppressSync = true;   // ici seulement le tirage : pas d'aller-retour serveur
  const garde = crypto.getRandomValues.bind(crypto), res = {};
  crypto.getRandomValues = (x) => { x[0] = 23456; return x; };          // 100000 + 23456 = 123456 = le PIN du patron
  _remplacerCodeEquipe(); res.collision = String(DB.cfg.pinVendeur);
  crypto.getRandomValues = (x) => { x[0] = 899999; return x; };          // 999999 : le plus grand
  DB.cfg.pin = '999999'; _remplacerCodeEquipe(); res.bord = String(DB.cfg.pinVendeur); DB.cfg.pin = '123456';
  crypto.getRandomValues = () => { throw new Error('pas de crypto'); };
  const vus = []; for (let i = 0; i < 40; i++) { _remplacerCodeEquipe(); vus.push(String(DB.cfg.pinVendeur)); }
  crypto.getRandomValues = garde;
  res.sansCrypto = vus.every(v => /^\d{6}$/.test(v)); res.differents = new Set(vus).size;
  return res;
});
t(h.collision !== '123456' && /^\d{6}$/.test(h.collision), `tiré sur le PIN du patron : un autre code (${h.collision})`);
t(h.bord === '100000', `au bord (999999 = PIN du patron) : toujours 6 chiffres (${h.bord})`);
t(h.sansCrypto && h.differents > 30, `sans le hasard sûr du téléphone, toujours 6 chiffres (${h.differents} codes différents sur 40)`);
// ── 2 bis. « Voir chez les boutiques voisines » (audit O5) ─────────────
// Le serveur refuse cette recherche à tout le monde : elle finissait toujours
// en « ⚠️ Erreur de recherche ». Mesuré avant : la ligne visible, et l'appel parti.
const v = await P.p.evaluate(async () => {
  DB.cfg.facon = DB.cfg.facon || 'detail';   // sinon le catalogue pose d'abord « comment tu vends ? »
  const avant = __fs.appels.length;
  const ligne = [...document.querySelectorAll('#ov-porte .stit2')].find(e => /ouvrirCatalogueRegional/.test(e.getAttribute('onclick') || ''));
  await ouvrirCatalogueRegional(); await new Promise(r => setTimeout(r, 600));
  return { cachee: !!ligne && ligne.style.display === 'none', appel: __fs.appels.slice(avant).some(a => /catalogue_regional/.test(a.quoi)),
    catalogue: document.getElementById('ov-choixart').classList.contains('show'), erreur: /Erreur de recherche/.test((document.getElementById('catalog-cnt') || {}).textContent || '') };
});
t(v.cachee && !v.appel && v.catalogue && !v.erreur, `« Voir chez les voisines » : la ligne est cachée, et un vieux chemin ouvre le catalogue sans appeler le serveur (cachée ${v.cachee}, appel ${v.appel}, catalogue ${v.catalogue})`);
t(P.errs.length === 0, 'aucune erreur JS chez le patron' + (P.errs.length ? ' : ' + P.errs.join(' | ') : ''));
await P.ctx.close();

// ── 3. Le vendeur tape son code à 6 chiffres à la porte ─────────────────
{
  const d = nouvelleBoutique(); d.cfg.code = CODE; d.cfg.pinVendeur = '482913'; d.cfg.pvPose = 1;
  d.equipe = [{ id: 1, nm: 'Marie', role: 'patron', actif: true }, { id: 2, nm: 'Junior', role: 'vendeur', actif: true, perms: { vente: true } }];
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fr-FR' });
  await ctx.addInitScript(fauxSupaScript());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
  await couperInternet(p, port);
  await p.goto(`http://127.0.0.1:${port}/index.html?entrer=deja`); await p.waitForTimeout(1500);
  await p.evaluate(() => { const f = document.getElementById('fv'); f.style.display = 'block'; const i = document.getElementById('v-pin'); i.value = ''; });
  await p.click('#v-pin'); await p.keyboard.type('482913');
  const tape = await p.evaluate(() => document.getElementById('v-pin').value);
  t(tape === '482913', `le champ « PIN équipe » prend les 6 chiffres (« ${tape} ») — avant : coupé à 4`);
  await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForTimeout(1200);
  await p.evaluate(async (d) => {
    window.__toasts = []; const st = window.showToast; window.showToast = function (m) { window.__toasts.push(String(m)); try { return st.apply(this, arguments); } catch (e) {} };
    __fs.boutiques = [{ id: 'r1', code: d.cfg.code, nom: d.cfg.nom, owner_id: 'x', actif: true, data: JSON.parse(JSON.stringify(d)) }];
    __fs.pins[d.cfg.code] = '123456'; __fs.pinsVendeur[d.cfg.code] = '482913';
    supa = window.supabase.createClient('u', 'k'); _suppressSync = true;
    DB = migrateDBData(JSON.parse(JSON.stringify(d))); localStorage.setItem('myboutiq_v6', JSON.stringify(DB));
    document.getElementById('v-code').value = d.cfg.code; document.getElementById('v-nom').value = 'Junior';
    document.getElementById('v-pin').value = '482 913';     // dicté comme le patron l'a lu
    await loginV();
  }, d);
  await p.waitForTimeout(2500);
  // Le code équipe a ouvert la boutique ; vient ensuite sa serrure personnelle
  // (« Pose ton code »), comme pour tout vendeur qui n'en a pas encore.
  const r = await p.evaluate(() => { const c = document.getElementById('cv-1');
    return { cle: _shopPin, perso: !!c && c.offsetParent !== null, toast: window.__toasts.join(' / ') }; });
  t(r.cle === '482913' && r.perso && !/incorrect|ne marche plus/.test(r.toast),
    `Junior entre avec « 482 913 » (l'espace ne gêne pas) : le serveur ouvre, on lui propose sa serrure personnelle${r.perso ? '' : ' — ' + r.toast}`);
  t(errs.length === 0, 'aucune erreur JS chez le vendeur' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

await b.close(); s.close();
fin();
