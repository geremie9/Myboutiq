// t444 — L'ASSISTANT « MONTRE-MOI » ET LES ÉCRANS QUI EMBROUILLENT (25.14).
// Le patron, 13/12 : « notre mission est de rendre ultra simple et ultra
// fluide 100 % des fonctionnalités… mettre un mode assistant qui te montre
// du doigt comment faire n'importe quelle tâche », et cinq captures :
//   · Ajouter au stock, famille Boisson Predator : aucune sorte choisie, et
//     toute la feuille déjà là (« Combien de palettes ? », « Le palette ») ;
//     l'enregistrement répondait ensuite « Choisis d'abord la variante » ;
//     cinq lignes « Boisson Predator 33 cl… » qui poussaient le prix sous
//     le bouton collé ; la sorte choisie, l'en-tête disait toujours
//     « Boisson predator » ;
//   · Huile coco (achetée au bidon de 20) : « Combien de bidons ? » mais
//     « Par carton » et « Le carton » — et « 928.57 » dans le prix ;
//   · « ▯ Huile d'olive » : l'émoji 🫒 que son téléphone ne sait pas dessiner ;
//   · Modifier la famille : « Achat tapé pour : », « 714 F ÷ 14 = 51 F/L »,
//     « Ce n'est pas ça », et un « ↗ » sans un mot.
// L'assistant se juge comme il le vivra : le doigt est-il posé SUR la chose
// à toucher, et la touche-t-on vraiment (un vrai tap, à l'endroit du doigt).
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre } from './caisse.mjs';
const { t, fin } = compteur('t444');
const { s, port } = await serveur();
const b = await chromium.launch();

function boutique() {
  const d = nouvelleBoutique();
  d.articles.push(
    { id: 20, nm: 'Boisson predator', e: '', cat: 'Boissons', px: 0, pa: 0, stk0: 0, al: 0, umSac: 12, umCont: 'palette', vr: [
      { id: 1, nm: 'Boisson Predator 33 cl', px: 400, pa: 240, stk: 0, stk0: 223 },
      { id: 2, nm: 'Boisson Predator 1,25 L', px: 900, pa: 0, stk: 0, stk0: 0 },
      { id: 3, nm: 'Boisson Predator 1,5 L', px: 1000, pa: 0, stk: 0, stk0: 0 },
      { id: 4, nm: 'Boisson Predator 50 cl', px: 500, pa: 0, stk: 0, stk0: 0 },
      { id: 5, nm: 'Boisson Predator 25 cl', px: 300, pa: 0, stk: 0, stk0: 0 }] },
    { id: 21, nm: 'Huile', e: '', cat: 'Alimentation', px: 0, pa: 928.57, stk0: 0, al: 0, um: 'L', umSac: 14, umCont: 'carton', vr: [
      { id: 1, nm: 'Mayor', px: 1200, pa: 928.57, stk: 0, stk0: 7 },
      { id: 2, nm: 'Huile coco', px: 600, pa: 0, stk: 0, stk0: 1, umSac: 20, umCont: 'bidon' }] },
    { id: 22, nm: 'Huile de palme', e: '', cat: 'Alimentation', px: 1000, pa: 928.57, stk0: 10, al: 0, vr: [] },
  );
  d.clients[0].credit = 3000;
  return d;
}
const txt = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
const vu = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden'; }, sel);
// Le bout du doigt est-il dans l'élément ? (la main est posée bout en haut)
const doigtSur = (p, sel) => p.evaluate(s => {
  const m = document.getElementById('asst-main'), e = document.querySelector(s);
  if (!m || m.style.display === 'none' || !e) return false;
  const r = e.getBoundingClientRect(), x = parseFloat(m.style.left) + 17, y = parseFloat(m.style.top) + 6;
  return x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2;
}, sel);
const bulle = p => txt(p, '#asst-bulle-t');
// Un vrai tap là où le doigt montre — pas un clic sur le sélecteur : on vérifie
// qu'il touche bien la chose, et que rien de l'assistant ne prend le tap.
async function taperLeDoigt(p) {
  const pt = await p.evaluate(() => { const m = document.getElementById('asst-main'); return { x: parseFloat(m.style.left) + 17, y: parseFloat(m.style.top) + 6 }; });
  await p.touchscreen.tap(pt.x, pt.y); await p.waitForTimeout(650);
}
const attendre = ms => new Promise(r => setTimeout(r, ms));

// ══ 1. AJOUTER AU STOCK, UNE FAMILLE ══
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, boutique(), { tactile: true });
  await p.setViewportSize({ width: 360, height: 740 }); await p.waitForTimeout(800);
  await p.evaluate(() => ouvrirStk(DB.articles.find(a => a.id === 20))); await p.waitForTimeout(500);
  const attente = await p.evaluate(() => document.getElementById('stk-form').classList.contains('stk-attend'));
  t(attente && (await txt(p, '#stk-var-q')) === 'Lequel as-tu reçu ?', 'famille ouverte, rien choisi : la seule question est « Lequel as-tu reçu ? »');
  t(!(await vu(p, '#stk-cont-row')) && !(await vu(p, '#inp-spa')) && !(await vu(p, '#btn-save-stk')),
    'ni quantité, ni prix, ni bouton tant que la sorte n\'est pas choisie (il remplissait tout pour se faire refuser)');
  const noms = await p.evaluate(() => [...document.querySelectorAll('#stk-var-row .stkv-nm')].map(e => e.textContent));
  t(noms.join('|') === '33 cl|1,25 L|1,5 L|50 cl|25 cl', `noms courts, pas « Boisson Predator » cinq fois : ${noms.join(' · ')}`);
  const rangs = await p.evaluate(() => new Set([...document.querySelectorAll('#stk-var-row .stkvchip')].map(e => Math.round(e.getBoundingClientRect().top))).size);
  t(rangs <= 2, `les cinq sortes tiennent sur ${rangs} rangée(s) à 360 px (il y en avait cinq)`);
  await p.locator('#stk-var-row .stkvchip').nth(2).tap(); await p.waitForTimeout(400);
  t((await txt(p, '#stk-n')) === 'Boisson predator · 1,5 L' && (await txt(p, '#stk-cur')).startsWith('0'), `l'en-tête dit la sorte choisie : « ${await txt(p, '#stk-n')} », stock ${await txt(p, '#stk-cur')}`);
  t((await txt(p, '#spa-c-l')) === 'La palette' && (await txt(p, '#lbl-qte-recu')) === 'Combien de palettes ?', `« La palette » (pas « Le palette ») : ${await txt(p, '#spa-c-l')}`);
  t(await vu(p, '#inp-scont') && await vu(p, '#btn-save-stk'), 'la sorte touchée, la quantité et le bouton apparaissent');

  // Huile coco : achetée au bidon de 20, la famille dit carton de 14.
  await p.evaluate(() => { closeSheet('ov-stk'); ouvrirStk(DB.articles.find(a => a.id === 21)); }); await p.waitForTimeout(500);
  await p.locator('#stk-var-row .stkvchip').nth(1).tap(); await p.waitForTimeout(400);
  const coco = [await txt(p, '#lbl-qte-recu'), await txt(p, '#sq-c-l'), await txt(p, '#spa-c-l')];
  t(coco[0] === 'Combien de bidons ?' && coco[1] === 'Par bidon' && coco[2] === 'Le bidon', `Huile coco parle de SON bidon partout : ${coco.join(' · ')} (c'était « Par carton », « Le carton »)`);
  t((await p.inputValue('#inp-spa')) === '', `son prix d'achat est le sien (inconnu), pas les 928,57 F de la famille : « ${await p.inputValue('#inp-spa')} »`);
  await p.locator('#stk-var-row .stkvchip').nth(0).tap(); await p.waitForTimeout(400);
  t((await p.inputValue('#inp-spa')) === '13000' && (await txt(p, '#spa-c-l')) === 'Le carton', `Mayor, au carton de 14 : 13000 F, un nombre rond (${await p.inputValue('#inp-spa')})`);
  await p.evaluate(() => { closeSheet('ov-stk'); ouvrirStk(DB.articles.find(a => a.id === 22)); }); await p.waitForTimeout(500);
  t((await p.inputValue('#inp-spa')) === '929', `article seul à 928,57 F : le champ montre « 929 », pas « 928.57 » (${await p.inputValue('#inp-spa')})`);
  await p.evaluate(() => closeSheet('ov-stk'));

  // ══ 2. L'ÉMOJI QUE LE TÉLÉPHONE NE SAIT PAS DESSINER ══
  const em = await p.evaluate(() => {
    const vrai = typeof _emojiOk('😀') === 'boolean';
    _emoVu['🫒'] = false;   // un téléphone d'avant 2020
    ouvrirPrixPad({ nom: "Huile d'olive", e: '🫒', vendre: true });
    const e = document.getElementById('ppd-e').textContent; closeSheet('ov-prixpad'); return { vrai, e };
  });
  t(em.vrai && em.e !== '🫒' && em.e.length > 0, `🫒 que le téléphone ne dessine pas devient « ${em.e} », plus un carré vide`);

  // ══ 3. MODIFIER LA FAMILLE, EN MOTS SIMPLES ══
  const fam = await p.evaluate(() => {
    ouvrirCompleterArticle(DB.articles.find(a => a.id === 21));
    try { cmpVarAch(1, 'g'); } catch (e) {}
    const pa = document.querySelector('#cmp-vars [data-cvid="1"][data-cvf="pa"]'); if (pa) { pa.value = '13000'; cmpVarFlag(1); }
    const box = document.getElementById('cmp-vars'); const tx = box ? box.innerText : '';
    const info = document.querySelector('#cmp-vars [data-cvinfo="1"]');
    return { tx, info: info ? info.textContent : '', sortir: [...box.querySelectorAll('button')].some(x => x.textContent === 'Sortir') };
  });
  t(/Ce prix d'achat est pour/.test(fam.tx) && !/Achat tapé/.test(fam.tx), '« Ce prix d\'achat est pour : » au lieu de « Achat tapé pour : »');
  t(!/↗/.test(fam.tx) && fam.sortir, 'le « ↗ » muet est devenu « Sortir »');
  t(/✎ Changer/.test(fam.tx) && !/Ce n'est pas ça/.test(fam.tx) && !/comme la famille/.test(fam.tx), '« ✎ Changer », sans « Ce n\'est pas ça » ni « comme la famille »');
  t(/^Soit 929/.test(fam.info) && !/÷/.test(fam.info), `pas de division au tableau : « ${fam.info} »`);
  await p.evaluate(() => document.querySelectorAll('.ov.show').forEach(o => o.classList.remove('show')));
  if (errs.length) t(false, 'erreur JS : ' + errs.join(' | '));
  await ctx.close();
}

// ══ 4. L'ASSISTANT, TÂCHE PAR TÂCHE, AU DOIGT ══
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, boutique(), { tactile: true });
  await p.setViewportSize({ width: 360, height: 740 }); await p.waitForTimeout(900);
  t(await vu(p, '#btn-aide'), 'le bouton 👆 est en haut de la caisse');
  // La visite pas à pas vit dans Réglages (« Montre-moi comment faire ») ;
  // le 👆 du haut, lui, allume le mode discret (section 5).
  await p.evaluate(() => ouvrirAssistant()); await p.waitForTimeout(400);
  const taches = await p.evaluate(() => [...document.querySelectorAll('#asst-grille .asst-t b')].map(e => e.textContent));
  t(taches.length >= 8, `« Montre-moi comment… » propose ${taches.length} tâches : ${taches.join(' · ')}`);

  // ── Vendre ──
  await p.locator('.asst-t[data-k="vendre"]').tap(); await p.waitForTimeout(500);
  t(!(await p.evaluate(() => document.getElementById('ov-asst').classList.contains('show'))), 'la feuille se ferme, la caisse est devant lui');
  const tuile = await p.evaluate(() => { const m = document.getElementById('asst-main'); const x = parseFloat(m.style.left) + 17, y = parseFloat(m.style.top) + 6; const e = document.elementFromPoint(x, y); const c = e && e.closest('.pcard'); return c ? c.id : null; });
  t(!!tuile && /Touche l'article/.test(await bulle(p)), `le doigt est posé sur une tuile (${tuile}) : « ${await bulle(p)} »`);
  await taperLeDoigt(p);
  t(await doigtSur(p, '#btn-enc') && /Encaisser/.test(await bulle(p)), `l'article au panier, le doigt passe sur « Encaisser » : « ${await bulle(p)} »`);
  await taperLeDoigt(p);
  t(await doigtSur(p, '#btn-conf-vente'), 'puis sur « Confirmer la vente »');
  const n0 = await p.evaluate(() => DB.ventes.length);
  await taperLeDoigt(p); await attendre(300);
  const fini = await p.evaluate(() => ({ n: DB.ventes.length, main: document.getElementById('asst-main').style.display, toast: (window.__toasts || []).slice(-2).join(' ') }));
  t(fini.n === n0 + 1 && fini.main === 'none' && /Bravo/.test(fini.toast), `vente faite en trois taps du doigt, l'assistant se retire : « ${fini.toast} »`);

  // ── Ajouter au stock, en partant de la caisse ──
  await p.evaluate(() => demarrerAssistant('stock')); await p.waitForTimeout(500);
  // L'écran vert de la vente est encore là : le doigt le montre d'abord.
  const vert = await bulle(p);
  t(/écran vert/.test(vert) && await doigtSur(p, '#succ'), `l'écran vert « Vendu » couvre la barre : le doigt dit de le toucher d'abord (« ${vert} »)`);
  await taperLeDoigt(p);
  t(/Touche « Stock » en bas/.test(await bulle(p)) && await p.evaluate(() => { const m = document.getElementById('asst-main'); const e = document.elementFromPoint(parseFloat(m.style.left) + 17, parseFloat(m.style.top) + 6); return !!(e && e.closest('.ni-stock')); }),
    `d'abord le bon écran, par la barre du bas : « ${await bulle(p)} »`);
  await taperLeDoigt(p);
  t(await doigtSur(p, '#btn-add-stk'), `sur Stock, le doigt montre « Ajouter » : « ${await bulle(p)} »`);
  await taperLeDoigt(p);
  // Il cherche l'article : on le choisit comme lui, en tapant son nom.
  await p.evaluate(() => { const i = document.getElementById('agstk-src'); if (i) { i.value = 'predator'; agstkChercher('predator'); } }); await p.waitForTimeout(300);
  t(await doigtSur(p, '#agstk .apcd'), `« ${await bulle(p)} »`);
  await taperLeDoigt(p);
  t(await doigtSur(p, '#stk-var-row .stkvchip') && /sorte/.test(await bulle(p)), `famille : le doigt montre les sortes — « ${await bulle(p)} »`);
  await taperLeDoigt(p);
  t(await doigtSur(p, '#inp-scont') && /combien/i.test(await bulle(p)), `puis la quantité : « ${await bulle(p)} »`);
  await p.fill('#inp-scont', '2'); await p.evaluate(() => stkContSaisi()); await p.waitForTimeout(400);
  const prixEtape = await bulle(p);
  t(await doigtSur(p, '#inp-spa') || await doigtSur(p, '#btn-save-stk'), `puis le prix ou le bouton : « ${prixEtape} »`);
  if (await doigtSur(p, '#inp-spa')) { await p.fill('#inp-spa', '2900'); await p.evaluate(() => majApercuStk()); await p.waitForTimeout(400); }
  t(await doigtSur(p, '#btn-save-stk'), `enfin le bouton noir : « ${await bulle(p)} »`);
  const a0 = await p.evaluate(() => DB.appros.length);
  await taperLeDoigt(p); await attendre(300);
  t(await p.evaluate(a => DB.appros.length === a + 1 && document.getElementById('asst-main').style.display === 'none', a0), 'arrivage enregistré, l\'assistant se retire');

  // ── Changer un prix (appui long) ──
  await p.evaluate(() => navTo('caisse', document.querySelector('#s-stock .bnav .ni'))); await p.waitForTimeout(400);
  await p.evaluate(() => demarrerAssistant('prix')); await p.waitForTimeout(500);
  // La feuille d'arrivage reste ouverte après « Ajouter » (prête pour le
  // suivant) et cache les tuiles : le doigt la fait d'abord fermer.
  t(/fermer cette fenêtre/.test(await bulle(p)) && await doigtSur(p, '#ov-stk .bcl'), `une fenêtre cache la caisse : « ${await bulle(p)} », le doigt sur son ✕`);
  await taperLeDoigt(p);
  t(/appuyé/.test(await bulle(p)) && await p.evaluate(() => document.getElementById('asst-main').classList.contains('appui')), `appui long : le doigt reste posé (« ${await bulle(p)} »)`);
  const sous = await p.evaluate(() => { const m = document.getElementById('asst-main'); const e = document.elementFromPoint(parseFloat(m.style.left) + 17, parseFloat(m.style.top) + 6); return e ? (e.id || e.tagName) + ' / ' + ((e.closest('.pcard') || {}).id || '-') : 'rien'; });
  t(/pc-/.test(sous), `le doigt est sur une tuile : ${sous}`);
  // L'appui long lui-même (le menu d'appui), sur l'article que montre le doigt.
  await p.evaluate(() => { const c = _asstTuile(); const a = DB.articles.find(x => 'pc-' + x.id === c.id); showCtx({ preventDefault() {}, stopPropagation() {}, clientX: 120, clientY: 300, target: c }, a); });
  await p.waitForTimeout(500);
  t(await doigtSur(p, '#ctxm .ctxi[onclick^="ctxPV"]'), `menu ouvert : le doigt montre « Prix » (« ${await bulle(p)} »)`);
  await taperLeDoigt(p);
  t(await doigtSur(p, '#inp-npv'), `« ${await bulle(p)} »`);
  await p.locator('#inp-npv').tap(); await p.fill('#inp-npv', '650'); await p.waitForTimeout(400);
  t(await doigtSur(p, '#btn-save-r'), `le prix tapé, le doigt va sur « Enregistrer » (« ${await bulle(p)} »)`);
  await taperLeDoigt(p); await attendre(300);
  t(await p.evaluate(() => document.getElementById('asst-main').style.display === 'none' && (window.__toasts || []).some(x => /Bravo/.test(x) && /prix/.test(x))), 'prix enregistré, « Bravo »');

  // ── Un client paie sa dette ──
  await p.evaluate(() => demarrerAssistant('dette')); await p.waitForTimeout(500);
  await taperLeDoigt(p);   // l'onglet Clients
  t(await doigtSur(p, '#s-clients .cit'), `« ${await bulle(p)} »`);
  await taperLeDoigt(p);
  t(await doigtSur(p, '#cli-pmt'), `« ${await bulle(p)} »`);
  await p.fill('#cli-pmt', '1000'); await p.waitForTimeout(400);
  t(await doigtSur(p, '#btn-enreg-pmt'), `« ${await bulle(p)} »`);
  const e0 = await p.evaluate(() => (DB.encaissements || []).length);
  await taperLeDoigt(p); await attendre(300);
  t(await p.evaluate(e => (DB.encaissements || []).length === e + 1 && DB.clients[0].credit === 2000, e0), 'remboursement noté : la dette passe de 3 000 à 2 000');

  // ── ✕ arrête tout ──
  await p.evaluate(() => demarrerAssistant('depense')); await p.waitForTimeout(400);
  await p.locator('#asst-bulle button').tap(); await p.waitForTimeout(300);
  t(await p.evaluate(() => _asst === null && document.getElementById('asst-main').style.display === 'none' && document.getElementById('asst-bulle').style.display === 'none'), '✕ arrête l\'assistant');
  if (errs.length) t(false, 'erreur JS : ' + errs.join(' | '));
  await ctx.close();
}

// ══ 5. LE MODE ASSISTANT ALLUMÉ PENDANT QU'IL TRAVAILLE ══
// « Activable facilement, et au fur et à mesure que nous travaillons il nous
// pointe sur ce qu'il faut… l'assistant doit être non gênant. »
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, boutique(), { tactile: true });
  await p.setViewportSize({ width: 360, height: 740 }); await p.waitForTimeout(900);
  const main = () => p.evaluate(() => document.getElementById('asst-main').style.display !== 'none');
  // 25.28 — « Aide » ouvre l'aide (bilan du 27/12) : le WhatsApp du support, le doigt qui suit,
  // et le guide pas à pas. Le doigt s'allume d'une touche dans cette feuille.
  await p.locator('#btn-aide').tap(); await p.waitForTimeout(600);
  t(await p.evaluate(() => document.getElementById('ov-asst').classList.contains('show') && !!document.getElementById('asst-wa') && !!document.getElementById('asst-mode') && document.querySelectorAll('#asst-grille .asst-t').length > 0 && /Aide/.test(document.getElementById('asst-tit').textContent)),
    '« Aide » ouvre l\'aide : écrire sur WhatsApp, le doigt qui suit, et « Montre-moi comment faire »');
  await p.locator('#asst-mode').tap(); await p.waitForTimeout(300);
  await p.evaluate(() => closeSheet('ov-asst')); await p.waitForTimeout(400);
  t(await p.evaluate(() => _asstMode && document.getElementById('btn-aide').classList.contains('on') && !document.querySelector('.ov.show') && localStorage.getItem('mb_assistant') === '1'),
    'une touche sur « Le doigt me suit » l\'allume, le téléphone s\'en souvient');
  t(!(await main()), 'caisse au repos : rien ne s\'affiche (il ne gêne pas la vente)');
  let parle = 0; await p.evaluate(() => { window.__parle = 0; window.parler = () => { window.__parle++; }; });
  await p.locator('#pc-1').tap(); await p.waitForTimeout(700);
  t(await main() && await p.evaluate(() => { const m = document.getElementById('asst-main'), r = document.getElementById('btn-enc').getBoundingClientRect(); const x = parseFloat(m.style.left) + 12, y = parseFloat(m.style.top); return x >= r.left && x <= r.right && Math.abs(y - r.bottom) < 12; }),
    'un article au panier : le petit doigt se pose SOUS « Encaisser », sans couvrir le mot');
  // 25.16 — « Le pointeur n'est pas dynamique, pas de vivacité, il n'attire
  // pas l'attention. » Le doigt doit taper, l'onde partir du bout, l'anneau
  // battre, et le doigt glisser d'une cible à l'autre.
  const vif = await p.evaluate(async () => {
    const m = document.getElementById('asst-main'), rd = document.getElementById('asst-rond');
    const cs = getComputedStyle(m), onde = getComputedStyle(m, '::before'), cr = getComputedStyle(rd);
    const poses = new Set();
    for (let i = 0; i < 6; i++) { poses.add(getComputedStyle(m).transform); await new Promise(r => setTimeout(r, 140)); }
    return { taille: parseFloat(cs.fontSize), anim: cs.animationName, onde: onde.animationName, anneau: getComputedStyle(rd).animationName,
      glisse: /left/.test(cs.transitionProperty) && /top/.test(cs.transitionProperty), poses: poses.size };
  });
  t(vif.taille >= 32 && vif.anim === 'asstTapeD' && vif.poses >= 3, `le doigt tape pour de vrai (${vif.taille}px, ${vif.poses} positions en 0,8 s)`);
  t(vif.onde === 'asstOnde', `une onde part du bout du doigt à chaque tape (${vif.onde})`);
  t(/asstRond|asstArrive/.test(vif.anneau), `l'anneau bat au même rythme (${vif.anneau})`);
  t(vif.glisse, 'le doigt glisse d\'une cible à l\'autre au lieu de sauter');
  // Il touche « Encaisser » à l'endroit même que montre le doigt : le tap passe.
  const pt = await p.evaluate(() => { const r = document.getElementById('btn-enc').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.evaluate(() => { window.__arrive = 0; new MutationObserver(() => { if (document.getElementById('asst-rond').classList.contains('arrive')) window.__arrive++; }).observe(document.getElementById('asst-rond'), { attributes: true, attributeFilter: ['class'] }); });
  await p.touchscreen.tap(pt.x, pt.y); await p.waitForTimeout(700);
  t(await p.evaluate(() => document.getElementById('ov-calc').classList.contains('show')), 'le tap passe : la feuille de paiement s\'ouvre');
  t(await p.evaluate(() => window.__arrive > 0), 'nouvelle cible : l\'anneau se resserre dessus comme une cible');
  t(await doigtSur(p, '#btn-conf-vente') || await p.evaluate(() => { const m = document.getElementById('asst-main'), r = document.getElementById('btn-conf-vente').getBoundingClientRect(); const x = parseFloat(m.style.left) + 12; return x >= r.left && x <= r.right; }),
    'dans la feuille, il montre « Confirmer la vente »');
  await p.evaluate(() => { closeSheet('ov-calc'); viderPanier(); ouvrirStk(DB.articles.find(a => a.id === 20)); }); await p.waitForTimeout(800);
  const surPuce = await p.evaluate(() => { const m = document.getElementById('asst-main'), r = document.querySelector('#stk-var-row .stkvchip').getBoundingClientRect(); const x = parseFloat(m.style.left) + 12; return m.style.display !== 'none' && x >= r.left && x <= r.right; });
  t(surPuce, 'arrivage d\'une famille : il montre les sortes');
  await p.locator('#stk-var-row .stkvchip').nth(1).tap(); await p.waitForTimeout(700);
  t(await p.evaluate(() => { const m = document.getElementById('asst-main'), r = document.getElementById('inp-scont').getBoundingClientRect(); const x = parseFloat(m.style.left) + 12, y = parseFloat(m.style.top); return m.style.display !== 'none' && x >= r.left && x <= r.right && Math.abs(y - r.bottom) < 12; }), 'puis sous la case de la quantité');
  t(await p.evaluate(() => document.getElementById('asst-bulle').style.display === 'none'), 'pas de bulle en mode discret : rien ne se pose sur les billets ni sur les cases (capture du paiement)');
  t(await p.evaluate(() => window.__parle) === 0, 'et il se tait : pas une parole en mode discret');
  t(await p.evaluate(() => _asst === null && !document.getElementById('ov-asst').classList.contains('show')), 'aucune visite guidée lancée : il accompagne, il ne fait pas la leçon');
  await p.evaluate(() => closeSheet('ov-stk'));
  await p.locator('#btn-aide').tap(); await p.waitForTimeout(600);
  await p.locator('#asst-mode').tap(); await p.waitForTimeout(300);
  await p.evaluate(() => closeSheet('ov-asst')); await p.waitForTimeout(300);
  t(await p.evaluate(() => !_asstMode && localStorage.getItem('mb_assistant') === '0') && !(await main()), 'une autre touche, dans l\'aide, l\'éteint');
  if (errs.length) t(false, 'erreur JS : ' + errs.join(' | '));
  await ctx.close();
}

// ══ 6. PARTOUT, PAS SEULEMENT À LA CAISSE (25.17) ══
// « Ça doit toucher toutes les fonctionnalités. » Audit des feuilles
// ouvertes par leurs VRAIES fonctions : avant, le doigt ne montrait rien
// sur 25 d'entre elles et poussait même vers « Effacer les ventes ».
{
  const db = boutique(); db.clients[0].credit = 2000;
  const { ctx, p, errs } = await ouvrirCaisse(b, port, db, { tactile: true });
  await p.setViewportSize({ width: 360, height: 740 }); await p.waitForTimeout(900);
  await vendre(p, { lignes: [[2, 1]] }); await p.waitForTimeout(400);
  await p.evaluate(() => { try { document.getElementById('succ').classList.remove('show'); } catch (e) {} });
  const montre = o => p.evaluate(async o => {
    document.querySelectorAll('.ov.show').forEach(x => x.classList.remove('show'));
    eval(o); await new Promise(r => setTimeout(r, 400));
    let c = null; try { c = _asstContexte(); } catch (e) { return 'ERR ' + e.message; }
    if (!c) return null;
    const l = c.choix || [c.cible];
    return l.every(x => x && _asstVisible(x)) ? l.map(x => (x.id || x.className.split(' ')[0]) + '«' + String(x.textContent || x.placeholder || '').trim().slice(0, 18) + '»').join(' | ') : 'INVISIBLE';
  }, o);
  // Les feuilles où il y a quelque chose à faire : le doigt montre une chose visible.
  const aFaire = ["ouvrirAjout()", "ouvrirAjoutExpress()", "ouvrirAjoutRapide()", "ouvrirAddCli()", "ouvrirDetCli(1)", "ouvrirClientVente()", "ouvrirClot()", "ouvrirDep()",
    "ouvrirObj()", "ouvrirCommandes()", "ouvrirInventaire()", "ouvrirVides()", "ouvrirRendre(DB.ventes[0].id)", "ouvrirSignalErreur(DB.ventes[0].id)", "ouvrirStk(DB.articles[1])",
    "ouvrirPrix(DB.articles[1])", "ouvrirCompleterArticle(DB.articles[1])", "ouvrirPave(DB.articles[1])", "ouvrirMontantLibre()", "ouvrirPanier()", "ouvrirConditionnement({p:DB.articles[1]})",
    "ouvrirPieceCarton(6)", "ouvrirQteMesure(DB.articles[1])", "ouvrirGarn(DB.articles[1])", "ouvrirRenommage(DB.articles[1])", "ouvrirPorteArticles()", "ouvrirChangerPin()",
    "ouvrirCodeOuverture()", "ouvrirCode4()", "ouvrirMaVille()", "ouvrirPerm(1)", "ouvrirCodeVendeur('Ibrahim')", "ouvrirQuestionsVendeur()", "ouvrirQuestionFacon()",
    "ouvrirGrilleConfig()", "afficherRecu()"];
  const muettes = [];
  for (const o of aFaire) { const r = await montre(o); if (!r || /^ERR|INVISIBLE/.test(r)) muettes.push(o + ' → ' + r); }
  t(muettes.length === 0, `le doigt montre quelque chose dans les ${aFaire.length} feuilles où il y a à faire` + (muettes.length ? ' — muettes : ' + muettes.join(' ; ') : ''));
  // Les choix : il va de l'un à l'autre, il ne choisit pas à sa place.
  t(/gn-ok.*gn-nat/.test(await montre("ouvrirGarn(DB.articles[1])") || ''), '« Oui, chargé / Non, nature » : le doigt montre les deux');
  t(/fq-det.*fq-gros/.test(await montre("ouvrirQuestionFacon()") || ''), '« Au détail / En gros » : les deux');
  t(/hist-sale/.test(await montre("ouvrirClientVente()") || ''), 'le client de la vente : il montre les clients, pas « Nouveau client »');
  t(/se-m/.test(await montre("ouvrirSignalErreur(DB.ventes[0].id)") || ''), 'signaler une erreur : d\'abord le motif');
  t(/\+/.test(await montre("ouvrirRendre(DB.ventes[0].id)") || ''), 'rendre un article : le « + » (le bouton « Rendre » est encore grisé)');
  t(/pv-touches|pave/i.test(await montre("ouvrirPave(DB.articles[1])") || ''), 'le pavé : il montre les chiffres, pas « Tape le nombre » grisé');
  await p.evaluate(() => { document.querySelectorAll('.ov.show').forEach(x => x.classList.remove('show')); ouvrirDep(); }); await p.waitForTimeout(400);
  await p.evaluate(() => { document.getElementById('dep-amt').value = 500; });
  t(/btn-save-dep/.test(await p.evaluate(() => { const c = _asstContexte(); return c && c.cible ? c.cible.id : ''; })), 'dépense : après le montant, « Enregistrer » (le « détail, si tu veux » n\'est pas exigé)');
  // Jamais vers ce qui efface, jamais vers « Exporter ».
  for (const [o, nm] of [["ouvrirRaz()", 'Effacer les ventes'], ["ouvrirSupprBoutique()", 'Supprimer la boutique'], ["ouvrirSauvegardes()", 'Revenir à une sauvegarde'], ["ouvrirHistory()", 'l\'historique (Exporter Excel)']])
    t(await montre(o) === null, `${nm} : le doigt se retire, le patron décide seul`);
  // Les choix défilent vraiment, avec le doigt allumé.
  await p.evaluate(() => { document.querySelectorAll('.ov.show').forEach(x => x.classList.remove('show')); ouvrirQuestionFacon(); _asstMode = true; _asstModeMaj(); });
  const vus = new Set();
  for (let i = 0; i < 9; i++) { await p.waitForTimeout(400); vus.add(await p.evaluate(() => { const m = document.getElementById('asst-main'); return m.style.left + ',' + m.style.top; })); }
  t(vus.size >= 2, `deux bonnes réponses : le doigt passe de l'une à l'autre (${vus.size} places en 3,6 s)`);
  await p.evaluate(() => { document.querySelectorAll('.ov.show').forEach(x => x.classList.remove('show')); });
  // Les écrans : Dettes montre « Encaisser » chez celui qui doit.
  await p.evaluate(() => navTo('clients')); await p.waitForTimeout(900);
  t(await p.evaluate(() => { const m = document.getElementById('asst-main'), e = document.querySelector('#s-clients .cli-enc'); if (!e || m.style.display === 'none') return false; const r = e.getBoundingClientRect(), x = parseFloat(m.style.left) + 12; return x >= r.left - 4 && x <= r.right + 4; }),
    'écran Dettes : le doigt se pose sur « Encaisser » chez Awa, qui doit 2 000');
  await p.evaluate(() => { DB.clients[0].credit = 0; save(); navTo('caisse'); navTo('clients'); }); await p.waitForTimeout(900);
  t(await p.evaluate(() => document.getElementById('asst-main').style.display === 'none'), 'plus personne ne doit : il se tait');
  await p.evaluate(() => { _asstMode = false; _asstModeMaj(); });
  if (errs.length) t(false, 'erreur JS : ' + errs.join(' | '));
  await ctx.close();
}
await b.close(); s.close();
fin();
