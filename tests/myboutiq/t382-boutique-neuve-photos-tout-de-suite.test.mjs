// t382 — BOUTIQUE NEUVE : LES PHOTOS SONT LÀ TOUT DE SUITE, UN MESSAGE À LA FOIS (24.74).
// Le patron, le 30/11/2026 : « quand je crée une nouvelle boutique, il n'y a
// pas de photo sur les articles, ça vient petit à petit, pourquoi ? Il faut
// plus de fluidité et de dynamisme quand un nouvel utilisateur arrive ».
// Mesuré avant : étagère « Tu vends quoi ? » 0 photo sur 23 tuiles, « Tout
// mettre dans ma caisse » 0 article sur 22 avec sa photo — alors que 21 ont
// leur vraie photo livrée avec l'app (photos-off). Elle n'était posée qu'à la
// réouverture suivante. Et après « Tout mettre », la bulle du guide arrivait
// à 0,9 s par-dessus la barre « 22 articles dans ta caisse ».
// Le banc n'a aucun réseau : tout ce qui est vérifié ici marche hors ligne.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre } from './caisse.mjs';
const { t, fin } = compteur('t382');
const { s, port } = await serveur();
const b = await chromium.launch();
const neuve = () => { const d = nouvelleBoutique(); d.articles = []; d.ventes = []; return d; };
const etat = p => p.evaluate(() => ({
  snack: !!(document.getElementById('etg-snack') || { classList: { contains: () => false } }).classList.contains('on'),
  bulle: (() => { const e = document.getElementById('demo-bulle'); return !!e && e.style.display !== 'none' && getComputedStyle(e).display !== 'none'; })(),
}));

// ── 1. L'étagère d'une boutique neuve montre ses photos, sans réseau ──
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, neuve());
  await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); renderProd(DB.articles); });
  await p.waitForTimeout(600);
  const e = await p.evaluate(() => {
    const tu = [...document.querySelectorAll('#pgrid .pcard.etg')].map(x => ({ nm: (x.querySelector('.pnm-ov') || {}).textContent || '', img: (x.querySelector('img') || {}).getAttribute ? x.querySelector('img').getAttribute('src') : '' }));
    return { n: tu.length, avec: tu.filter(x => x.img).length, riz: (tu.find(x => x.nm === 'Riz') || {}).img || '', manif: !!(_photoManif && _photoManif._cert && Object.keys(_photoManif._cert).length) };
  });
  t(!e.manif, 'aucune photo certifiée chargée (pas de réseau) : seules les photos livrées avec l\'app peuvent répondre');
  t(e.n >= 20 && e.avec >= 20, `étagère « Tu vends quoi ? » : ${e.avec} tuiles sur ${e.n} montrent leur vraie photo (avant : 0)`);
  t(/^\/photos-off\/commun-riz\.jpg$/.test(e.riz), `le riz montre la photo du riz livrée avec l'app (${e.riz})`);
  // Les photos arrivent vraiment (servies par l'app, pas par le serveur Supabase)
  const charge = await p.evaluate(async () => {
    const imgs = [...document.querySelectorAll('#pgrid .pcard.etg img')].slice(0, 6);
    await Promise.all(imgs.map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 4000); })));
    return imgs.filter(i => i.naturalWidth > 1).length;
  });
  t(charge === 6, `les 6 premières photos se chargent pour de vrai (${charge}/6)`);

  // ── 2. « Tout mettre dans ma caisse » : les articles naissent avec leur photo ──
  await p.evaluate(() => etagereToutMettre());
  await p.waitForTimeout(300);
  const a = await p.evaluate(() => ({ n: DB.articles.length, img: DB.articles.filter(x => x.img).length, cat: DB.articles.filter(x => x.img && x._imgCat).length,
    tuiles: document.querySelectorAll('#pgrid .pcard:not(.etg) img').length, riz: (DB.articles.find(x => x.nm === 'Riz') || {}).img }));
  t(a.n >= 20 && a.img >= 20 && a.img === a.cat, `${a.img} articles sur ${a.n} entrent dans la caisse avec leur photo (avant : 0, à la réouverture suivante)`);
  t(a.tuiles >= 20, `la caisse les montre aussitôt : ${a.tuiles} tuiles avec photo`);
  t(a.riz === '/photos-off/commun-riz.jpg', 'la photo vient du catalogue (marquée telle) : une certifiée pourra la remplacer, jamais la sienne');

  // ── 3. Un message à la fois : la barre, puis la bulle ──
  let m = await etat(p);
  t(m.snack && !m.bulle, `juste après : « N articles dans ta caisse » seule, sans la bulle par-dessus (barre ${m.snack}, bulle ${m.bulle})`);
  await p.waitForTimeout(4300);
  // 25.05 — à l'arrivée, avant la bulle : « Ta caisse vend au détail ET en gros » (t435).
  t(await p.evaluate(() => !!document.querySelector('#ov-facon.show')), '3,8 s plus tard : la barre se retire, « Ta caisse vend au détail ET en gros » vient d\'abord (25.05)');
  await p.evaluate(() => document.getElementById('fq-det').click()); await p.waitForTimeout(900);
  m = await etat(p);
  t(!m.snack && m.bulle, `3,8 s plus tard : la barre s'est retirée et la bulle « Touche un article pour le vendre » prend la suite (barre ${m.snack}, bulle ${m.bulle})`);

  // ── 3 bis. 24.75 — l'accueil : ses photos et « Touche un article », rien d'autre ──
  // « Oui » du patron (30/11) : le bandeau « 22 prix proposés — Vérifier » et le
  // « 📦 ? » sur chaque tuile attendent sa première vente.
  const vu = () => p.evaluate(() => ({ ban: getComputedStyle(document.getElementById('prix-verif-b')).display !== 'none',
    pq: document.querySelectorAll('#pgrid .pbas .pq').length, crayon: document.querySelectorAll('#pgrid .pcard .pedit').length,
    sugg: _lignesPrixProposes().length, marque: (DB.cfg || {}).accueil }));
  let a1 = await vu();
  t(a1.sugg >= 20 && !a1.ban, `avant sa première vente : pas de bandeau « ${a1.sugg} prix proposés » (avant : affiché)`);
  t(a1.pq === 0, `ni « 📦 ? » sur les tuiles (${a1.pq} ; avant : un sur chaque tuile)`);
  t(a1.crayon >= 20, `le crayon ✎ reste sur chaque tuile pour changer un prix (${a1.crayon})`);
  // La marque est enregistrée avec la boutique : rouvrir l'app ne refait pas parler le bandeau.
  const enr = await p.evaluate(() => { try { return JSON.parse(localStorage.getItem('myboutiq_v6')).cfg.accueil; } catch (e) { return 'err'; } });
  t(a1.marque === 1 && enr === 1, `la marque « accueil » est enregistrée avec la boutique (${enr}) : rouvrir l'app reste calme`);
  // 24.77 — au panier, pendant sa première vente : un seul bouton, « Encaisser »
  const idSucre = await p.evaluate(() => DB.articles.find(x => x.nm === 'Sucre').id);
  const idLait = await p.evaluate(() => DB.articles.find(x => x.nm === 'Lait').id);
  await p.click('#pc-' + idLait); await p.waitForTimeout(400);
  const bil = await p.evaluate(() => ({ n: Object.keys(panier).length, bil: document.getElementById('fbil').classList.contains('show'), nb: document.querySelectorAll('#fbil button').length }));
  t(bil.n === 1 && !bil.bil && bil.nb === 0, `sa 1re vente au panier : aucun billet ni bouton ne flotte au-dessus de « Encaisser » (${bil.nb} boutons ; avant : 1 000 · 2 000 · 5 000)`);
  await p.evaluate(() => viderPanier());
  // Sa première vente, par la vraie caisse : le bandeau revient en le félicitant, pas encore les « 📦 ? ».
  await vendre(p, { lignes: [[idSucre, 1]] });
  await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); renderProd(DB.articles); });
  const a2 = await vu();
  const txt2 = await p.evaluate(() => document.getElementById('prix-verif-b').textContent);
  const nv = await p.evaluate(() => DB.ventes.filter(v => !v.annulee).length);
  t(nv === 1 && a2.ban && /Bravo, ta 1re vente/.test(txt2) && /Vérifier/.test(txt2), `après sa 1re vente : « ${txt2.trim()} »`);
  t(a2.pq === 0 && a2.marque === 1, `les « 📦 ? » attendent encore (${a2.pq} ; 24.75 : les 22 d'un coup)`);
  const bil2 = await p.evaluate(() => { addPanier(DB.articles.find(x => x.nm === 'Riz'), 0); _barreMaj(1, 600); const r = document.getElementById('fbil').classList.contains('show'); viderPanier(); return r; });
  t(bil2, 'dès sa 1re vente faite, les billets de la barre reviennent');
  await vendre(p, { lignes: [[idSucre, 1]] }); await vendre(p, { lignes: [[idSucre, 1]] });
  await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); renderProd(DB.articles); });
  const a3 = await vu();
  const txt3 = await p.evaluate(() => document.getElementById('prix-verif-b').textContent);
  t(a3.pq >= 20 && a3.marque === undefined && /prix proposés/.test(txt3), `à sa 3e vente : les « 📦 ? » reviennent (${a3.pq}) et le bandeau redevient « ${txt3.trim()} », la marque est tombée`);
  t(!errs.length, `aucune erreur JavaScript (${errs.slice(0, 2).join(' / ')})`);
  await ctx.close();
}

// ── 4. Il a déjà touché un article : pas de bulle, il a compris ──
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, neuve());
  await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); renderProd(DB.articles); etagereToutMettre(); });
  await p.waitForTimeout(800);
  await p.evaluate(() => { const a = DB.articles.find(x => x.nm === 'Sucre'); addPanier(a, null); });
  await p.waitForTimeout(3800);
  const m = await etat(p);
  t(!m.bulle, 'il a touché « Sucre » avant la bulle : elle ne vient pas lui expliquer ce qu\'il fait déjà');
  t(!errs.length, `aucune erreur JavaScript (${errs.slice(0, 2).join(' / ')})`);
  await ctx.close();
}
await b.close(); s.close();
fin();
