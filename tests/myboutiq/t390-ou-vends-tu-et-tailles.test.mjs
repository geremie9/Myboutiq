// t390 — 24.87 : « OÙ VENDS-TU ? » ET LES TAILLES D'UN TOUCHER.
// Le patron, le 03/12 (« Go 1 à 5 ») :
//  4. La caisse demande où il vend — en boutique, en ligne, les deux — et
//     ce qu'elle montre suit : « Clients » au lieu de « Dettes », la
//     pastille 🛵 toujours là, l'appareil photo d'abord, le prêt-à-porter
//     proposé, la clôture du tiroir hors de l'en-tête pour qui ne vend
//     qu'en ligne. La question ne bloque rien ; sans réponse, rien ne change.
//  5. Une robe en S, M, L, XL, XXL, 3XL : un toucher, un prix recopié sur
//     toutes les tailles, six variantes nées ensemble — chacune son stock.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t390');
const { s, port } = await serveur();
const b = await chromium.launch();
const fermer = p => p.evaluate(() => { document.querySelectorAll('.ov').forEach(x => x.classList.remove('show')); });
const navClients = p => p.evaluate(() => ({ h: document.getElementById('h-clients').textContent, n: (document.getElementById('n-clients') || {}).textContent }));

// ── 1) LA QUESTION SUR LA CAISSE VIDE, ET CE QU'ELLE CHANGE ─────────────
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique({ articles: [], ventes: [] }));
  const avant = await p.evaluate(() => ({
    q: !!document.querySelector('#pgrid .etg-ouv'), boutons: [...document.querySelectorAll('#pgrid .etg-ouv .ouv button')].map(x => x.id),
    tete: !!document.querySelector('#pgrid .etg-tete'), photo: !!document.getElementById('etg-photo'),
    rayons: [...document.querySelectorAll('#pgrid .etg-ray')].map(x => x.dataset.rayon), cote: document.getElementById('cote-bar').hidden }));
  t(avant.q && avant.boutons.join(',') === 'ouv-boutique,ouv-enligne,ouv-les2', `caisse vide : « Où vends-tu ? » en trois images (${avant.boutons.join(', ')})`);
  t(avant.tete && avant.rayons.length === 3, 'et l\'étagère reste là, dessous : il peut ignorer la question et mettre ses articles');
  t(!avant.photo && !avant.rayons.includes('mode') && avant.cote, 'sans réponse, rien ne change (pas d\'appareil photo en tête, pas de prêt-à-porter, pas de pastille 🛵)');
  t(/Dettes/.test((await navClients(p)).n || ''), 'l\'onglet du bas dit toujours « Dettes »');

  // Le bouton « Clôture » de l'en-tête, tel que le patron le voit une fois sa caisse ouverte.
  await p.evaluate(() => { document.getElementById('btn-clot').style.display = 'flex'; });
  await p.click('#ouv-enligne'); await p.waitForTimeout(300);
  const apres = await p.evaluate(() => ({
    v: DB.cfg.ouVend, stocke: JSON.parse(localStorage.getItem('myboutiq_v6')).cfg.ouVend,
    q: !!document.querySelector('#pgrid .etg-ouv'), photo: !!document.getElementById('etg-photo'),
    rayons: [...document.querySelectorAll('#pgrid .etg-ray')].map(x => x.dataset.rayon),
    pastille: (document.querySelector('#cote-bar .liv-pa') || {}).textContent || '', cote: document.getElementById('cote-bar').hidden,
    clot: getComputedStyle(document.getElementById('btn-clot')).display, corps: document.body.className }));
  t(apres.v === 'enligne' && apres.stocke === 'enligne', 'un toucher sur « En ligne » : retenu et enregistré');
  t(!apres.q, 'la question s\'en va une fois répondue');
  t(apres.photo, '« 📷 Mets un article en photo » passe devant : ses articles, il les a déjà en photo');
  t(apres.rayons.includes('mode'), `le prêt-à-porter est proposé à qui vend en ligne (${apres.rayons.join(', ')})`);
  t(apres.cote, 'caisse encore vide : pas de pastille 🛵 par-dessus l\'étagère (mesuré à l\'écran : elle cachait « Tout mettre dans ma caisse »)');
  const nc = await navClients(p);
  t(nc.h === 'Clients' && nc.n === 'Clients', `l'onglet du bas et l'en-tête disent « Clients » (${nc.h} / ${nc.n})`);
  t(apres.clot === 'none', 'la clôture du tiroir quitte l\'en-tête (elle reste dans Réglages)');
  t(await p.evaluate(() => !!document.querySelector('[onclick*="ouvrirClot"]')), 'et « Clôture journée » existe toujours dans Réglages');

  // Réglages : la même question, pour changer d'avis.
  await p.evaluate(() => { ouvrirOuVend(); }); await p.waitForTimeout(200);
  const st = await p.evaluate(() => ({ on: (document.querySelector('#ov-ouvend .ouv button.on') || {}).id, sous: document.getElementById('st-ouvend-s').textContent }));
  t(st.on === 'ouv-enligne' && /En ligne/.test(st.sous), `Réglages › « Où je vends » montre son choix (« ${st.sous} »)`);
  await p.click('#ov-ouvend #ouv-boutique'); await p.waitForTimeout(300);
  const retour = await p.evaluate(() => ({ v: DB.cfg.ouVend, ferme: !document.getElementById('ov-ouvend').classList.contains('show'),
    cote: document.getElementById('cote-bar').hidden, clot: getComputedStyle(document.getElementById('btn-clot')).display }));
  t(retour.v === 'boutique' && retour.ferme && retour.cote && retour.clot !== 'none', `retour « En boutique » : la fenêtre se ferme, la pastille vide et la clôture reviennent comme avant (${JSON.stringify(retour)})`);
  t(/Dettes/.test((await navClients(p)).n || ''), '… et l\'onglet redit « Dettes »');

  // Une valeur inconnue arrivée par la synchro ne survit pas.
  const net = await p.evaluate(() => { DB.cfg.ouVend = '<img src=x>'; DB = migrateDBData(DB); return DB.cfg.ouVend; });
  t(net === undefined, 'une valeur inconnue (arrivée par la synchro) est retirée au chargement');
  t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

// ── 2) UNE BOUTIQUE DÉJÀ OUVERTE : PAS DE QUESTION, ET SA PREMIÈRE LIVRAISON SUFFIT ─
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique());
  const q = await p.evaluate(() => !!document.querySelector('.etg-ouv'));
  t(!q, 'une boutique qui a déjà ses articles n\'est pas interrogée');
  await p.evaluate(async () => {
    viderPanier(); addPanier(DB.articles.find(a => a.id === 4), 0); ouvrirPanier(); ouvrirLivraisonNouvelle();
    document.getElementById('liv-nm').value = 'Brenda'; await validerLivraison();
    document.querySelectorAll('.ov').forEach(o => o.classList.remove('show'));
  });
  await p.waitForTimeout(300);
  const r = await p.evaluate(() => ({ v: DB.cfg.ouVend, n: DB.livraisons.length }));
  t(r.n === 1 && r.v === 'les2', `sa première commande à livrer : la caisse sait qu'il vend aussi en ligne (${r.v})`);
  t((await navClients(p)).n === 'Clients', 'l\'onglet dit « Clients » tout de suite');
  // Un vendeur ne change pas la façon de vendre de la boutique.
  const vend = await p.evaluate(() => { role = 'vendeur'; choisirOuVend('enligne'); const v = DB.cfg.ouVend; role = 'patron'; return v; });
  t(vend === 'les2', 'un vendeur ne peut pas changer « où je vends »');
  t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

// ── 3) LA ROBE EN S → 3XL, D'UN TOUCHER ─────────────────────────────────
{
  const A = (id, nm, px, stk) => ({ id, nm, e: '👗', cat: 'Divers', px, pa: 0, stk0: stk, al: 0, vd: 0, vr: [] });
  const d = nouvelleBoutique(); d.articles.push(A(20, 'Robe', 0, 0), A(21, 'Basket Nike', 15000, 0), A(22, 'Chemise', 4000, 6));
  const { ctx, p, errs } = await ouvrirCaisse(b, port, d);

  // La robe neuve : ouvrir « Variante », toucher « S à 3XL », un prix.
  await p.evaluate(() => { artCtx = DB.articles.find(a => a.id === 20); _resetFormats(); ctxAV(); }); await p.waitForTimeout(200);
  const f = await p.evaluate(() => ({ titre: document.getElementById('var-formats-t').textContent, vu: document.getElementById('var-formats-bloc').style.display,
    puces: [...document.querySelectorAll('#var-formats [data-taille]')].map(x => x.dataset.taille), g0: (document.getElementById('var-grp-0') || {}).textContent }));
  t(f.vu === 'block' && f.titre === 'TAILLES', `une robe : la feuille « Variante » propose les TAILLES (« ${f.titre} »)`);
  t(f.puces.join(' ') === 'S M L XL XXL 3XL 36 38 40 42 44 46' && /S à 3XL/.test(f.g0 || ''), `S → 3XL et 36 → 46, avec « ${(f.g0 || '').trim()} » d'un toucher`);
  await p.click('#var-grp-0'); await p.waitForTimeout(200);
  const lignes = await p.evaluate(() => [...document.querySelectorAll('#var-multi [data-fmtpx]')].map(x => x.dataset.fmtpx));
  t(lignes.join(' ') === 'S M L XL XXL 3XL', `un toucher : six lignes de prix (${lignes.join(' ')})`);
  await p.fill('#var-multi [data-fmtpx="S"]', '5000');
  await p.fill('#var-multi [data-fmtpa="S"]', '3000');
  await p.fill('#var-multi [data-fmtpx="3XL"]', '6000');     // la grande taille coûte plus : il la change, elle seule
  await p.fill('#var-multi [data-fmtpx="S"]', '5500');       // et il corrige le premier prix
  const px = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#var-multi [data-fmtpx]')].map(x => [x.dataset.fmtpx, x.value])));
  t(px.M === '5500' && px.XXL === '5500' && px['3XL'] === '6000', `le premier prix va sur toutes les tailles, sauf celle qu'il a changée (M ${px.M}, XXL ${px.XXL}, 3XL ${px['3XL']})`);
  const bouton = await p.evaluate(() => document.getElementById('lbl-save-var').textContent);
  t(/Créer les 6 tailles/.test(bouton), `le bouton dit « ${bouton} »`);
  await p.evaluate(() => saveVar()); await p.waitForTimeout(300);
  const robe = await p.evaluate(() => { const a = DB.articles.find(x => x.id === 20); return { nm: a.nm, vr: a.vr.map(v => [v.nm, v.px, v.pa, v.stk0]), t: __toasts.slice(-1)[0] }; });
  t(robe.vr.length === 6 && robe.vr.map(v => v[0]).join('|') === 'Robe S|Robe M|Robe L|Robe XL|Robe XXL|Robe 3XL', `six variantes nées ensemble : ${robe.vr.map(v => v[0]).join(', ')}`);
  t(robe.vr.every(v => v[3] === 0) && robe.vr.find(v => v[0] === 'Robe M')[2] === 3000, 'chacune son stock (à zéro, il le met après) et le prix d\'achat recopié');
  t(/6 tailles créées/.test(robe.t || ''), `il lit « ${robe.t} »`);
  // 24.93 — Rouverte, la robe ne repropose pas les tailles qu'elle a déjà.
  // Mesuré avant : S M L XL XXL 3XL revenaient toutes (une fonction du même
  // nom, plus bas dans le fichier, remplaçait en silence celle des tailles).
  await fermer(p);
  await p.evaluate(() => { artCtx = DB.articles.find(a => a.id === 20); _resetFormats(); ctxAV(); }); await p.waitForTimeout(200);
  const reste = await p.evaluate(() => ({ puces: [...document.querySelectorAll('#var-formats [data-taille]')].map(x => x.dataset.taille).join(' '), dn: _fmtDuNom({ nm: 'Robe M', cat: 'Divers', e: '👗' }) }));
  t(reste.puces === '36 38 40 42 44 46', `rouverte, la robe ne propose plus que les tailles qu'elle n'a pas (${reste.puces})`);

  // La basket : les pointures 36 → 45.
  await fermer(p);
  await p.evaluate(() => { artCtx = DB.articles.find(a => a.id === 21); _resetFormats(); ctxAV(); }); await p.waitForTimeout(200);
  const pied = await p.evaluate(() => ({ titre: document.getElementById('var-formats-t').textContent, puces: [...document.querySelectorAll('#var-formats [data-taille]')].map(x => x.dataset.taille) }));
  t(pied.titre === 'POINTURES' && pied.puces[0] === '36' && pied.puces[pied.puces.length - 1] === '45' && pied.puces.length === 10, `une basket : les POINTURES 36 → 45 (${pied.puces.length})`);

  // La chemise qui a déjà 6 pièces : on demande leur taille, elles gardent leur stock.
  await fermer(p);
  await p.evaluate(() => { artCtx = DB.articles.find(a => a.id === 22); _resetFormats(); ctxAV(); }); await p.waitForTimeout(200);
  const q = await p.evaluate(() => ({ vu: document.getElementById('var-fmt-actuel').style.display, q: document.getElementById('var-fmt-actuel-q').textContent }));
  t(q.vu === 'block' && /quelle taille/.test(q.q), `une chemise déjà en stock : « ${q.q.slice(0, 70)}… »`);
  await p.evaluate(() => { choisirFmtActuel('M'); choisirFormatVariante('L'); }); await p.waitForTimeout(150);
  await p.fill('#var-multi [data-fmtpx="L"]', '4000');
  await p.evaluate(() => saveVar()); await p.waitForTimeout(300);
  const ch = await p.evaluate(() => { const a = DB.articles.find(x => x.id === 22); return { nm: a.nm, vr: a.vr.map(v => [v.nm, Number(v.stk)]) }; });
  t(ch.nm === 'Chemise' && ch.vr.map(v => v[0]).join('|') === 'Chemise M|Chemise L', `« Chemise M » (la sienne) et « Chemise L » (${ch.vr.map(v => v.join(' : ')).join(', ')})`);
  t(ch.vr[0][1] === 6 && ch.vr[1][1] === 0, 'ses 6 chemises restent dans SA taille, rien ne se perd');

  // Les boissons gardent leurs contenances, le riz n'a rien.
  await fermer(p);
  const autres = await p.evaluate(() => {
    const r = {};
    for (const id of [1, 2]) { artCtx = DB.articles.find(a => a.id === id); _resetFormats(); ctxAV();
      r[id] = { t: document.getElementById('var-formats-t').textContent, vu: document.getElementById('var-formats-bloc').style.display };
      document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); }
    return r;
  });
  t(/BOUTEILLE/.test(autres[1].t) && autres[1].vu === 'block', 'la bière garde ses formats de bouteille');
  t(autres[2].vu === 'none', 'le riz n\'a ni taille ni format');
  t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

// ── 4) LA ROBE MISE DEPUIS L'ÉTAGÈRE : « 📏 TAILLES » DANS LA BARRE QUI SUIT ─
{
  const d = nouvelleBoutique({ articles: [], ventes: [] }); d.cfg.ouVend = 'enligne';
  const { ctx, p, errs } = await ouvrirCaisse(b, port, d);
  await p.evaluate(() => { etagereRayon('mode'); }); await p.waitForTimeout(300);
  await p.evaluate(() => { const art = _creerArticleRapide('Robe', 5000, { etagere: true, e: '👗', cat: _rayonCat('Robe') }); renderProd(DB.articles); _etagereApresAjout(art, 'Robe', 5000, null); });
  await p.waitForTimeout(300);
  // 24.96 — « l'écran est encombré » : sans commande, pas de « 🛵 0 » sur l'étagère.
  const pa = await p.evaluate(() => { majCote(); const bar = document.getElementById('cote-bar'); return { vu: !bar.hidden, txt: bar.textContent.trim() }; });
  t(!pa.vu, `un premier article, sans commande : aucune pastille 🛵 par-dessus les articles${pa.vu ? ' (« ' + pa.txt + ' »)' : ''}`);
  const sn = await p.evaluate(() => { const b2 = document.getElementById('etg-snack-b2'); return b2 && !b2.hidden ? b2.textContent : ''; });
  t(/Tailles/.test(sn), `après la robe : « ${sn} » à côté de « Changer le prix »`);
  await p.click('#etg-snack-b2'); await p.waitForTimeout(250);
  const ouv = await p.evaluate(() => ({ ov: document.getElementById('ov-addvar').classList.contains('show'), t: document.getElementById('var-formats-t').textContent }));
  t(ouv.ov && ouv.t === 'TAILLES', 'un toucher, et la feuille des tailles est ouverte');
  t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

await b.close(); s.close();
fin();
