// t457 — 25.29 : LE MÊME NUMÉRO, AVEC OU SANS SON +237, EST LE MÊME COMPTE.
// Le patron, le 27/12/2026 : « Corriger le +237 ». Mesuré en base le même
// jour : 5 comptes patron créés sans indicatif (« owner-693930689@ »,
// juillet à septembre 2026), et 3 numéros qui ont deux comptes, un avec et
// un sans indicatif. Rejoué ici contre le faux serveur (faux-supa.mjs) :
//   1. la création ne fabrique jamais un compte sans indicatif ;
//   2. elle ne fabrique pas un DEUXIÈME compte quand le numéro en a déjà
//      un sous l'autre écriture : elle entre dans celui-là ;
//   3. à la connexion, un compte vide ne cache plus la boutique de l'autre
//      écriture ;
//   4. jamais un autre indicatif deviné (225…), jamais un autre numéro.
import { chromium, serveur, compteur, couperInternet } from './lib.mjs';
import { nouvelleBoutique } from './caisse.mjs';
import { fauxSupaScript } from './faux-supa.mjs';
const { t, fin } = compteur('t457');
const { s, port } = await serveur();
const b = await chromium.launch();
const COURT = 'owner-693930689@myboutiq.app', LONG = 'owner-237693930689@myboutiq.app';

async function telephone(comptes, rows = []) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fr-FR', timezoneId: 'Africa/Douala' });
  await ctx.addInitScript(fauxSupaScript());
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
  await couperInternet(p, port);
  await p.goto(`http://127.0.0.1:${port}/politique-confidentialite.html`);
  await p.evaluate(() => localStorage.clear());
  await p.goto(`http://127.0.0.1:${port}/index.html`);
  await p.evaluate(([comptes, rows]) => { Object.assign(__fs.comptes, comptes); __fs.boutiques = rows; rows.forEach(r => { __fs.pins[r.code] = '123456'; }); __fs.latence = 20; }, [comptes, rows]);
  await p.waitForTimeout(1200);
  return { ctx, p, errs };
}
const rangee = (code, owner) => { const d = nouvelleBoutique(); d.cfg.code = code; d.cfg.ownerId = owner; delete d.cfg.pin;
  return { id: 'r-' + code, code, nom: 'Mbams', owner_id: owner, actif: true, plan: 'gratuit', abonne_jusqu: null, updated_at: new Date().toISOString(), data: d, pin_vendeur_clair: null }; };

// ── Les écritures sœurs ─────────────────────────────────────────────────
{
  const { ctx, p, errs } = await telephone({});
  const r = await p.evaluate(() => { obPays = PAYS.find(x => x.cc === '237');
    return { n: normalizePhone('693930689'), s: _ecrituresSoeurs('693930689'), a: _memeNumeroEmail('owner-693930689@myboutiq.app', '+237693930689'),
      b: _memeNumeroEmail('owner-225693930689@myboutiq.app', '693930689'), c: _memeNumeroEmail('owner-237699999999@myboutiq.app', '693930689') }; });
  t(r.n === '+237693930689' && r.s[0] === '693930689', `693930689 → ${r.n}, écriture sœur ${r.s.join(', ')}`);
  t(r.a && !r.b && !r.c, 'le compte sans indicatif est le même numéro ; jamais un autre indicatif, jamais un autre numéro');
  t(errs.length === 0, 'aucune erreur JS (écritures)' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

// ── 2) Création : le numéro a déjà un compte sans indicatif, même PIN ───
{
  const { ctx, p, errs } = await telephone({ [COURT]: { id: 'u-court', pin: '123456' } });
  const r = await p.evaluate(async () => { obPays = PAYS.find(x => x.cc === '237'); let inscrit = 0;
    const su = supa.auth.signUp; supa.auth.signUp = async function () { inscrit++; return su.apply(this, arguments); };
    const res = await signUpOwnerAuth('693930689', '123456');
    return { err: res.error ? String(res.error.message || res.error) : '', email: res.email, existant: !!res.existant, inscrit, session: __fs.session && __fs.session.user.email }; });
  t(!r.err && r.existant && r.email === COURT && r.session === COURT && r.inscrit === 0, `le compte sans indicatif est repris, aucun deuxième compte créé (${JSON.stringify(r)})`);
  t(errs.length === 0, 'aucune erreur JS (création)' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

// ── 1) Création : un numéro qui sortirait sans indicatif est refusé ─────
{
  const { ctx, p } = await telephone({});
  const r = await p.evaluate(async () => { obPays = null; window.paysParDefaut = () => ({ cc: '' }); window.__toasts = [];
    const st = showToast; window.showToast = m => { window.__toasts.push(String(m)); };
    goOb(5); document.getElementById('ob-nom').value = 'Mbams'; document.getElementById('ob-tel').value = '693930689'; document.getElementById('ob-pin').value = '135790';
    let inscrit = 0; const su = window.signUpOwnerAuth; window.signUpOwnerAuth = async function () { inscrit++; return su.apply(this, arguments); };
    await finaliserOb(); return { inscrit, toasts: window.__toasts.join(' | '), db: !!(DB && DB.cfg && DB.cfg.tel === '693930689') }; });
  t(r.inscrit === 0 && !r.db && /pays/.test(r.toasts), `sans pays, pas de compte « owner-693930689 » : il choisit son pays (« ${r.toasts} »)`);
  await ctx.close();
}

// ── 3) Connexion : le compte avec indicatif est vide, l'autre a la boutique
{
  const { ctx, p, errs } = await telephone({ [LONG]: { id: 'u-long', pin: '123456' }, [COURT]: { id: 'u-court', pin: '123456' } }, [rangee('11111 22222', 'u-court')]);
  const r = await p.evaluate(async () => { obPays = PAYS.find(x => x.cc === '237');
    await supa.auth.signInWithPassword({ email: 'owner-237693930689@myboutiq.app', password: '123456' });
    const x = await _boutiquesDuNumero('+237693930689', '123456', 'owner-237693930689@myboutiq.app');
    return { n: x.mes.length, email: x.email, session: __fs.session && __fs.session.user.email }; });
  t(r.n === 1 && r.email === COURT && r.session === COURT, `la boutique du compte sans indicatif s'ouvre (${JSON.stringify(r)})`);
  const r2 = await p.evaluate(async () => { __fs.boutiques = [];
    await supa.auth.signInWithPassword({ email: 'owner-237693930689@myboutiq.app', password: '123456' });
    const x = await _boutiquesDuNumero('+237693930689', '123456', 'owner-237693930689@myboutiq.app');
    return { n: x.mes.length, session: __fs.session && __fs.session.user.email }; });
  t(r2.n === 0 && r2.session === LONG, `rien ailleurs : il reste sur son premier compte (${JSON.stringify(r2)})`);
  t(errs.length === 0, 'aucune erreur JS (connexion)' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

await b.close(); s.close();
fin();
