// t386 — UNE BOUTIQUE NEUVE N'EST CRÉÉE QU'UNE FOIS AU SERVEUR (24.82).
// Mesuré en base le 02/12 : 89 boutiques pour 49 numéros. « Teko » : DIX
// boutiques vides créées en douze secondes le 05/11 (15:04:45 → 15:04:57),
// par le même compte ; « Reines shop » trois en une seconde, « Sinicelestin »,
// « tati », « Ets vag », « RPG BOUBA »… deux à chaque fois, dans la seconde.
// La cause : rien n'empêchait deux envois de partir ENSEMBLE, et la fin de
// la création en déclenche plusieurs. Pour une boutique neuve, chacun voyait
// « pas encore au serveur » et l'insérait ; le premier passait, les autres
// tombaient sur « code déjà pris »… et l'app TIRAIT UN CODE NEUF et recréait
// la boutique — en changeant au passage le code du téléphone.
// Rejoué ici contre le faux serveur, qui refuse maintenant un code en double
// comme le vrai (boutiques_code_key), avec un réseau lent.
import { chromium, serveur, compteur, couperInternet } from './lib.mjs';
import { nouvelleBoutique } from './caisse.mjs';
import { fauxSupaScript } from './faux-supa.mjs';
const { t, fin } = compteur('t386');
const { s, port } = await serveur();
const b = await chromium.launch();

const OWNER = 'own-386', CODE = '38600 00001';
async function telephone(db) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fr-FR', timezoneId: 'Africa/Douala' });
  await ctx.addInitScript(fauxSupaScript());
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
  await couperInternet(p, port);
  await p.goto(`http://127.0.0.1:${port}/politique-confidentialite.html`);
  await p.evaluate(db => { localStorage.clear(); localStorage.setItem('myboutiq_v6', JSON.stringify(db)); }, db);
  await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForTimeout(1200);
  await p.evaluate(([OWNER]) => {
    __fs.comptes['owner@myboutiq.app'] = { id: OWNER, pin: '123456' };
    __fs.session = { user: { id: OWNER, email: 'owner@myboutiq.app' } };
    __fs.latence = 150;                                   // un réseau lent : les envois se croisent
    window.__toasts = []; const st = window.showToast; window.showToast = function (m) { window.__toasts.push(String(m)); try { return st.apply(this, arguments); } catch (e) {} };
    window.parler = () => {}; window.confirm = () => true; _demarre = true;
    try { assurerConnexionSupa(); } catch (e) {}
    role = 'patron'; _shopPin = '123456'; _suppressSync = true; lancerApp();
  }, [OWNER]);
  await p.waitForTimeout(800);
  return { ctx, p, errs };
}
const neuve = () => { const d = nouvelleBoutique(); d.cfg.code = CODE; d.cfg.nom = 'Teko'; d.cfg.ownerId = OWNER; d.articles = []; d.boutiques[0].code = CODE; d.boutiques[0].nm = 'Teko'; return d; };

// ── 1) CINQ ENVOIS EN MÊME TEMPS : UNE SEULE BOUTIQUE AU SERVEUR ─────────
{
  const { ctx, p, errs } = await telephone(neuve());
  const r = await p.evaluate(async () => {
    __fs.boutiques = []; __fs.appels = [];
    _suppressSync = false;
    const res = await Promise.all([syncToSupa(), syncToSupa(), syncToSupa(), syncToSupa(), syncToSupa()]);
    await new Promise(ok => setTimeout(ok, 1500));       // ce que les envois en retard auraient fait
    return { n: __fs.boutiques.length, codes: __fs.boutiques.map(x => x.code), code: DB.cfg.code,
      inserts: __fs.appels.filter(a => a.quoi === 'insert').length, res };
  });
  t(r.n === 1, `cinq envois croisés : ${r.n} boutique(s) au serveur (codes ${r.codes.join(', ')}) — il en faut UNE`);
  t(r.code === r.codes[0] && r.code.replace(/\s/g, '') === CODE.replace(/\s/g, ''), `le téléphone garde son code (${r.code}), le même qu'au serveur`);
  t(r.inserts === 1, `une seule création envoyée (${r.inserts})`);
  t(r.res.some(x => x === true), `l'envoi aboutit (${JSON.stringify(r.res)})`);
  t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

// ── 2) UN ENVOI DEMANDÉ PENDANT UN AUTRE PART JUSTE APRÈS, AVEC LA DERNIÈRE VENTE ─
{
  const { ctx, p, errs } = await telephone(neuve());
  const r = await p.evaluate(async () => {
    __fs.boutiques = [];
    _suppressSync = false;
    const a = syncToSupa();                               // la création part…
    await new Promise(ok => setTimeout(ok, 60));
    DB.articles.push({ id: 99, nm: 'Ajouté pendant l’envoi', e: '📦', cat: 'Divers', px: 500, pa: 400, stk0: 3, al: 0, vd: 0, vr: [] });
    const b2 = syncToSupa();                              // …et on en redemande un pendant le trajet
    await Promise.all([a, b2]);
    await new Promise(ok => setTimeout(ok, 1200));
    const row = __fs.boutiques[0];
    return { n: __fs.boutiques.length, porte: !!(row && row.data.articles.some(x => x.id === 99)) };
  });
  t(r.n === 1, `toujours une seule boutique (${r.n})`);
  t(r.porte, 'l’article ajouté pendant l’envoi est bien arrivé au serveur : la demande en route n’est pas perdue');
  t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

// ── 3) UN CODE TIRÉ AU SORT QUI APPARTIENT VRAIMENT À UN AUTRE : CODE NEUF, UNE BOUTIQUE ─
{
  const { ctx, p, errs } = await telephone(neuve());
  const r = await p.evaluate(async ([CODE]) => {
    __fs.boutiques = [{ id: 'autre', code: CODE, nom: 'Chez un autre', owner_id: 'quelqu-un-d-autre', actif: true, data: { cfg: { code: CODE } } }];
    _suppressSync = false;
    await syncToSupa();
    await new Promise(ok => setTimeout(ok, 800));
    const miens = __fs.boutiques.filter(x => x.owner_id === 'own-386');
    return { miens: miens.length, code: DB.cfg.code, sonCode: miens[0] && miens[0].code, autre: __fs.boutiques.find(x => x.id === 'autre').nom };
  }, [CODE]);
  t(r.miens === 1 && r.sonCode === r.code && r.code !== CODE, `le code pris par un autre est remplacé, une seule boutique créée (${r.code})`);
  t(r.autre === 'Chez un autre', 'la boutique de l’autre n’est pas touchée');
  t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

await b.close(); s.close();
fin();
