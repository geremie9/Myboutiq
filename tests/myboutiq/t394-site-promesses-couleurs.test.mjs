// t394 — 24.90 : LE SITE TIENT SES PROMESSES, ET SE LIT.
// Le patron, le 04/12 : « Occupe-toi de la mise à jour du site avec toutes
// les promesses, en faisant le diagnostic professionnel et architectural du
// site à 100 %, et revoir la couleur ».
//  1. « Sans abonnement… la caisse continue » était FAUX : trois jours après
//     l'échéance d'une formule payée, un verrou fermait toute la caisse. Une
//     formule qui finit retombe maintenant en Gratuit.
//  2. Ce que le site promet est vrai, et ce qui marche est dit (commandes à
//     livrer, vente en ligne, tailles) ; ce qui ne marche pas encore reste
//     « bientôt » ; MyBar et « gratuite pendant sa construction » sont partis.
//  3. Les couleurs : une palette (encre, ambre, vert), chaque texte au
//     contraste AA ; les boutons à 44 px ; le site se laisse zoomer, la
//     caisse non.
import fs from 'node:fs';
import path from 'node:path';
import { chromium, serveur, compteur, couperInternet, RACINE } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre } from './caisse.mjs';
const { t, fin } = compteur('t394');
const { s, port } = await serveur();
const b = await chromium.launch();
const html = fs.readFileSync(path.join(RACINE, 'index.html'), 'utf8');

// ── 1) UN ABONNEMENT FINI NE FERME PAS LA CAISSE ────────────────────────
{
  const { ctx, p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique());
  const r = await p.evaluate(() => {
    // 25.26 — tant que tout est offert, la caisse ne réclame rien : on se place après.
    ABO_PAYANT_DES = '2020-01-01'; ABO_FONDATEURS_AVANT = '2020-01-01'; ABO_FONDATEURS_JUSQU = '2020-06-01';
    const d = new Date(); d.setDate(d.getDate() - 20);
    const j = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    localStorage.setItem('myboutiq_abo', JSON.stringify({ code: DB.cfg.code, plan: 'pro', jusqu: j }));
    majEtatAbonnement();
    const ov = document.getElementById('ov-suspendu'), ban = document.getElementById('cai-abo');
    return { verrou: ov ? getComputedStyle(ov).display !== 'none' : false, bloque: etatAbonnement().bloque,
      bandeau: ban && ban.style.display !== 'none' ? document.getElementById('cai-abo-t').textContent : '' };
  });
  t(r.bloque && !r.verrou, 'formule Pro finie depuis 20 jours : la caisse reste ouverte (plus de verrou)');
  t(/continue en Gratuit/.test(r.bandeau), `et elle le dit : « ${r.bandeau} »`);
  const n0 = await p.evaluate(() => DB.ventes.length);
  await vendre(p, { lignes: [[2, 1]] });
  t(await p.evaluate(() => DB.ventes.length) === n0 + 1, 'il vend comme avant');
  // La suspension par l'exploitant, elle, ferme toujours.
  const sus = await p.evaluate(() => { _verrouSuspension(true, 'suspendue'); majEtatAbonnement();
    const ov = document.getElementById('ov-suspendu'); return getComputedStyle(ov).display !== 'none' && ov.dataset.motif === 'suspendue'; });
  t(sus, 'une boutique suspendue par l\'exploitant reste fermée (l\'abonnement ne la rouvre pas)');
  t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}

// ── 2) CE QUE LE SITE PROMET ────────────────────────────────────────────
const texte = id => ((html.match(new RegExp('id="' + id + '"[^>]*>([\\s\\S]*?)</(?:li|div)>')) || [])[1] || '').replace(/<[^>]+>/g, '');
t(/commandes à livrer/.test(texte('vp-l1')), 'le Gratuit dit les commandes à livrer (elles ne sont pas réservées au Pro)');
t(/Bientôt/.test(texte('vp-l2')) && /1 crédit = 1 message/.test(texte('vp-l2')), 'les crédits du Pro sont expliqués, et rattachés à ce qui vient « bientôt »');
t(/rien ne se ferme/.test(texte('vp-note')) && !/à la semaine bientôt/.test(texte('vp-note')), 'la note du prix dit ce que fait la caisse à la fin d\'un abonnement, sans promettre la semaine');
t(/id="v-enligne"/.test(html) && /Tu vends sur WhatsApp, Facebook/.test(html), 'le bloc « Tu vends sur WhatsApp, Facebook ? » montre la vente en ligne qui marche');
t(!/propre code\.'\}/.test(html) && /QUOI_DE_NEUF=\{\s*fr:\{titre:'Cette semaine',\s*texte:'Tu vends sur WhatsApp/.test(html), '« Cette semaine » parle de cette semaine');
const conseils = fs.readdirSync(path.join(RACINE, 'conseils')).filter(f => f.endsWith('.html')).map(f => fs.readFileSync(path.join(RACINE, 'conseils', f), 'utf8')).join('\n');
t(!/bar\.myboutiq|MyBar/.test(conseils) && !/gratuite pendant sa construction|encore en construction/.test(conseils), 'les guides ne renvoient plus vers MyBar ni vers « gratuite pendant sa construction »');

// ── 3) SE LIT : CONTRASTES, CIBLES, ZOOM ────────────────────────────────
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await couperInternet(p, port);
  await p.goto(`http://127.0.0.1:${port}/?site`); await p.waitForTimeout(1500);
  await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise(r => setTimeout(r, 50)); } });
  const r = await p.evaluate(() => {
    const lum = c => { const m = c.match(/[\d.]+/g); if (!m) return null; const v = m.slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return { L: .2126 * v[0] + .7152 * v[1] + .0722 * v[2], a: m[3] === undefined ? 1 : +m[3] }; };
    const fond = el => { for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage && cs.backgroundImage !== 'none') return null; const l = lum(cs.backgroundColor); if (l && l.a > .9) return l.L; } return 1; };
    const ko = [], petits = [];
    document.querySelectorAll('#s-landing *').forEach(el => {
      if (el.closest('.vt-tel2,.vt-tuile,.vt-gtuile,[aria-hidden="true"]')) return;   // le dessin du téléphone : une illustration
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return;
      const rc = el.getBoundingClientRect(); if (!rc.width || !rc.height) return;
      const txt = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join('').trim();
      if (txt && /[A-Za-zÀ-ÿ0-9]/.test(txt)) { const f = fond(el), c = lum(cs.color); if (f != null && c) { const ra = (Math.max(f, c.L) + .05) / (Math.min(f, c.L) + .05), fs = parseFloat(cs.fontSize), gros = fs >= 24 || (fs >= 18.66 && +cs.fontWeight >= 700); if (ra < (gros ? 3 : 4.5)) ko.push(txt.slice(0, 30) + ' ' + ra.toFixed(2)); } }
      if ((el.tagName === 'BUTTON' || el.tagName === 'A') && rc.height < 40) petits.push((el.innerText || '').trim().slice(0, 30) + ' ' + Math.round(rc.height));
    });
    return { ko, petits, zoom: document.querySelector('meta[name=viewport]').content };
  });
  t(r.ko.length === 0, `chaque texte du site au contraste AA (${r.ko.length ? r.ko.join(' · ') : 'aucun en dessous'})`);
  t(r.petits.length === 0, `chaque bouton et chaque lien fait au moins 40 px de haut (${r.petits.join(' · ') || 'tous'})`);
  t(!/user-scalable=no/.test(r.zoom), `le site se laisse zoomer (« ${r.zoom} »)`);
  await p.evaluate(() => goScreen('s-login')); await p.waitForTimeout(100);
  t(/user-scalable=no/.test(await p.evaluate(() => document.querySelector('meta[name=viewport]').content)), 'en quittant le site, le zoom se bloque à nouveau (la caisse ne zoome pas sur un double tap)');
  t(errs.length === 0, 'aucune erreur JavaScript sur le site' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await ctx.close();
}
const palette = (html.match(/#s-landing\{--ink:[^}]*\}/) || [''])[0];
t(/--vert:#0B7A45/.test(palette) && !/#D9F55B|#FF5FA2|#2F6BFF/.test(palette), 'la palette du site : plus de vert citron, de rose ni de bleu vif ; le vert passe au contraste');
t(!/#7B1F6E/.test(fs.readFileSync(path.join(RACINE, 'politique-confidentialite.html'), 'utf8')), 'la page de confidentialité prend les couleurs de la marque');

await b.close(); s.close();
fin();
