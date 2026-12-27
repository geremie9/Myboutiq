// t465 — 25.39 : LA VITRINE EN UNE TOUCHE, ET LES FAMILLES EN FENÊTRE.
// Le patron, 27/12 : « La vitrine prend trop d'espace, il faut que le client
// arrive à mettre dans son panier avec une touche comme au comptoir, les
// familles à la caisse doivent être sur fenêtre par défaut ».
import { readFileSync } from 'node:fs';
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t465');
const html = readFileSync(new URL('../../boutique.html', import.meta.url), 'utf8');
t(/minmax\(102px,1fr\)/.test(html), 'la grille de la vitrine met trois cartes par ligne sur un téléphone');
t(/ajouter\(cle\(i,nv===1\?0:null\),1\)/.test(html) && !/if\(!b\)return;\s*var p=panier/.test(html), 'toucher la carte ajoute un article, sans chercher le petit +');
t(/hasAttribute\('data-s'\)\)\{ajouter\(cle\(i,/.test(html), 'toucher une sorte (riz étuvé, huile Mayor) la met au panier d\'une touche');
t(/Vous avez choisi : /.test(html) && /id="v-dit"/.test(html), 'chaque touche dit au client « Vous avez choisi : … »');
t(!/T\('dès '/.test(html), 'plus de « dès » : « à partir de », plus clair');
const { s, port } = await serveur();
const b = await chromium.launch();
const d = nouvelleBoutique(); delete d.cfg.varStyle;
const { ctx, p, errs } = await ouvrirCaisse(b, port, d, { tactile: true });
const r = await p.evaluate(() => { const a = _styleVar(); DB.cfg.varStyle = 'tuile'; const c = _styleVar(); return { a, c }; });
t(r.a === 'carre', `sans choix, les familles sont en Fenêtre (${r.a})`);
t(r.c === 'tuile', 'un choix déjà fait reste le sien');
t(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await ctx.close(); await b.close(); s.close();

t(!/class="pl"/.test(html) && !/class="sortes"/.test(html), 'plus de petits signes sur les cases : ni « + », ni boutons de sortes');
t(/function ouvrirSortes/.test(html) && /function ouvrirPanier/.test(html), 'plusieurs sortes : une fenêtre comme à la caisse ; le panier s\'ouvre en grand');
fin();
