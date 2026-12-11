// t435 — 25.05 : « LE COMMERÇANT DOIT CONNAÎTRE À L'ARRIVÉE QU'ON PEUT VENDRE
// EN GROS ET EN DÉTAIL PAR DÉFAUT » (le patron, 11/12, avec deux captures).
// Mesuré avant : la boutique remplie par l'étagère (« Tout mettre dans ma
// caisse », le chemin des boutiques neuves) ne voyait JAMAIS la question gros
// ou détail — elle n'était posée qu'au catalogue —, et la question disait
// « Tu vends surtout… », comme si l'un fermait l'autre.
// Ses captures montraient aussi : « 0.25 item » pour ¼ kg de farine, « Parle »
// en français sur une caisse en anglais, la pastille « hors ligne » posée sur
// la barre du panier, et « 500 F » sur le riz sans dire que c'est le kilo.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t435');
const { s, port } = await serveur();
const b = await chromium.launch();
const neuve = () => { const d = nouvelleBoutique(); d.articles = []; d.ventes = []; return d; };
const carte = p => p.evaluate(() => ({ vue: !!document.querySelector('#ov-facon.show'), txt: ((document.getElementById('ov-facon') || {}).innerText || '').replace(/\s+/g, ' ') }));
const bulle = p => p.evaluate(() => { const e = document.getElementById('demo-bulle'); return !!e && getComputedStyle(e).display !== 'none' ? e.textContent : ''; });

// ── 1. À l'arrivée, par l'étagère : la carte affirme, puis une seule question ──
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, neuve());
  await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); renderProd(DB.articles); window.__toasts.length = 0; etagereToutMettre(); });
  await p.waitForTimeout(4400);
  const c = await carte(p);
  t(c.vue, 'après « Tout mettre dans ma caisse », avant sa première vente : la carte gros et détail (avant : jamais sur ce chemin)');
  t(/vend au détail ET en gros/.test(c.txt) && /Les deux marchent déjà/.test(c.txt), `elle AFFIRME d'abord que les deux marchent (« ${c.txt.slice(0, 80)}… »)`);
  t(/Une touche sur un article vend d'abord/.test(c.txt) && /Au détail/.test(c.txt) && /En gros/.test(c.txt) && /L'autre reste à une touche/.test(c.txt),
    'puis la seule question qui reste : ce qu\'une touche vend d\'abord, l\'autre restant à une touche');
  t(!(await bulle(p)), 'la bulle « Touche un article » attend : un message à la fois');
  await p.locator('#fq-gros').click(); await p.waitForTimeout(900);
  const r = await p.evaluate(() => ({ facon: DB.cfg.facon, garde: JSON.parse(localStorage.getItem('myboutiq_v6')).cfg.facon, toasts: window.__toasts.filter(x => /Caisse en gros|Caisse au détail/.test(x)).length }));
  t(r.facon === 'gros' && r.garde === 'gros', 'une tape sur « En gros » : écrit, et gardé dans le téléphone');
  t(r.toasts === 0, 'pas de message en plus à l\'arrivée (la réponse se voit sur la caisse)');
  t(/Touche un article pour le vendre/.test(await bulle(p)), 'et la bulle « Touche un article pour le vendre » prend la suite');
  t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

// ── 2. Fermée sans répondre : la vente guidée continue, et la carte ne revient pas en boucle ──
{
  const { ctx, p } = await ouvrirCaisse(b, port, neuve());
  await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); renderProd(DB.articles); etagereToutMettre(); });
  await p.waitForTimeout(4400);
  t((await carte(p)).vue, '(nouvelle boutique) la carte est là');
  await p.locator('#ov-facon .bcl').click(); await p.waitForTimeout(900);
  t(!(await carte(p)).vue && /Touche un article/.test(await bulle(p)), '✕ : la carte se ferme et la bulle guide quand même sa première vente');
  t(await p.evaluate(() => !DB.cfg.facon), 'rien n\'est écrit à sa place : la question reviendra au catalogue');
  await ctx.close();
}

// ── 3. Pas pour une boutique qui a déjà répondu, ni pour le vendeur ──
{
  const d = neuve(); d.cfg.facon = 'detail';
  const { ctx, p } = await ouvrirCaisse(b, port, d);
  await p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); renderProd(DB.articles); etagereToutMettre(); });
  await p.waitForTimeout(4400);
  t(!(await carte(p)).vue && /Touche un article/.test(await bulle(p)), 'boutique qui a déjà répondu : directement la bulle, pas la carte');
  await ctx.close();
}
{
  const { ctx, p } = await ouvrirCaisse(b, port, nouvelleBoutique(), { vendeur: 'Ibrahim' });
  await p.evaluate(() => { DB.cfg.accueil = 1; try { demarrageVendre(true); } catch (e) {} });
  await p.waitForTimeout(800);
  t(!(await carte(p)).vue, 'le vendeur ne la voit pas : la façon de vendre est le choix du patron');
  await ctx.close();
}

// ── 4. Ses captures : ¼ kg de farine, « Parle » en anglais, la pastille hors ligne, le prix du kilo ──
{
  const d = nouvelleBoutique(); d.cfg.lang = 'en';
  d.articles.push(Object.assign({}, d.articles[1], { id: 8, nm: 'Farine', px: 600, pa: 500, um: 'kg', umSac: null, umCont: null, vr: [], consigne: 0 }));
  const { ctx, p, errs } = await ouvrirCaisse(b, port, d);
  await p.setViewportSize({ width: 412, height: 860 });
  // La langue s'applique comme à l'ouverture d'une caisse en anglais (même chemin que t384).
  await p.evaluate(() => { lang = 'en'; DB.cfg.lang = 'en'; appliquerLang(); renderProd(DB.articles); }); await p.waitForTimeout(400);
  t(await p.evaluate(() => document.getElementById('mic-pouce-t').textContent.trim()) === 'Speak', '« Parle » se dit « Speak » sur une caisse en anglais (avant : « Parle »)');
  const prix = await p.evaluate(() => { const c = document.getElementById('pc-8'); const o = c && c.querySelector('.ppr-ov'); return o ? o.textContent.replace(/\s+/g, ' ').trim() : ''; });
  t(/600/.test(prix) && /\/kg$/.test(prix), `la tuile dit le prix du KILO (« ${prix} »)`);
  // ¼ kg par le vrai chemin de la pesée (celui de la barre et de la feuille)
  await p.evaluate(() => { _qteArt = DB.articles.find(a => a.id === 8); _qteVar = null; ajouterQteMesure(0.25); });
  await p.waitForTimeout(400);
  const bar = await p.evaluate(() => ({ csb: document.getElementById('csb').textContent.trim(), cc: document.getElementById('cc').textContent.trim() }));
  t(bar.csb === '1 item' && bar.cc === '1', `¼ kg au panier : « ${bar.csb} », pastille « ${bar.cc} » (avant : « 0.25 item »)`);
  await p.evaluate(() => addPanier(DB.articles.find(a => a.id === 2))); await p.waitForTimeout(300);
  t(await p.evaluate(() => document.getElementById('csb').textContent.trim()) === '2 items', 'avec une pièce en plus : « 2 items »');
  // La pastille « hors ligne » réduite ne se pose plus sur la barre du panier
  const ch = await p.evaluate(() => {
    const cb = document.getElementById('conn-bar'); cb.style.display = 'flex'; cb.classList.add('mini');
    const a = cb.getBoundingClientRect(), f = document.getElementById('fcart').getBoundingClientRect();
    return { dessus: a.bottom <= f.top + 1, a: Math.round(a.bottom), f: Math.round(f.top) };
  });
  t(ch.dessus, `la pastille « hors ligne » monte au-dessus de la barre du panier (${ch.a} ≤ ${ch.f} px)`);
  t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

await b.close(); s.close();
fin();
