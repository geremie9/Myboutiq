// t420 — LA RAPIDITÉ (24.95). Le patron, le 05/12 : « la rapidité en évitant
// la friction est notre priorité ». Mesuré au banc sur un téléphone lent
// (processeur ÷6, 157 articles, 1 500 ventes), ressenti doigt → écran :
//   · le billet qui ferme la vente : 330–390 ms (pire 650) → 225–265 (pire 310) ;
//   · une tuile : 130–145 ms → 70–80 ;
//   · la 1re tuile juste après l'ouverture : 170–340 ms → 135–160.
// Les causes, chacune gardée ici :
//   1. six règles `body:has(…)` : chaque tuile basculait la classe « show » de
//      son badge et le navigateur recalculait le style des 8 000 éléments ;
//   2. après chaque vente, l'écran Stock et la liste des dettes se
//      redessinaient sans être regardés ;
//   3. la grille se redessinait AVANT de montrer le « ✓ » qui la couvre ;
//   4. la deuxième vague du démarrage se peignait d'un bloc.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre, stock } from './caisse.mjs';
const { t, fin } = compteur('t420');
const { s, port } = await serveur();
const b = await chromium.launch();
const boutique = () => { const d = nouvelleBoutique(); for (let i = 0; i < 60; i++) d.articles.push({ id: 100 + i, nm: 'Article ' + i, e: '', cat: 'Divers', px: 100 + i * 50, pa: 80, stk0: 50, al: 5, vd: 0, vr: [] }); return d; };

// ── 1) PLUS AUCUN `:has()` SUR body OU html, ET LES MÊMES RÈGLES MARCHENT ──
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, boutique(), { tactile: true });
  const has = await p.evaluate(() => { const l = []; for (const sh of document.styleSheets) { try { for (const r of sh.cssRules) if (/(^|[\s,])(body|html):has\(/.test(r.selectorText || '')) l.push(r.selectorText); } catch (e) {} } return l; });
  t(has.length === 0, `aucune règle « body:has / html:has » (elles recalculaient toute la page à chaque tuile)${has.length ? ' : ' + has.join(' | ') : ''}`);
  // (Le coût des `:has` est dans le travail de correspondance du navigateur,
  // pas dans le nombre d'éléments recalculés : la trace ne le montre pas de
  // façon stable. Le garde-fou est la règle ci-dessus.)
  // Les classes posées sur <body> tiennent la place des `:has` : une feuille ouverte cache « Annuler » et le retour.
  // La barre du panier ouverte SANS billets (une bière consignée) : là où la règle `:has` gagnait.
  await p.evaluate(() => { viderPanier(); addPanier(DB.articles.find(a => a.id === 1), 0); document.getElementById('annul-chip').classList.add('show'); });
  await p.waitForTimeout(900);   // le micro glisse (transition)
  // 25.13 — panier ouvert, le micro se range DANS la barre du panier (t443) :
  // ce qui compte reste qu'il ne couvre pas « Annuler la vente ».
  const a = await p.evaluate(() => { const m = document.getElementById('mic-pouce').getBoundingClientRect(), c = document.getElementById('annul-chip').getBoundingClientRect();
    // Le bouton « Annuler » reste lisible et touchable sur toute sa largeur :
    // s'ils se croisent, c'est lui qui est au-dessus (couche 190 contre 61).
    let sur = false;
    for (let x = c.left + 4; x < c.right - 4; x += 6) { const e = document.elementFromPoint(x, (c.top + c.bottom) / 2); if (!e || !e.closest('#annul-chip')) { sur = true; break; } }
    return { vu: document.body.classList.contains('annul-vu'), bil: document.getElementById('fcart').classList.contains('avec-bil'), sur, dans: document.getElementById('mic-pouce').classList.contains('dans-panier') }; });
  t(a.vu && !a.bil && a.dans && !a.sur, `« Annuler la vente » visible, barre ouverte : le micro rangé dans la barre ne la couvre pas, elle reste touchable partout (${JSON.stringify(a)})`);
  await p.evaluate(() => { document.getElementById('ov-libre').classList.add('show'); });
  await p.waitForTimeout(50);
  const o = await p.evaluate(() => ({ ov: document.body.classList.contains('ov-ouverte'), chip: getComputedStyle(document.getElementById('annul-chip')).display }));
  t(o.ov && o.chip === 'none', `une feuille ouverte cache « Annuler la vente » (${o.chip})`);
  await p.evaluate(() => { document.getElementById('ov-libre').classList.remove('show'); document.getElementById('annul-chip').classList.remove('show'); });
  await p.waitForTimeout(50);
  t(await p.evaluate(() => !document.body.classList.contains('ov-ouverte') && !document.body.classList.contains('annul-vu')), 'feuille fermée, « Annuler » parti : les classes s\'en vont');
  t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

// ── 2) ET 3) APRÈS UNE VENTE : LE « ✓ » D'ABORD, LES ÉCRANS CACHÉS QUAND ON LES OUVRE ──
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, boutique());
  await p.waitForTimeout(1500);   // la deuxième vague du démarrage est passée
  await p.evaluate(() => { window.__rs = 0; window.__rc = 0; const s0 = renderStock, c0 = renderClients;
    renderStock = function () { window.__rs++; return s0.apply(this, arguments); }; renderClients = function () { window.__rc++; return c0.apply(this, arguments); }; });
  // La vente, et ce que montre la tuile AU MOMENT où le « ✓ » paraît.
  const r = await p.evaluate(async () => {
    viderPanier(); addPanier(DB.articles.find(a => a.id === 3), 0); procederPmt(); selPmntVente('especes');
    document.getElementById('calc-recu').value = 1000; calcMonnaie(true);
    document.querySelector('#pc-3').__marque = 1;
    await encaisser();
    const succ = document.getElementById('succ').classList.contains('show');
    const juste = document.querySelector('#pc-3').__marque === 1;   // la même tuile : pas encore redessinée
    await new Promise(res => requestAnimationFrame(() => setTimeout(res, 30)));
    return { succ, juste, apres: document.querySelector('#pc-3').__marque !== 1, stk: getStk(DB.articles.find(a => a.id === 3)) };
  });
    t(r.succ && r.juste, 'le « ✓ » paraît avant que la grille (qu\'il couvre) soit redessinée');
  t(r.apres, 'la grille est redessinée juste après l\'image');
  t(r.stk === 29, `le stock, lui, est juste tout de suite (${r.stk})`);
  await p.waitForTimeout(400);
  const n = await p.evaluate(() => ({ rs: window.__rs, rc: window.__rc }));
  t(n.rs === 0 && n.rc === 0, `pendant qu'il vend, ni l'écran Stock ni les dettes ne se redessinent (Stock ${n.rs}, dettes ${n.rc})`);
  await p.evaluate(() => fermerSucces());
  await p.evaluate(() => navTo('stock', document.querySelectorAll('.ni')[1]));
  await p.waitForTimeout(200);
  const st = await p.evaluate(() => ({ rs: window.__rs, txt: document.getElementById('stk-lst').innerText }));
  t(st.rs >= 1 && /Savon Azur/.test(st.txt) && /\b29\b/.test(st.txt), `l'onglet Stock ouvert se dessine, avec le stock d'après la vente (29)`);
  // Le retour arrière vers Stock (sans navTo) : rattrapé aussi.
  await p.evaluate(() => navTo('caisse', document.querySelectorAll('.ni')[0]));
  await vendre(p, { lignes: [[3, 1]] });
  await p.evaluate(() => { window.__rs = 0; goScreen('s-stock'); });
  await p.waitForTimeout(150);
  const rb = await p.evaluate(() => ({ rs: window.__rs, txt: document.getElementById('stk-lst').innerText }));
  t(rb.rs === 1 && /\b28\b/.test(rb.txt), `un retour arrière sur Stock le redessine une fois, à jour (28 ; ${rb.rs} dessin)`);
  t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

// ── 4) LA DEUXIÈME VAGUE PAR PETITS PAS, ET FORCÉE QUAND UN AUTRE ÉCRAN S'OUVRE ──
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fr-FR', timezoneId: 'Africa/Douala' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
  const { couperInternet } = await import('./lib.mjs'); await couperInternet(p, port);
  await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForTimeout(1500);
  const r = await p.evaluate(db => {
    window.parler = () => {}; window.confirm = () => true; supa = null; _suppressSync = true; _demarre = true;
    DB = migrateDBData(db); role = 'patron';
    const vu = []; const r0 = renderRpt; renderRpt = function () { vu.push('rpt'); return r0.apply(this, arguments); };
    lancerApp();
    const pas = _vaguePas.length, reste = !!_resteAPeindre;
    goScreen('s-rapports');   // il demande un autre écran avant la fin : tout se termine d'abord
    return { pas, reste, apres: _vaguePas.length, fini: !_resteAPeindre, rpt: vu.length };
  }, boutique());
  t(r.reste && r.pas >= 10, `après l'ouverture, la deuxième vague attend en ${r.pas} petits pas`);
  t(r.fini && r.apres === 0 && r.rpt === 1, `un autre écran demandé : tout ce qui restait se termine d'abord (rapports dessinés ${r.rpt} fois)`);
  // Sans écran demandé, les pas passent seuls.
  await p.evaluate(db => { DB = migrateDBData(db); lancerApp(); }, boutique());
  await p.waitForTimeout(2500);
  t(await p.evaluate(() => !_resteAPeindre && _vaguePas.length === 0), 'sans rien demander, la vague se finit seule, pas à pas');
  t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

await b.close(); s.close();
fin();
