# Diagnostic du site myboutiq.online — 04/12/2026

**Périmètre** : la vitrine (`index.html`, en français et en anglais), les 14 guides (`conseils/`), la page d'invitation (`join.html`), la page de confidentialité, `sitemap.xml`, `robots.txt` et `vercel.json`.

**Méthode** : le site a tourné dans Chromium, sur téléphone (390 px) et sur ordinateur (1 366 px).
- Mesures automatiques : poids, contrastes de chaque texte, taille de chaque bouton et de chaque lien, titres, images sans description, erreurs.
- Chaque promesse du site a été lue, puis vérifiée dans le code.

Chaque point est classé :
- ✅ corrigé dans la 24.89 ;
- 🔶 recommandé ;
- ⚪ vérifié, rien à faire.

## 1. Les promesses

| Promesse | Ce que fait le code | Statut |
|---|---|---|
| « Sans abonnement, tu ne perds jamais tes ventes : la caisse continue » | **Faux.** Trois jours après la fin d'une formule payée, un verrou fermait toute la caisse. Ce verrou datait d'avant la formule gratuite. | ✅ La formule finie retombe en Gratuit ; un bandeau le dit pendant 30 jours. Seule la suspension par l'exploitant ferme encore. |
| Pro : « 300 crédits par mois » | Les crédits ne servent qu'à l'assistant et à la voix, encore « bientôt ». Le site ne le disait pas, l'écran Abonnement de la caisse oui. | ✅ Les crédits sont expliqués (1 crédit = 1 message ou 1 commande à la voix) et rattachés au « bientôt ». |
| « Paiement par Mobile Money ; à la semaine bientôt » | La formule à la semaine est coupée (`ABO_SEMAINE=false`), et la caisse ne l'affiche plus (24.40 : « ce qu'on ne vend pas ne s'affiche pas »). | ✅ Retiré. |
| Gratuit : « ventes, stock, dettes, clôture du soir, une boutique » | Exact. Les commandes à livrer (24.85) sont gratuites aussi, mais n'étaient pas dites. | ✅ Ajoutées. |
| « Cette semaine · … chaque vendeur a maintenant son propre code » | Exact, mais vieux de plusieurs versions. | ✅ Remplacé par la vente en ligne, les livraisons et les tailles. Ce texte est à changer **à chaque version** (`QUOI_DE_NEUF`). |
| Vente en ligne, livraisons, tailles (24.85, 24.87) | Elles marchent, mais le site n'en parlait pas. | ✅ Nouveau bloc « Tu vends sur WhatsApp, Facebook ? », et deux entrées dans le ruban défilant. |
| Assistant WhatsApp, voix | Pas encore ouverts. | ⚪ Restent « Bientôt », sans date. Aucune date n'est promise sur le site. |
| Guide « Application de caisse » : « gratuite pendant sa construction, la suite n'est pas décidée » | La suite est décidée depuis le 27/11. Ce texte était aussi dans les données structurées lues par Google (FAQ). | ✅ Réécrit : gratuit pour toujours pour la caisse, Pro à 3 000 F à partir du 1ᵉʳ mars 2027, rien ne se ferme à la fin d'un abonnement. |
| Guide « Consignes » : « MyBar est pensé pour le comptoir » | MyBar n'existe plus depuis la 24.86. | ✅ Renvoie vers « Boissons » dans MyBoutiQ. |
| Guide : « elle ne lit pas encore les codes-barres » | Exact : rien dans le code ne lit de code-barres. | ⚪ Honnête, à garder. |
| « 873 articles déjà prêts » | Ce nombre est compté dans le catalogue embarqué (commentaire 23.06). | ⚪ |
| « Fondateurs : boutique active avant le 31/12/2026, 3 mois de Pro offerts, puis 2 000 F/mois à vie » | `ABO_FONDATEURS_AVANT` vaut `2026-12-31` et `ABO_FONDATEURS_JUSQU` vaut `2027-06-01`. C'est cohérent avec le départ payant au 1ᵉʳ mars. | ⚪ |
| Grossiste « jusqu'à 3 boutiques » ; Gratuit « une boutique » | Le nombre de boutiques n'est pas limité dans la caisse. | ⚪ On donne plus que promis, ce n'est pas trompeur. À décider avant le 1ᵉʳ mars. |

## 2. Les couleurs

**Avant** : sur fond crème, le site mélangeait l'encre, l'ambre, un vert vif, du rose, du bleu, du violet, un vert citron (tout le fond de la section du prix) et un vert sapin (le bloc des bars). La page de confidentialité était violette (#7B1F6E), une couleur absente du reste de la marque.

**Après** : une palette de trois familles, chaque texte mesuré au contraste.

| Famille | Couleurs | Rôle |
|---|---|---|
| **Encre** | #1B0D45 ; violet #6A4BE8 et indigo #4A35C8 pour les accents | Titres, boutons principaux, bloc des bars |
| **Ambre** | #FFB020 pour les fonds ; #B86A00 pour le mot « BoutiQ » ; #9A5B00 pour le petit texte ; brique #C2410C à la place du rose | Accent, prix, bouton des bars |
| **Vert** | #0B7A45 | Seulement l'action : « Encaisser », les coches |
| Fond | Crème #FFFDF8 ; crème chaude #FFF1D6 | Remplace le vert citron du prix |

Les couleurs d'Orange Money et de MTN gardent celles de leurs marques. La même palette est passée dans `conseils/commun/guides.css` et dans la page de confidentialité.

**Contrastes mesurés** (il faut au moins 4,5 pour du texte normal, 3 pour du gros texte) :

| Élément | Avant | Après |
|---|---|---|
| Texte blanc des boutons verts | 2,35 | 5,41 |
| « BoutiQ » | 2,65 | 4,05 (gros texte) |
| Note grise | 3,39 | 5,30 |
| Badge « vendeur » | 2,83 | 5,18 |
| « Cette semaine » | 3,47 | 4,98 |

Tout le texte du site passe maintenant le niveau AA. La seule exception est une étiquette de 7,5 px **dans le dessin** du téléphone, qui est une illustration et pas un texte à lire. Le banc `t392` le vérifie à chaque version.

## 3. Accessibilité et confort

- ✅ **Zoom** : `user-scalable=no` interdisait de zoomer sur tout le site. Le site se laisse maintenant zoomer ; la caisse garde son blocage, pour qu'un double tap sur une tuile vende au lieu d'agrandir l'écran.
- ✅ **Cibles tactiles** : les boutons du menu faisaient 36 px, il en faut 44. Les liens du pied de page faisaient 15 px de haut. Tout est désormais à 44 px.
- ✅ **Petits textes** : les libellés des chiffres passent de 11,5 à 13 px.
- ✅ **Titres** : les sections Prix, « Qui l'a faite », Bars et « En ligne » n'avaient pas de titre reconnu. Elles sont maintenant annoncées comme titres (`role="heading"`), sans changer leur apparence.
- ⚪ Aucune image sans description, aucun bouton sans nom, aucune erreur JavaScript, en français comme en anglais.

## 4. Vitesse et architecture — le vrai sujet

| Mesure | Valeur |
|---|---|
| Ce que télécharge un visiteur du site | `index.html` : **3,0 Mo** brut, **960 Ko** compressé |
| Bibliothèque Supabase | 54 Ko compressés |
| Catalogue | 21 Ko compressés |
| Part de la page utile au site (vitrine, CSS, script et anglais de la vitrine) | environ **3 %** (≈ 100 Ko sur 3 Mo) |
| Temps en 3G camerounaise (environ 1 Mbit/s réel) | environ **8 à 10 s** avant que la page soit complète |

Le premier écran apparaît plus tôt, car la vitrine est au début du fichier : ce choix a été fait en 23.06.

**Pourquoi c'est ainsi** : le site, l'inscription, la caisse et l'administration sont **un seul fichier**. C'est ce qui permet à la caisse de marcher hors ligne avec une seule mise en cache, et c'est un bon choix pour la caisse. Mais chaque visiteur qui arrive de Google paie toute la caisse pour lire une page.

🔶 **Recommandation n° 1 (la plus rentable) : une page de site légère, séparée.**
- Un `site.html` d'environ 100 Ko brut (la vitrine telle qu'elle est aujourd'hui), sans la caisse, servi sur `/` aux visiteurs venus de Google ou d'un lien.
- Les habitués (ceux qui ont `myboutiq_v6` ou le marqueur `mb_deja`) continuent d'arriver directement sur `/index.html`. La règle de routage de `vercel.json` le permet. L'icône installée vise déjà `/index.html`.
- Gain attendu : un premier chargement **plus de 20 fois plus léger** pour un nouveau visiteur (une trentaine de Ko compressés au lieu de 960), et un meilleur classement Google (vitesse mobile).
- Risques à couvrir par le banc : le visiteur qui tape l'adresse pour retrouver sa caisse (règle actuelle, banc `t156`), le lien `?site`, et l'anglais.
- C'est un chantier d'une journée, avec banc. **Je le propose plutôt que de le faire en silence**, parce qu'il touche la porte d'entrée de tout le monde.

🔶 **Recommandation n° 2** : ne charger la bibliothèque Supabase que quand le visiteur ouvre la caisse, et pas sur le site. C'est 54 Ko de moins. Elle devient inutile si la recommandation n° 1 est faite.

⚪ **Les points solides** :
- les en-têtes de sécurité (24.83, banc `t387`) ;
- `robots.txt` (Google bienvenu, aspirateurs et IA refusés) ;
- le `sitemap.xml`, avec les dates de mise à jour rafraîchies pour les pages modifiées ;
- la balise canonique, l'image de partage WhatsApp et Facebook en adresse absolue ;
- les données structurées `SoftwareApplication`, complétées (livraisons, tailles) ;
- les guides légers (environ 23 Ko chacun).

## 5. Ce qui reste à décider

1. **La page de site légère** (§4). C'est le plus gros gain restant.
2. **Le nombre de boutiques** de la formule Gratuit et de Grossiste n'est pas limité dans la caisse. À trancher avant le 1ᵉʳ mars 2027.
3. **« Cette semaine »** : le mettre à jour à chaque version publiée. Il est dans `QUOI_DE_NEUF`.
