// t452 — UNE PHOTO POUR LES ARTICLES DE CHAQUE MÉTIER (25.24).
// Mesuré avec 204 commerçants simulés de 51 métiers : 281 articles tapés, 66
// seulement avaient une photo. La boulangère, le quincaillier, la coiffeuse, le
// poissonnier ne voyaient que des dessins, alors que beaucoup ne lisent pas.
// ⚠️ Une photo FAUSSE est pire qu'un dessin : ce banc garde surtout les pièges
// trouvés en relisant les 1 241 noms du catalogue un à un.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
import { METIERS } from './simulation/metiers.mjs';
import fs from 'node:fs';
const { t, fin } = compteur('t452');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique(); d.cfg.facon = 'detail';
d.articles.push({ id: 60, nm: 'Tomates', e: '🍅', cat: 'Alimentation', px: 500, pa: 300, stk0: 20, al: 0, vd: 0 });
d.articles.push({ id: 61, nm: 'Ciment', e: '🧱', cat: 'Quincaillerie', px: 5200, pa: 4700, stk0: 20, al: 0, vd: 0 });
d.articles.push({ id: 62, nm: 'Tomates', e: '🍅', cat: 'Alimentation', px: 500, pa: 300, stk0: 20, al: 0, vd: 0, img: 'data:image/png;base64,iVBORw0KGgo=' });
const { ctx, p, errs } = await ouvrirCaisse(b, port, d);
await p.waitForTimeout(400);
const photos = n => p.evaluate(n => n.map(x => (_photoOff(x) || '').split('/').pop().replace('.jpg', '')), n);

const noms = METIERS.flatMap(m => m.arts.map(a => ({ m: m.id, nm: a.nm })));
const ph = await photos(noms.map(x => x.nm));
const avec = ph.filter(Boolean).length;
t(avec >= 220, `${avec} des ${noms.length} articles des ${METIERS.length} métiers ont leur photo (66 avant)`);
const metiers = {}; noms.forEach((x, i) => { (metiers[x.m] = metiers[x.m] || []).push(ph[i]); });
const vides = Object.keys(metiers).filter(k => !metiers[k].some(Boolean));
t(vides.length === 0, `aucun métier sans une seule photo` + (vides.length ? ' : ' + vides.join(', ') : ''));

const bon = { 'Tomates': 'tomate', 'tomates fraîches': 'tomate', 'Œufs': 'oeufs', 'Oeuf': 'oeufs', 'Ciment': 'ciment', 'Sac de ciment': 'ciment', 'Ciment (sac 50 kg)': 'ciment',
  'Pommes de terre': 'pomme-de-terre', 'Potatoes': 'pomme-de-terre', 'Poulet du village': 'poulet-vivant', 'Rouge à lèvres': 'rouge-a-levres', 'Fil à coudre': 'fil-a-coudre',
  'Fer de 10': 'fer-beton', 'Chaise location': 'chaise-plastique', 'Vidange': 'huile-moteur', 'Bougie moto': 'bougie-moto', 'Haricots blancs': 'haricot-blanc',
  'Huile bidon 20 L': 'huile', 'Riz parfumé 25 kg': 'riz', 'Sucre carton': 'sucre', 'Tongs': 'sandales', 'Gâteau au yaourt': 'gateau', 'Onions': 'oignon' };
const r1 = await photos(Object.keys(bon));
const rate = Object.keys(bon).filter((k, i) => r1[i] !== 'commun-' + bon[k]).map(k => k + '→' + (r1[Object.keys(bon).indexOf(k)] || '∅'));
t(rate.length === 0, `le bon objet, au pluriel, avec la quantité, en anglais` + (rate.length ? ' — ratés : ' + rate.join(', ') : ''));

// Les pièges. « Tomate » seule est la boîte ; « 425 g » dit une boîte de conserve.
const piege = ['Ceinture de sécurité', 'Tomate', 'Boîte de tomate', 'Maquereau 425 g', 'Chemise cartonnée', 'À bois', 'de bœuf', 'à ongles', 'Sachet', 'Sachet 70 g', 'En sachet',
  'Table de mixage', 'Livre de caisse', 'Orange Money', 'Chaîne', 'Fil', 'Prise de sang', 'Gants de boxe', 'Bague de serrage', 'Sable', ''];
const r2 = await photos(piege);
const faux = piege.filter((k, i) => /^commun-/.test(r2[i])).map(k => k + '→' + r2[piege.indexOf(k)]);
t(faux.length === 0, `un nom qui ressemble ne prend pas la photo (Ceinture de sécurité, Tomate, Maquereau 425 g, Chemise cartonnée…)` + (faux.length ? ' — prises : ' + faux.join(', ') : ''));
const fil = (await photos(['Fil 2,5 mm', 'Fil 1.5 mm']));
t(fil.every(x => x !== 'commun-fil-a-coudre'), `« Fil 2,5 mm » n'est pas une bobine à coudre (${fil.map(x => x || 'son dessin').join(', ')})`);
const marques = await photos(['Savon Azur', 'Téléphone Tecno', 'Mèche Darling', 'Écran iPhone', 'Whisky JB', 'Top ananas 60 cl', 'Whisky Jameson', 'Café soluble']);
t(marques.slice(0, 5).every(x => !x) && marques[5] === 'top-ananas-1l' && marques[6] === 'whisky-jameson' && marques[7] === 'nescafe-classic', `la marque passe devant, et une marque inconnue garde son dessin (${marques.map(x => x || '∅').join(', ')})`);

// Chaque photo : 600×600, légère, avec son auteur et sa licence.
const obj = [...new Set(await p.evaluate(() => _PHOTOS_OFF.filter(x => x[2] === 'objet').map(x => x[0])))];
const lic = fs.readFileSync(new URL('../../photos-off/LICENCE.txt', import.meta.url), 'utf8');
const im = await p.evaluate(async L => { const r = []; for (const f of L) { const i = new Image(); i.src = '/photos-off/' + f + '.jpg'; await new Promise(z => { i.onload = z; i.onerror = z; setTimeout(z, 3000); }); if (i.naturalWidth !== 600 || i.naturalHeight !== 600) r.push(f); } return r; }, obj);
t(im.length === 0, `${obj.length} photos d'objets en 600×600` + (im.length ? ' — sauf ' + im.join(', ') : ''));
const lourd = obj.filter(f => fs.statSync(new URL('../../photos-off/' + f + '.jpg', import.meta.url)).size > 120 * 1024);
t(lourd.length === 0, `aucune ne dépasse 120 Ko (réseau lent)` + (lourd.length ? ' : ' + lourd.join(', ') : ''));
const lignes = lic.split('\n');
const sans = obj.filter(f => { const l = lignes.filter(x => x.startsWith(f + '.jpg — ')); return l.length !== 1 || !/ — Wikimedia Commons, « .+ », .+, (CC0|Public domain|CC BY(-SA)? \d\.\d( \w+)?) — https:\/\/commons\.wikimedia\.org\/wiki\/File:\S+$/.test(l[0]); });
t(sans.length === 0, `chacune a une seule ligne avec titre, auteur, licence libre et page d'origine` + (sans.length ? ' — sauf ' + sans.join(', ') : ''));

// Dans la boutique : la photo vient toute seule ; celle du commerçant reste la sienne.
const tu = await p.evaluate(() => { appliquerPhotosCatalogue(DB.articles); renderProd(DB.articles);
  const g = id => String((DB.articles.find(x => x.id === id) || {}).img || ''); const i = document.querySelector('#pc-60 img');
  return { t: g(60), c: g(61), sienne: g(62).slice(0, 15), tuile: i ? i.getAttribute('src') : '' }; });
t(tu.t === '/photos-off/commun-tomate.jpg' && tu.c === '/photos-off/commun-ciment.jpg' && tu.tuile === tu.t, `à la caisse, « Tomates » et « Ciment » ont leur photo sans aucun geste (${tu.tuile})`);
t(tu.sienne === 'data:image/png;', `la photo prise par le commerçant n'est pas remplacée (${tu.sienne})`);
const vr = await p.evaluate(() => { const l = [{ id: 80, nm: 'Polo', vr: [{ id: 81, nm: 'Orange' }, { id: 82, nm: 'Rouge' }] }, { id: 83, nm: 'Jus Top', vr: [{ id: 84, nm: 'Ananas' }] }];
  appliquerPhotosCatalogue(l); return [l[0].vr[0].img || '', l[1].vr[0].img || '']; });
t(vr[0] === '' && vr[1] === '/photos-off/top-ananas-1l.jpg', `une couleur n'est pas un fruit : Polo « Orange » garde son dessin, Jus Top « Ananas » a sa vraie bouteille (${vr[0] || 'son dessin'}, ${vr[1]})`);
t(errs.length === 0, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();
fin();
