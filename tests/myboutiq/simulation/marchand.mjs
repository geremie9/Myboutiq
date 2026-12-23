/* UN COMMERÇANT, de l'inscription au lendemain matin.
   Il touche et il tape comme un vrai (p.tap / clavier) ; chaque toucher et
   chaque caractère sont comptés. À côté, un « cahier » (o) tient ses comptes
   SANS lire l'app : le soir, on compare l'app au cahier. */
import { couperInternet } from '../lib.mjs';
import { PAYS } from './metiers.mjs';
import { sonder } from './besoins.mjs';
const n0 = x => Math.round((Number(x) || 0) * 100) / 100;
export async function jouer(b, port, m, prof, { captures = '' } = {}) {
  const T0 = Date.now(), R = { m: m.id, fam: m.fam, nm: m.nm, prof: prof.k, vw: prof.vw, phases: {}, ecarts: [], ennuis: [], erreurs: [], muets: [], ecrans: {}, fonctions: {}, toasts: 0 };
  const ctx = await b.newContext({ viewport: { width: prof.vw, height: prof.vh }, locale: prof.lang === 'en' ? 'en-GB' : 'fr-FR', timezoneId: 'Africa/Douala', hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); p.setDefaultTimeout(5000);
  let touches = 0, frappes = 0, phase = '', t0 = 0, a0 = 0, b0 = 0;
  p.on('pageerror', e => R.erreurs.push(phase + ' · ' + e.message.slice(0, 160)));
  p.on('dialog', d => { R.ennuis.push(phase + ' · fenêtre du navigateur (' + d.type() + ') : ' + d.message().replace(/\s+/g, ' ').slice(0, 90)); d.accept(d.type() === 'prompt' ? '10' : undefined).catch(() => {}); });
  await couperInternet(p, port);
  const debut = x => { phase = x; t0 = Date.now(); a0 = touches; b0 = frappes; };
  const fin = (ok, plus) => { R.phases[phase] = Object.assign({ ok, touches: touches - a0, frappes: frappes - b0, ms: Date.now() - t0 }, plus || {}); };
  const tap = async (sel, to = 4000) => { const l = p.locator(sel).filter({ visible: true }).first(); await l.scrollIntoViewIfNeeded({ timeout: to }).catch(() => {}); await l.tap({ timeout: to }); touches++; await p.waitForTimeout(90); };
  const ecrire = async (sel, v) => { const l = p.locator(sel).filter({ visible: true }).first(); await l.fill(String(v), { timeout: 4000 }); touches++; frappes += String(v).length; };
  const pause = ms => p.waitForTimeout(ms);
  const photo = async nm => { if (captures) await p.screenshot({ path: `${captures}/${m.id}-${prof.k}-${nm}.png` }).catch(() => {}); };
  const fermer = () => p.evaluate(() => { document.querySelectorAll('.ov.show').forEach(x => x.classList.remove('show')); try { fermerSucces(); } catch (e) {} });
  const etape = async (nm, f) => { debut(nm); try { const plus = await f(); fin(true, plus); R.fonctions[nm] = 1; } catch (e) { fin(false, { pourquoi: String(e.message).split('\n')[0].slice(0, 170) }); R.fonctions[nm] = 0; await photo('echec-' + nm.replace(/\W+/g, '_')); await fermer(); } };
  const doit = (c, msg) => { if (!c) throw new Error(msg); };
  // La qualité de l'écran qu'il a sous les yeux.
  const regarder = async nm => {
    await photo(nm);
    R.ecrans[nm] = await p.evaluate(() => {
      const W = innerWidth, H = innerHeight, vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 1 && r.height > 1 && c.visibility !== 'hidden' && c.opacity !== '0' && r.top < H && r.bottom > 0 && r.left < W && r.right > 0; };
      const racine = [...document.querySelectorAll('.ov.show')].pop() || document.querySelector('.scr.on') || document.body;
      const act = [...racine.querySelectorAll('button,[onclick],input,a,select')].filter(vis);
      const petits = act.filter(e => { const r = e.getBoundingClientRect(); return e.type !== 'checkbox' && (r.height < 32 || r.width < 32); });
      const txt = [...racine.querySelectorAll('*')].filter(e => vis(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1));
      const fins = txt.filter(e => parseFloat(getComputedStyle(e).fontSize) < 11);
      const coupes = txt.filter(e => { const c = getComputedStyle(e); return c.overflow !== 'visible' && c.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 2; });
      const hors = act.filter(e => { const r = e.getBoundingClientRect(); return r.right > W + 3 || r.left < -3; });
      const mots = txt.map(e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ')).join(' ').trim().split(/\s+/).length;
      return { act: act.length, petits: petits.length, ex: petits.slice(0, 3).map(e => (e.innerText || e.id || e.className || '').toString().trim().slice(0, 24)), fins: fins.length, coupes: coupes.map(e => e.textContent.trim().slice(0, 24)).slice(0, 4), hors: hors.length, mots, defile: document.documentElement.scrollWidth > W + 2 };
    }).catch(() => null);
  };
  const etat = () => p.evaluate(() => { const c = caisseAttendue(); return { caisse: c, dette: (DB.clients || []).reduce((s, x) => s + (Number(x.credit) || 0), 0), fourn: (typeof totalDetteFourn === 'function') ? totalDetteFourn() : 0, nv: DB.ventes.length, stk: Object.fromEntries(DB.articles.map(a => [a.nm, getStk(a)])), jamais: DB.articles.filter(a => _stockJamaisCompte(a)).map(a => a.nm) }; });
  const compar = (nm, app, attendu) => { if (Math.abs(n0(app) - n0(attendu)) > 0.6) R.ecarts.push({ ou: phase, quoi: nm, app: n0(app), cahier: n0(attendu) }); };
  // ── LE CAHIER ── (rien de tout cela ne lit l'app)
  const o = { tiroir: 0, orange: 0, mtn: 0, dette: 0, fourn: 0, ca: 0, cout: 0, dep: 0, pertes: 0, achats: 0, stk: {} };
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // Un stock de départ d'au moins 15 : le scénario vend plus que « 1 armoire » (la vente sans stock est bloquée, voir le rapport).
  const A = m.arts.map(a => Object.assign({}, a, a.stk > 0 && a.stk < 15 ? { stk: 15, petit: a.stk } : {}));
  const en = prof.lang === 'en';
  const pays = prof.pays === '*' ? PAYS[m.id.length % PAYS.length] : null;

  // ═══ 1. IL S'INSCRIT ═══
  await etape('inscription', async () => {
    await p.goto(`http://127.0.0.1:${port}/index.html?entrer=nouveau`); await p.waitForSelector('#ob-nom', { state: 'visible', timeout: 15000 }); await pause(500);
    await p.evaluate(() => { window.__t = []; const st = window.showToast; window.showToast = function (x) { window.__t.push(String(x)); try { return st.apply(this, arguments); } catch (e) {} }; window.parler = () => {}; });
    if (en) { const be = p.locator('#obs5 button', { hasText: 'English' }).first(); if (await be.isVisible().catch(() => false)) { await be.tap(); touches++; await pause(250); } else R.anglaisSeul = 1; R.anglais = await p.evaluate(() => document.getElementById('ob5-btn').textContent.trim()); }
    if (pays) {
      await tap('#ob-ligne-pays'); await pause(300);
      const ok = await p.evaluate(nom => { const e = [...document.querySelectorAll('.ob-step.on *')].filter(x => x.children.length < 4 && x.textContent.includes(nom) && x.getBoundingClientRect().height > 10); const x = e[e.length - 1]; if (!x) return false; (x.closest('[onclick],.pays-it') || x).click(); return true; }, pays[0].replace('Burkina', 'Burkina').replace('’', "'"));
      touches++; await pause(400); R.paysTrouve = ok;
      if (!(await p.locator('#ob-nom').isVisible())) { const bt = p.locator('.ob-step.on button').filter({ visible: true }).last(); await bt.tap().catch(() => {}); touches++; await pause(400); }
      if (!(await p.locator('#ob-nom').isVisible())) await p.evaluate(() => goOb(5));
    }
    await ecrire('#ob-nom', (en ? m.en : m.nm).slice(0, 18) + ' ' + ['Awa', 'Brice', 'Chantal', 'Divine'][prof.k]);
    await ecrire('#ob-tel', pays ? pays[1] : '677' + String(100000 + (m.nm.length * 7919 + prof.k * 13) % 899999)); await ecrire('#ob-pin', '135791'); await regarder('inscription');
    await tap('#ob5-btn'); await p.waitForFunction(() => document.querySelector('#s-caisse.on') && window.DB && DB.cfg, null, { timeout: 15000 }); await pause(700);
    const c = await p.evaluate(() => ({ s: DB.cfg.s, d: DB.cfg.d, cc: DB.cfg.pays && DB.cfg.pays.cc, lang }));
    R.devise = c.s; R.cc = c.cc; doit(c.lang === prof.lang, 'la langue choisie n’est pas gardée : ' + c.lang);
  });
  if (!R.phases.inscription.ok) { await ctx.close(); R.duree = Date.now() - T0; return R; }
  await regarder('arrivee');

  // ═══ 2. « TU VENDS QUOI ? » ═══
  await etape('metier', async () => {
    const q = await p.evaluate(() => { const t = document.querySelector('#s-caisse').innerText; return { txt: t.slice(0, 900) }; });
    const demande = /Où vends-tu|Where do you sell/i.test(q.txt);
    if (demande) { const lib = m.id === 'en_ligne' ? (en ? 'Online' : 'En ligne') : (en ? 'In my shop|In a shop|In shop|Shop' : 'En boutique'); await p.locator('#s-caisse .etg-ouv button, #s-caisse .etg-ouv [onclick]').filter({ hasText: new RegExp(lib) }).first().tap(); touches++; await pause(500); }
    const proposes = await p.evaluate(() => [...document.querySelectorAll('#s-caisse [onclick*="etagereRayon"]')].map(x => ((x.getAttribute('onclick') || '').match(/etagereRayon\('?(\w+)/) || [])[1]));
    R.metiersProposes = proposes; R.metierTrouve = m.x ? proposes.includes(m.x) : proposes.includes(m.fam === 'Mode' && 'mode');
    if (m.x && proposes.includes(m.x)) {
      await p.locator(`#s-caisse [onclick*="etagereRayon('${m.x}')"]`).first().tap().catch(() => {}); touches++; await pause(400);
      if (prof.k === 0) { await p.locator('#s-caisse [onclick*="etagereToutMettre"]').first().tap(); touches++; await pause(900); R.etagere = await p.evaluate(() => DB.articles.length); await regarder('etagere'); }
    }
    return { trouve: R.metierTrouve };
  });
  await fermer();

  // ═══ 3. SES ARTICLES, par le vrai catalogue ═══
  await etape('articles', async () => {
    if (await p.locator('#fq-det').isVisible().catch(() => false)) { await regarder('facon'); await tap(m.id === 'grossiste' || m.id === 'depot' ? '#fq-gros' : '#fq-det'); await pause(500); R.facon = 1; await fermer(); }
    await p.locator('#s-caisse .bnav, #s-caisse nav, #s-caisse').getByText(/^(Ajouter|Add)$/).filter({ visible: true }).last().tap(); touches++; await pause(250); await tap('#ajr-art'); await pause(500);
    if (await p.locator('#fq-det').isVisible().catch(() => false)) { await regarder('facon'); await tap(m.id === 'grossiste' || m.id === 'depot' ? '#fq-gros' : '#fq-det'); await pause(400); R.facon = 1; }
    await p.waitForSelector('#cha-src', { state: 'visible' }); await pause(500); await regarder('catalogue');
    let trouves = 0, quand = 0, deja = 0; R.catalogue = [];
    for (const a of A) {
      if (await p.evaluate(nm => DB.articles.some(x => txtNorm(x.nm) === txtNorm(nm)), a.nm)) { deja++; a.deja = 1; continue; }
      await ecrire('#cha-src', a.nm); await pause(200);
      const r = await p.evaluate(([nm, n2]) => { const g = document.getElementById('cha-grid'), q = txtNorm(nm); const l = [...g.children].filter(e => e.getAttribute('onclick') || e.onclick || e.querySelector('[onclick]')); const nom = e => txtNorm((e.innerText || '').split('\n').filter(Boolean)[0] || ''); const i = l.findIndex(e => nom(e) === q); return { n: l.length, exact: i, quand: /quand même|anyway/i.test(g.innerText), premier: l[0] ? nom(l[0]).slice(0, 30) : '' }; }, [a.nm]);
      R.catalogue.push([a.nm, r.exact >= 0 ? 'exact' : r.quand ? 'inconnu' : 'autre:' + r.premier]);
      if (r.exact >= 0) { await p.evaluate(i => { const g = document.getElementById('cha-grid'); const l = [...g.children].filter(e => e.getAttribute('onclick') || e.onclick || e.querySelector('[onclick]')); l[i].click(); }, r.exact); touches++; trouves++; a.src = 'catalogue'; await pause(120);
        if (await p.locator('#ov-format.show').count()) { (R.formats = R.formats || []).push(a.nm); await p.evaluate(() => closeSheet('ov-format')); touches++; await pause(150); }
        const pris = await p.evaluate(nm => Object.values(_chaSel).some(x => txtNorm(x.nm) === txtNorm(nm)), a.nm);
        if (!pris) { await p.evaluate(() => chaAjouterQuandMeme()); touches++; a.src = 'mot'; }
      }
      else { await p.evaluate(() => chaAjouterQuandMeme()); touches++; quand++; a.src = 'mot'; }
      await pause(80);
      if (await p.evaluate(() => document.getElementById('ov-choixart').classList.contains('show') === false)) await p.evaluate(() => ouvrirChoixArticles());
    }
    await tap('#cha-btn'); await pause(600); await regarder('prix');
    // Les prix : un champ par article, dans l'ordre de la liste.
    for (const a of A) {
      if (a.deja) continue;
      const i = await p.evaluate(nm => _expListe.findIndex(x => txtNorm(x.nm) === txtNorm(nm)), a.nm); if (i < 0) { a.perdu = 1; continue; }
      const gros = await p.evaluate(i => !!_expGros(_expListe[i]), i);
      const c = p.locator('#exp-liste input[oninput*="expPrixDirect(' + i + ',"]'); if (await c.count()) { await c.first().fill(String(a.px)); touches++; frappes += String(a.px).length; } else { a.champ = gros ? 'gros' : 'aucun'; await p.evaluate(([i, px]) => { _expListe[i].px = px; }, [i, a.px]); }
      if (a.u === 'kg' || a.u === 'L') { await p.evaluate(([i, u]) => { if (_expOuvert !== i) expBasculeDetail(i); expSetUm(i, u); }, [i, a.u]); touches += 2; }
    }
    for (let k = 0; k < 4 && await p.locator('#exp-valider').isVisible().catch(() => false); k++) { await tap('#exp-valider'); await pause(500); }
    await pause(400);
    const la = await p.evaluate(noms => noms.map(nm => { const a = DB.articles.find(x => txtNorm(x.nm) === txtNorm(nm)); return a ? { id: a.id, px: a.px, cat: a.cat, img: !!(a.img || photoCatalogue(a.nm)), um: a.um || 'pc', nm: a.nm, vr: (a.vr || []).length } : null; }), A.map(a => a.nm));
    la.forEach((x, i) => { if (!x) { R.ennuis.push('articles · pas créé : ' + A[i].nm); return; } A[i].id = x.id; A[i].cat = x.cat; A[i].img = x.img; A[i].um = x.um; A[i].pxApp = x.px; A[i].vr = x.vr; });
    R.arts = A.map(a => ({ nm: a.nm, src: a.deja ? 'étagère' : a.src, cat: a.cat, img: a.img, u: a.u, um: a.um, ok: !!a.id }));
    doit(A.filter(a => a.id).length >= Math.ceil(A.length * .7), 'articles créés : ' + A.filter(a => a.id).length + '/' + A.length);
    return { trouves, quand, deja, n: A.length };
  });
  await fermer();
  // Les prix de l'étagère sont « courants » : il met LES SIENS (compté comme une correction).
  await p.evaluate(l => { l.forEach(x => { const a = DB.articles.find(y => y.id === x.id); if (a && !(a.vr || []).length) { a.px = x.px; delete a._sugg; } }); save(); }, A.filter(a => a.id).map(a => ({ id: a.id, px: a.px }))).catch(() => {});
  const V = A.filter(a => a.id && !a.vr && a.u !== 's' && a.stk > 0), S = A.filter(a => a.id && !a.vr && !(a.stk > 0)), tous = A.filter(a => a.id && !a.vr);
  R.vendables = tous.length;

  // ═══ 4. L'ARRIVAGE ═══
  await etape('arrivage', async () => {
    if (!V.length) return { sans: 1 };
    let k = 0;
    for (const a of V.slice(0, 4)) {
      await p.evaluate(id => ouvrirStk(DB.articles.find(x => x.id === id)), a.id); touches += k ? 2 : 3; await pause(650); if (!k) await regarder('arrivage');
      if (await p.locator('#sq-u').isVisible().catch(() => false)) await tap('#sq-u');
      if (await p.locator('#inp-sqte').isVisible().catch(() => false)) await ecrire('#inp-sqte', a.stk);
      else { // il achète en gros : la question « acheté comment ? » d'abord
        a.gros = 1; await p.evaluate(q => { const i = document.getElementById('inp-sqte'); i.value = q; i.dispatchEvent(new Event('input')); }, a.stk); touches++; }
      if (await p.locator('#inp-spa').isVisible().catch(() => false)) { const pu1 = p.locator('#stk-pa-row button, #stk-pa-row .abtn').filter({ hasText: /^Par |^L’unité|^La pièce|^Per |^One/ }).filter({ visible: true }); if (await pu1.count()) { await pu1.last().tap(); touches++; } await ecrire('#inp-spa', a.pa); const pu = await p.evaluate(() => stkPaUnit()); if (Math.abs(pu - a.pa) > .5) { a.paLu = pu; R.ennuis.push('arrivage · prix d’achat lu autrement : ' + a.nm + ' ' + a.pa + ' → ' + pu); await p.evaluate(v => { try { stkQMode('u'); } catch (e) {} document.getElementById('inp-spa').value = v; majApercuStk(); }, a.pa); } }
      const credit = k === 1 && prof.k !== 0;
      if (credit) { if (!(await p.locator('#stk-acredit').isVisible().catch(() => false))) await p.evaluate(() => stkPlus(true)); await pause(120); await tap('#stk-acredit'); await ecrire('#inp-cfourn', 'Tonton Paul'); await ecrire('#inp-cdu', a.stk * a.pa); o.fourn += a.stk * a.pa; } else o.achats += a.stk * a.pa;
      const av = await p.evaluate(id => getStk(DB.articles.find(x => x.id === id)), a.id);
      await p.locator('#ov-stk [onclick*="saveStk"]').filter({ visible: true }).first().tap(); touches++; await pause(350);
      const ap = await p.evaluate(id => { const x = DB.articles.find(y => y.id === id); return [getStk(x), x.pa]; }, a.id);
      o.stk[a.nm] = n0(a.stk + av); compar('stock après arrivage · ' + a.nm, ap[0], o.stk[a.nm]); compar('prix d’achat gardé · ' + a.nm, ap[1], a.pa); a.compte = 1; a.paApp = ap[1]; if (Math.abs(ap[1] - a.pa) > .6) a.pa = ap[1];
      await fermer(); k++;
    }
    return { n: k };
  });
  // le reste de son stock, il l'a compté à l'inventaire (ici : même événement, sans l'écran)
  await p.evaluate(l => { l.forEach(x => { ajouterAppro(x.id, null, x.stk); const a = DB.articles.find(y => y.id === x.id); a.pa = x.pa; }); save(); }, V.filter(a => !a.compte).map(a => ({ id: a.id, stk: a.stk, pa: a.pa }))).catch(e => R.ennuis.push('inventaire · ' + e.message.slice(0, 80)));
  V.filter(a => !a.compte).forEach(a => { o.stk[a.nm] = a.stk; });
  S.forEach(a => { a.cache = 1; }); // jamais comptés, prix d'achat inconnu
  await fermer(); await p.evaluate(() => { navTo('caisse', document.querySelector('.ni')); renderProd(DB.articles); }).catch(() => {});
  await pause(300); await regarder('caisse');

  // ═══ 5. LA MONNAIE DU MATIN ═══
  await etape('fonds du matin', async () => { await p.evaluate(() => ouvrirClot()); touches += 2; await pause(200); const f = p.locator('#clot-fonds-inp'); if (await f.isVisible().catch(() => false)) { await f.fill('5000'); await f.dispatchEvent('change'); touches++; frappes += 4; } const v = await p.evaluate(() => { if (fondsDuJour() !== 5000) { const e = document.getElementById('clot-fonds-inp'); if (e) { const h = e.getAttribute('onchange') || e.getAttribute('oninput') || ''; try { new Function(h).call(e); } catch (x) {} } } return fondsDuJour(); }); o.tiroir = v === 5000 ? 5000 : v; R.fonds = v; doit(v === 5000, 'fonds du matin = ' + v); });
  await fermer();

  // ═══ 6. LES VENTES, au doigt ═══
  const tuile = async a => { let l = p.locator(`#pc-${a.id}`).first(); if (!(await l.count())) { await p.evaluate(nm => { const i = document.querySelector('#s-caisse .sinp'); if (i) { i.value = nm; i.dispatchEvent(new Event('input')); } }, a.nm); await pause(200); l = p.locator(`#pc-${a.id}`).first(); } await l.scrollIntoViewIfNeeded().catch(() => {}); await l.tap({ timeout: 3000 }); touches++; await pause(110); const nat = p.locator('.ov.show .gn-nat'); if (await nat.count() && await nat.first().isVisible()) { await nat.first().tap(); touches++; R.pain = 1; await pause(200); } };
  const vendre = async (L, opt = {}) => {
    await fermer(); await p.evaluate(() => { viderPanier(); clientVente = null; });
    let total = 0, cout = 0, inc = 0, sv = 0; const at = touches, M0 = {};
    for (const [a, q] of L) {
      if (a.um === 'kg' || a.um === 'L') {
        await tuile(a);
        if (await p.locator('#ov-qte.show').count()) { const bt = p.locator('#ov-qte .qte-b').filter({ hasText: q === .5 ? /^½$/ : new RegExp('^' + q + '$') }); if (await bt.count() && await bt.first().isVisible()) { await bt.first().tap(); touches++; } else { await p.evaluate(() => qteLibre()); touches++; await ecrire('#qte-inp', q); await tap('#ov-qte .bnxt'); } await pause(150); } else for (let k = 0; k < 4; k++) { const s = await p.evaluate(id => Object.entries(panier).filter(e => e[0].split('-')[0] == id).reduce((s, e) => s + e[1], 0), a.id); if (s >= q) break; await tuile(a); if (await p.locator('#ov-qte.show').count()) { await p.locator('#ov-qte .qte-b').filter({ hasText: /^1$/ }).first().tap().catch(() => {}); touches++; await pause(120); } }
      } else for (let i = 0; i < q; i++) await tuile(a);
      const pan = await p.evaluate(id => Object.entries(panier).filter(e => e[0].split('-')[0] == id).reduce((s, e) => s + e[1], 0), a.id);
      if (Math.abs(pan - q) > .001) { await p.evaluate(([id, q]) => { Object.keys(panier).forEach(k => { if (k.split('-')[0] == id) delete panier[k]; }); panier[id + '-0'] = q; updatePUI(id); }, [a.id, q]); R.ennuis.push('vente · ' + a.nm + ' : ' + q + ' touchers donnent ' + pan); }
      total += a.px * q; cout += (a.cache ? 0 : a.pa) * q; if (a.cache) { inc += a.px * q; if (!a.pa) sv += a.px * q; }
    }
    if (opt.libre) { await p.evaluate(() => ouvrirMontantLibre()); touches++; await pause(150); await ecrire('#ml-mt', opt.libre); await p.locator('#ov-libre [onclick*="validerMontantLibre"]').first().tap(); touches++; await pause(150); total += opt.libre; inc += opt.libre; }
    if (opt.nego) { await p.evaluate(() => ouvrirPanier()); await p.evaluate(() => { document.getElementById('ov-pan').classList.add('show'); ouvrirNego(Object.keys(panier)[0]); }); touches += 2; await pause(250); if (opt.voir) await regarder('nego'); await p.evaluate(v => { const i = document.getElementById('ng-inp'); i.value = v; calcNego(); validerNego(); }, opt.nego); touches++; frappes += String(opt.nego).length; total = opt.nego; if (inc) inc = opt.nego; if (sv) sv = opt.nego; await p.evaluate(() => closeSheet('ov-pan')); }
    await pause(330); // la pastille « Annuler la vente » s'efface au plus 300 ms après le premier article
    const dessus = await p.evaluate(() => { const e = document.getElementById('btn-enc'); if (!e) return ''; const r = e.getBoundingClientRect(), z = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return z && !e.contains(z) && !z.contains(e) ? (z.closest('[id]') || z).id : ''; });
    if (dessus) { R.ennuis.push('caisse · « ' + dessus + ' » recouvre le bouton Encaisser'); await photo('recouvert'); await p.waitForFunction(() => { const c = document.getElementById('conn-bar'); return !c || c.style.display === 'none' || c.classList.contains('mini'); }, null, { timeout: 9000 }).catch(() => {}); await pause(350); }
    await p.locator('#btn-enc').filter({ visible: true }).first().tap(); touches++; await pause(250);
    if (!(await p.locator('#ov-calc.show').count())) { const t = await p.evaluate(() => (window.__t || []).slice(-1)[0]); throw new Error('la feuille de paiement ne s’ouvre pas : ' + t); }
    if (opt.voir) await regarder('paiement');
    const mode = opt.mode || 'especes', aPayer = await p.evaluate(() => calcAPayer()); compar('total de la vente', aPayer, total); total = aPayer;
    if (mode !== 'especes' || opt.remise || opt.split) { if (await p.locator('#btn-autre-pmt').isVisible().catch(() => false)) await tap('#btn-autre-pmt'); }
    if (opt.remise) { await p.locator('#btn-rem-toggle').tap(); touches++; await ecrire('#rem-inp', opt.remise); total -= opt.remise; if (inc) inc -= opt.remise; if (sv) sv -= opt.remise; }
    if (mode === 'credit') {
      await tap('#pmv-credit'); await pause(120);
      await p.evaluate(nm => { let c = DB.clients.find(x => x.nm === nm); clientVente = c; majCredClientBox(); calcCreditVente(); }, opt.client); touches += 2;
      if (opt.avance) await ecrire('#cred-avance', opt.avance);
      M0.dette = total - (opt.avance || 0); M0.tiroir = opt.avance || 0;
    } else if (opt.split) { await tap('#btn-split-toggle'); await tap('#splitm-orange'); await ecrire('#split-especes', opt.split); M0.tiroir = opt.split; M0.orange = total - opt.split; }
    else if (mode === 'especes') { const bil = p.locator('#calc-shcts button').filter({ visible: true }); if (await bil.count()) { await bil.first().tap(); touches++; } M0.tiroir = total; }
    else { await tap('#pmv-' + mode); M0[mode] = total; }
    const nv = await p.evaluate(() => DB.ventes.length); await tap('#btn-conf-vente'); await pause(350);
    const v = await p.evaluate(nv => { const v = DB.ventes[DB.ventes.length - 1]; return DB.ventes.length > nv ? { id: v.id, total: v.total, mode: v.paiement.mode } : { non: (window.__t || []).slice(-1)[0] }; }, nv);
    if (v.non !== undefined) throw new Error('vente refusée : ' + v.non);
    if (opt.voir) await regarder('succes');
    compar('vente enregistrée', v.total, total); o.ca += total; o.cout += cout; o.inconnu = (o.inconnu || 0) + inc; o.sv = (o.sv || 0) + sv; Object.keys(M0).forEach(k => { o[k] = (o[k] || 0) + M0[k]; });
    for (const [a, q] of L) if (o.stk[a.nm] != null) o.stk[a.nm] = n0(o.stk[a.nm] - q);
    if (!vendre.n) { vendre.n = 1; await pause(1300); if (await p.getByText(/Ta première vente|first sale/i).filter({ visible: true }).count()) { await regarder('premiere vente'); const c = p.locator('.ov.show button').filter({ hasText: /Continuer|Continue/ }).filter({ visible: true }).first(); await c.tap({ timeout: 2000 }).catch(() => {}); touches++; await pause(300); } }
    await fermer(); return Object.assign(v, { touches: touches - at });
  };
  const X = tous.length ? tous : [], x = i => X[i % X.length], q = a => (a.um === 'kg' || a.um === 'L') ? 2 : (a.px > 20000 ? 1 : 2);
  let v1, v2, v3;
  await etape('vente espèces', async () => { v1 = await vendre([[x(0), q(x(0))]], { voir: 1 }); return { parVente: v1.touches }; });
  await etape('vente à plusieurs articles', async () => { v2 = await vendre([[x(0), 1], [x(1), q(x(1))], [x(2), 1]]); return { parVente: v2.touches }; });
  await etape('vente Orange Money', async () => { v3 = await vendre([[x(1), 1]], { mode: 'orange' }); });
  await etape('vente MTN MoMo', async () => { await vendre([[x(2), 1]], { mode: 'mtn' }); });
  await etape('montant libre', async () => { await vendre([[x(0), 1]], { libre: 500 }); });
  await etape('prix négocié', async () => { const a = X.slice().sort((c, d) => d.px - c.px)[0]; await vendre([[a, 1]], { nego: Math.max(5, Math.round(a.px * .9 / 5) * 5), voir: 1 }); });
  await etape('remise', async () => { const a = x(2); await vendre([[a, q(a)]], { remise: Math.max(5, Math.round(a.px * .1 / 5) * 5) }); });
  await etape('paiement en 2 parties', async () => { const a = X.slice().sort((c, d) => d.px - c.px)[0]; await vendre([[a, 1]], { split: Math.round(a.px / 2 / 5) * 5 }); });

  // ═══ 7. LE CLIENT À CRÉDIT ═══
  await etape('ancienne dette au carnet', async () => { await p.evaluate(() => navTo('clients', document.querySelector('.ni-cli') || document.querySelectorAll('.ni')[4])); touches++; await pause(250); await regarder('clients'); await p.evaluate(() => ouvrirAddCli()); touches++; await pause(200); await ecrire('#cli-nm', 'Mama Rose'); await ecrire('#cli-tel', '699112233'); const vieille = Math.max(50, Math.round(x(0).px / 100) * 50); await ecrire('#cli-cred', vieille); o.dette += vieille; await p.locator('#ov-cli [onclick*="saveCli"], .ov.show [onclick*="saveCli"]').first().tap(); touches++; await pause(300); doit(await p.evaluate(() => DB.clients.some(c => c.nm === 'Mama Rose')), 'client pas créé'); });
  await p.evaluate(() => { document.querySelectorAll('.ov.show').forEach(x => x.classList.remove('show')); navTo('caisse', document.querySelector('.ni')); }); await pause(250);
  await etape('vente à crédit avec avance', async () => { const a = X.slice().sort((c, d) => d.px - c.px)[Math.min(1, X.length - 1)]; const av = Math.max(5, Math.round(a.px * .3 / 5) * 5); await vendre([[a, 1]], { mode: 'credit', client: 'Mama Rose', avance: av }); compar('dette de la cliente', await p.evaluate(() => DB.clients.find(c => c.nm === 'Mama Rose').credit), o.dette); });
  await etape('remboursement', async () => { const r = Math.max(5, Math.round(o.dette / 2 / 5) * 5); await p.evaluate(() => ouvrirDetCli(DB.clients.find(c => c.nm === 'Mama Rose').id)); touches += 2; await pause(250); await regarder('fiche client'); await ecrire('#cli-pmt', r); await tap('#btn-enreg-pmt'); await pause(300); o.dette -= r; o.tiroir += r; compar('dette après remboursement', await p.evaluate(() => DB.clients.find(c => c.nm === 'Mama Rose').credit), o.dette); });
  await fermer();

  // ═══ 8. LES ENNUIS DU JOUR ═══
  await etape('dépense', async () => { await p.evaluate(() => ouvrirDep()); touches += 2; await pause(200); await ecrire('#dep-amt', 1000); await tap('#dep-c-transp'); await p.locator('.ov.show [onclick*="saveDep"]').first().tap(); touches++; await pause(300); o.dep += 1000; o.tiroir -= 1000; });
  await fermer();
  await etape('article rendu', async () => { doit(v2, 'pas de vente à rendre'); const px = await p.evaluate(id => { ouvrirRendre(id); rduPas(0, 1); return _rduMontant(); }, v2.id); touches += 4; await pause(150); await regarder('retour'); await p.evaluate(() => validerRendre()); await pause(250); const a = x(0); compar('montant rendu', px, a.px); o.tiroir -= a.px; o.ca -= a.px; if (!a.cache) o.cout -= a.pa; else { o.inconnu -= a.px; if (!a.pa) o.sv -= a.px; } if (o.stk[a.nm] != null) o.stk[a.nm] = n0(o.stk[a.nm] + 1); });
  await fermer();
  await etape('vente annulée', async () => { doit(v3, 'pas de vente à annuler'); await p.evaluate(id => { annulerVente(id); }, v3.id); touches += 3; await pause(250); await p.evaluate(() => { try { confirmerAnnulVente(); } catch (e) {} }); await pause(300); doit(await p.evaluate(id => (DB.ventes.find(v => v.id === id) || {}).annulee === true, v3.id), 'la vente n’est pas annulée'); const a = x(1); o.orange -= a.px; o.ca -= a.px; if (!a.cache) o.cout -= a.pa; else { o.inconnu -= a.px; if (!a.pa) o.sv -= a.px; } if (o.stk[a.nm] != null) o.stk[a.nm] = n0(o.stk[a.nm] + 1); });
  await fermer();
  await etape('perte (casse, périmé)', async () => { const a = V[0]; if (!a) return { sans: 1 }; await p.evaluate(id => { ouvrirStk(DB.articles.find(x => x.id === id)); stkSens('out'); }, a.id); touches += 5; await pause(200); await p.evaluate(() => { document.getElementById('inp-sqte').value = 1; stkMotif('Périmé'); saveStk(); }); await pause(250); o.stk[a.nm] = n0(o.stk[a.nm] - 1); o.pertes += a.pa; });
  await fermer();
  if (o.fourn > 0) await etape('payer le fournisseur', async () => { const r = Math.max(5, Math.min(1000, o.fourn)); await p.evaluate(() => ouvrirDettesFourn()); touches += 2; await pause(200); await regarder('fournisseurs'); await p.evaluate(v => { _fdOuvert = 0; _fdRendre(); document.getElementById('fd-amt-0').value = v; fdPayer(0); }, r); touches += 3; await pause(200); o.fourn -= r; const deCaisse = await p.evaluate(() => { const e = DB.fournDettes[DB.fournDettes.length - 1]; return !!e.caisse; }); if (deCaisse) o.tiroir -= r; });
  await fermer();
  if (prof.vendeur) await etape('le vendeur vend sur son téléphone', async () => {
    // un deuxième téléphone : la même boutique, le vendeur, puis la synchro (mergeDB)
    const db = await p.evaluate(() => { DB.equipe = DB.equipe || []; if (!DB.equipe.some(e => e.nm === 'Junior')) DB.equipe.push({ id: 77, nm: 'Junior', role: 'vendeur', bg: '#EEE', tc: '#333', actif: true, perms: { vente: true } }); save(); return JSON.parse(JSON.stringify(DB)); });
    const c2 = await b.newContext({ viewport: { width: 360, height: 640 }, locale: 'fr-FR', timezoneId: 'Africa/Douala', hasTouch: true, isMobile: true }), p2 = await c2.newPage(); await couperInternet(p2, port);
    try {
      await p2.goto(`http://127.0.0.1:${port}/index.html`); await p2.waitForTimeout(1200);
      const r = await p2.evaluate(async ([db, id]) => { window.confirm = () => true; window.parler = () => {}; supa = null; _suppressSync = true; _demarre = true; DB = migrateDBData(db); _ouvrirCaisseVendeur('Junior', DB.cfg.code); await new Promise(r => setTimeout(r, 400)); addPanier(DB.articles.find(a => a.id === id), 0); if (panierVide()) return { non: 'panier vide' }; procederPmt(); selPmntVente('especes'); await encaisser(); const v = DB.ventes[DB.ventes.length - 1]; return { db: JSON.parse(JSON.stringify(DB)), total: v.total, vend: v.vendeur, benCache: !/bénéfice|J'ai gagné/i.test(document.getElementById('s-caisse').innerText) }; }, [db, x(1).id]);
      doit(r.db, r.non || 'pas de vente'); const recu = await p.evaluate(d => { DB = migrateDBData(mergeDB(d, DB)); save(); recalcTotaux(); return DB.ventes.filter(v => v.vendeur === 'Junior').length; }, r.db); doit(recu === 1, 'la vente du vendeur n’arrive pas : ' + recu);
      const a = x(1); const q1 = r.total / a.px; o.tiroir += r.total; o.ca += r.total; if (a.cache) { o.inconnu = (o.inconnu || 0) + r.total; if (!a.pa) o.sv = (o.sv || 0) + r.total; } else o.cout += a.pa * q1; if (o.stk[a.nm] != null) o.stk[a.nm] = n0(o.stk[a.nm] - q1);
    } finally { await c2.close(); }
  });

  // ═══ 9. LES BESOINS DE SON MÉTIER ═══ (dans une copie : la journée n'en est pas changée)
  debut('besoins');
  const garde = await p.evaluate(() => JSON.stringify(DB));
  R.besoins = [];
  for (const k of [...new Set(m.b)]) { let r; try { r = await sonder(p, k, { art: x(0), arts: tous, m, prof }); } catch (e) { r = { note: 'sonde', preuve: String(e.message).split('\n')[0].slice(0, 160) }; } R.besoins.push(Object.assign({ k }, r)); await fermer(); await p.evaluate(j => { DB = JSON.parse(j); panier = {}; panierLibre = []; clientVente = null; save(); }, garde); }
  fin(true);

  // ═══ 10. LE SOIR ═══
  // 25.22 — une coupe, une retouche : il répond « c'est un service » là où l'app demande le prix d'achat
  if (o.sv > 0) await etape('dire « c’est un service »', async () => { let n = 0; await p.evaluate(() => { recalcTotaux(); navTo('rapports', document.querySelectorAll('.ni')[3]); renderRpt(); ouvrirReparerBenefice(); }); touches += 2; await pause(300);
    for (const a of S.filter(a => !a.pa)) { const ok = await p.evaluate(nm => { const l = [...document.querySelectorAll('#rep-ben-lst .sit')].find(x => x.querySelector('.sinm').textContent === nm); const b = l && l.nextElementSibling; if (!b || !b.matches('.rb-svc')) return false; b.click(); return true; }, a.nm); if (ok) { n++; touches++; await pause(150); } }
    doit(n > 0, 'pas de bouton « service »'); o.inconnu -= o.sv; o.sv = 0; await fermer(); });
  await etape('rapport du jour', async () => { await p.evaluate(() => { recalcTotaux(); navTo('rapports', document.querySelectorAll('.ni')[3]); _rptPer = 'jour'; renderRpt(); }); touches++; await pause(500); await regarder('rapport');
    const lu = await p.evaluate(() => { const L = {}; document.querySelectorAll('#rpt-cont .rrow').forEach(r => { const l = r.querySelector('.rlbl'), v = r.querySelector('.rval'); if (l && v) L[[...l.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim() || l.textContent.trim()] = Number(v.textContent.replace(/−/g, '-').replace(/,/g, '.').replace(/[^\d.-]/g, '').replace(/\.$/, '')); }); return L; });
    const g = re => { const k = Object.keys(lu).find(k => re.test(k)); return k ? lu[k] : null; };
    const benef = o.ca - (o.inconnu || 0) - o.cout; R.rapport = lu;
    const ca = g(/^Mes ventes|^My sales/); compar('mes ventes (rapport)', ca, o.ca); compar('gagné sur la marchandise', g(/^Gagné sur|^Earned on/), benef); compar('gagné après dépenses', g(/^J'ai gagné|^I earned/), benef - o.dep - (o.pertes || 0)); compar('perdu (rapport)', -(g(/Perdu|Lost/) || 0), o.pertes || 0); compar('MTN MoMo (rapport)', g(/^MTN/), o.mtn); compar('Orange (rapport)', g(/^Orange/), o.orange);
    R.perteVue = Object.keys(lu).some(k => /perdu|perte|lost/i.test(k)); });
  await etape('clôture de la caisse', async () => {
    const e = await etat(); compar('espèces attendues', e.caisse, o.tiroir); compar('dettes clients', e.dette, o.dette); compar('dettes fournisseurs', e.fourn, o.fourn);
    for (const [nm, q] of Object.entries(o.stk)) { const a = tous.find(z => z.nm === nm); if (a) { const s = await p.evaluate(id => getStk(DB.articles.find(x => x.id === id)), a.id); compar('stock · ' + nm, s, q); } }
    await p.evaluate(() => ouvrirClot()); touches++; await pause(300); await ecrire('#inp-compt', Math.round(o.tiroir)); await pause(150); await regarder('cloture');
    await p.locator('.ov.show [onclick*="validerClot"]').first().tap(); touches++; await pause(500); doit(await p.evaluate(() => DB.ventes.every(v => v.annulee || v.cloturee)), 'des ventes ne sont pas clôturées');
  });
  await fermer();
  R.cahier = Object.assign({}, o, { stk: undefined });

  // ═══ 11. LE LENDEMAIN ═══
  await etape('le lendemain (réouverture)', async () => {
    const av = await etat(); await p.reload(); await p.waitForTimeout(1500);
    const ap = await p.evaluate(() => { const l = JSON.parse(localStorage.getItem('myboutiq_v6') || 'null'); return l ? { nv: l.ventes.length, art: l.articles.length, dette: l.clients.reduce((s, c) => s + (+c.credit || 0), 0), scr: [...document.querySelectorAll('.scr.on')].map(x => x.id).join() } : null; });
    doit(ap, 'plus rien dans le téléphone'); compar('ventes gardées', ap.nv, av.nv); compar('dettes gardées', ap.dette, av.dette); await regarder('lendemain'); R.reouverture = ap.scr;
    // hors ligne, son code le fait rentrer
    if (await p.locator('.pk, .pin-k, [onclick*="pinKey"], [onclick*="tapPin"]').first().isVisible().catch(() => false)) R.codeDemande = 1;
  });
  R.muets = await p.evaluate(() => (window.__t || []).length).catch(() => 0);
  R.touches = touches; R.frappes = frappes; R.duree = Date.now() - T0;
  await ctx.close(); return R;
}
