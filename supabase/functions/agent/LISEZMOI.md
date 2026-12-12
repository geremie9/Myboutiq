# agent — MyVendeur, le vendeur WhatsApp de MyBoutiQ

**Le nom** (le patron, 02/12/2026) : **MyVendeur**, de la famille MyBoutiQ / MyBar. Dans l'app, le bouton dit « Mon vendeur WhatsApp ». Face aux clients, le vendeur parle au nom de la boutique (et sous le prénom choisi par le commerçant) ; MyBoutiQ ne signe que le reçu et la page de paiement. Avant de l'afficher publiquement : vérifier la marque à l'OAPI et le nom de domaine.

Chantier ouvert le 02/12/2026. **En production depuis le 04/12/2026** : la fonction `agent` (actions etat, essai, offres, propositions, traiter) et ses tables (`base-de-donnees/2026-12-04-agent-myvendeur.sql`). **Sans clé Anthropic, elle répond « fermé » : aucune dépense possible.** Depuis le 05/12/2026 (version 2 de la fonction, avec `notifier` v2) : la porte WhatsApp, `patron.js` et les alertes push sont en ligne, mais fermées tant que les secrets Meta (`WA_JETON_VERIF`, `WA_SECRET_APP`, `WA_JETON`) ne sont pas posés — vérifié : la vérification Meta répond 403, l'alerte sans secret 401. La purge de nuit (`agent_purger`, 01:43 UTC) tourne en production. Dossier Meta : `DOSSIER-META.md`.

**Gratuit, mais susceptible de changer** (le patron, 04/12) : la règle est en base, une ligne. Pour passer au payant un jour : `update agent_reglages set payant_des = 'AAAA-MM-JJ'`. Même gratuit : 300 réponses et 60 images par boutique et par jour. Pour allumer une boutique du pilote : `insert into agent_boutiques (code, note) values ('…', 'pilote')`. Pour la clé : Secret `AGENT_CLE_ANTHROPIC` dans Supabase (jamais dans le chat ni le dépôt).

| Fichier | Rôle |
|---|---|
| `cerveau.js` | La boucle de conversation : consigne, catalogue en cache, 6 outils stricts, choix Haiku/Sonnet, garde-fous dans le code. Sans dépendance : le client Claude est injecté. |
| `patron.js` | MyBoutiQ sur WhatsApp, côté patron (04/12/2026) : lecture seule, depuis le numéro du patron uniquement. Les chiffres viennent de `DB.resume`, calculé par l'app (`_resumeDuJour`, 24.86) avec les fonctions de la clôture et de Rapports : le chiffre de WhatsApp est celui de l'app, avec son heure. |
| `demo.js` | Le lien public : la boutique d'exemple, le nom dans 21 langues, les rappels et refus écrits par le code. |
| `offres.js` | « Apprendre les offres » : une photo du cahier de prix ou une dictée deviennent une liste nom / prix / sortes, revérifiée et à valider par le commerçant. |

## Les garde-fous, tous dans le code

- **Prix plancher.** Il vaut le plus haut de trois valeurs : prix affiché − `cfg.agent.remiseMax` % (10 % par défaut), prix d'achat, `pxMin` de l'article. Le modèle ne le voit jamais. `negocier` répond « accepté » ou fait une contre-offre, et `creer_commande` refuse tout prix sous l'affiché qui n'a pas été accordé dans la même conversation.
- **Dette.** `voir_credit_client` ne prend aucun numéro : il répond pour le numéro WhatsApp de celui qui écrit, et personne d'autre.
- **Refus, réponse coupée, panne, boucle de plus de 6 appels** : le client reçoit un message poli et le commerçant est prévenu (`passer_la_main`).
- **Patron aux commandes** (`conv.patron`) : l'agent se tait, sans aucun appel au modèle.
- **Historique en ajout seul.** On n'efface jamais rien : c'est ce qui garde le cache et les blocs de réflexion des modèles 5.5. Les consignes de l'opérateur (article épuisé, patron revenu) arrivent comme messages `system` après le message du client.

## Bancs

- `node tests/myboutiq/run.mjs t386` : faux Claude piloté par scénario + faux WhatsApp (`tests/myboutiq/agent/`). Ce banc est gratuit et tourne avec les autres.
- `outils/agent-banc/evaluer.mjs` : les vraies questions de `tests/myboutiq/agent/questions.json`, posées au **vrai** Claude et notées par du code. **C'est payant** : il faut la clé et l'accord du patron. Aucune version de l'assistant ne part sans ce banc.

## Coexistence (le patron, 02/12/2026 : « la coexistence est possible »)

Le commerçant garde son numéro et son app WhatsApp Business, et l'API se branche sur le même numéro. Ce n'est pas encore essayé sur un vrai numéro camerounais : à faire au pilote de février.
- **Branchement** : Embedded Signup de Meta (version 4 ; la v2 est retirée depuis le 15/10/2026), puis un QR code scanné depuis l'app WhatsApp Business. Meta envoie aussi le lien du QR par WhatsApp au même numéro, pratique quand tout se fait sur un seul téléphone. **Ne jamais désinscrire le numéro de l'app** : la coexistence en a besoin.
- **Historique** : jusqu'à 6 mois repris, si le commerçant accepte. Il servira à proposer au patron des prix, des réponses et des clients fidèles déjà vus, toujours à valider par lui.
- **Échos** : les messages que le patron envoie depuis son app reviennent à l'API (à reconfirmer sur la doc). Dès que le patron répond lui-même, l'agent passe en `conv.patron` et se tait, sans bouton.
- **Limites** : les listes de diffusion se coupent (prévenir le commerçant avant de brancher), les groupes ne sont pas repris, et l'agent de Meta ne tourne sans doute pas en même temps que le nôtre sur le même numéro.
- **Groupes** : l'agent ne répond pas dans les groupes existants. La Groups API de Meta ne gère que les groupes qu'elle crée elle-même, 8 participants au plus, et ne sert pas aux groupes de clients.

## Chaque vente fait la pub (le patron, 03/12/2026)

Le reçu signé porte une ligne d'invitation : « 🤖 Toi aussi, un vendeur WhatsApp qui travaille la nuit : myboutiq.online/?site&p=CODE ».
- `CODE` = `cfg.agent.invite` : 5 à 10 majuscules ou chiffres, **tiré au hasard par l'app**, sans aucun lien avec le code boutique. Sans code valable, le lien part sans `p`.
- ⚠️ Jamais `cfg.code` ni `cfg.parrainCode`. Ce dernier (`getParrainCode`, index.html) recopie les 5 premiers caractères du code boutique, et « Programme parrainage » envoie même le code boutique en entier dans le message partagé. Un reçu part chez tous les clients, alors que le code boutique sert à entrer dans la boutique (il reste le PIN, mais on ne donne pas la moitié de la clé).
- Fait dans l'app : le code est `cfg.invite` (24.84, `getInviteCode`). Depuis la 24.94, `?p=` est lu au premier passage (`_noterParrain`, `localStorage.mb_parrain`, 90 jours, le premier parrain gagne) et gravé à la création de la boutique dans `cfg.origine.par` (banc t400).
- Reste (serveur, quand MyVendeur devient payant) : créditer 200 réponses au parrain et au filleul. La boutique du parrain se retrouve par `data->cfg->>invite`, le filleul par `data->cfg->origine->>par`. Une fonction SQL de nuit, jouée d'abord sur la base d'essai ; une seule fois par filleul, et pas pour une boutique qui se parraine elle-même.

## Missions, recharge, images (03-04/12/2026)

- `cfg.agent.missions` : repondre, commandes, rdv, relances, promos, bilan (par défaut : repondre, commandes, bilan). Sans « commandes », pas d'outil de commande.
- La recharge se compte en réponses : réponse 1, image 1 de plus, relance 1, promo 5, bilan 0. `repondre({credit})` à 0 : aucun appel payant, réponse polie, commerçant prévenu.
- Photos des clients : 3 au plus. ⚠️ Une capture de paiement n'est jamais un paiement : aucun outil ne marque « payé », seul l'opérateur (CamPay ou CinetPay) le fera côté serveur.
- Pas encore fait : l'outil de rendez-vous (mission « rdv ») ; les relances et promos (modèles de messages Meta) ; les images au banc de vraies questions (attendre de vraies photos).

## Perçu comme un vendeur qui rapporte (24.93, le patron : « go 1, 2 et 3 »)

- **Régler mon vendeur** (Réglages, et « ⚙️ Régler » dans l'essai) : prénom, tu/vous, remise maximale montrée sur un vrai article, livraison (quartiers et prix, dictable), moyens de paiement cochés, horaires, missions avec leur coût en réponses. Rangé dans `cfg.agent` (`livraison`, `paiement[]`, `horaires`, `infos`…) ; `infosBoutique()` (cerveau.js) les recolle en un texte pour le vendeur. Un moyen de paiement inconnu est ignoré.
- **Le bilan en francs** : une commande WhatsApp préparée par la caisse marque sa livraison `c.agt=1` (avec `maj`, la fusion des livraisons garde la plus récente). `agtBilan(7)` → bandeau « Cette semaine, MyVendeur t'a fait vendre … » dans Commandes WhatsApp, ligne « 🤖 Dont vendu par MyVendeur » dans Rapports, `DB.resume.myvendeur` pour l'assistant du patron (`ventes_du_jour`). Une vente annulée ne compte plus.
- **Le téléphone du patron sonne** : `whatsapp.js` appelle `S.alerter` après chaque proposition (`commande`, `main`) ; `index.ts` appelle l'action `alerte` de la fonction `notifier` avec le secret de tournée. Une sonnerie par commande (clé `agt:CODE:id`), 40 par boutique et par jour, téléphones du compte propriétaire seulement. Toucher la notification ouvre `/index.html?cmdwa` (ou, app ouverte, le service worker lui passe le lien) : la feuille des commandes s'ouvre. Une panne du push ne bloque jamais la commande.

## Plusieurs boutiques, l'essai pour tous, le lien public, le nom (06/12/2026)

Le patron : « si le patron a plusieurs boutiques, comment l'agent peut se comporter ? », « à travers juste un lien, n'importe qui arrive à tester », « le nom doit être transformable en langue de l'utilisateur », puis « 10 messages par jour et 2000 tous, go ». SQL : `base-de-donnees/2026-12-06-agent-plusieurs-boutiques-et-essai-public.sql` (essai puis production, banc SQL).
- **Plusieurs boutiques** (numéro de MyBoutiQ) : `agent_boutiques_du_patron` rend toutes ses boutiques. Elles sont rangées par nom, pour que « boutique 2 » reste la même. Au premier message : « Tu as 2 boutiques : 1️⃣ … 2️⃣ … Laquelle ? ou « toutes » », sans appel payant. Sa question est gardée et reçoit la réponse juste après son choix. « toutes » donne le total, puis chaque boutique (`executerToutes`). « boutique 1 » change de boutique. Une seule conversation par patron, rangée sous la première boutique ; le choix est gardé par son code. Côté clients : un numéro = une boutique, comme avant. L'alerte push porte le nom de la boutique.
- **L'essai pour toute boutique** : hors pilote, `politiqueEssai` (recharge.js) donne 30 réponses par jour pendant 7 jours à partir du premier usage (`premier`, renvoyé par agent_autoriser), pour l'essai et « Apprendre mes prix » dans l'app. Les vrais clients sur WhatsApp restent réservés aux boutiques allumées (politiqueServeur ne change pas).
- **Le lien public** `myboutiq.online/vendeur` (`vendeur.html`, action `demo`) : sans compte, sur la boutique d'exemple de `demo.js`, avec Haiku seulement. Rien n'arrive à aucune caisse. `agent_demo_compter` compte AVANT tout appel payant : 10 par téléphone, 60 par adresse (les opérateurs mobiles mettent des milliers d'abonnés derrière une même adresse), 2 000 pour tout le monde. Il ne garde que des empreintes. Les rappels « crée TA boutique » (au 5e message, puis au dernier) sont écrits par le code. Le coût est noté dans `agent_demo.cout_usd` (ligne `*`). Les conversations sont effacées chaque nuit, les compteurs après 2 jours. Pour changer les plafonds : colonnes `demo_appareil`, `demo_adresse`, `demo_jour` dans agent_reglages (à créer ; sans elles, les valeurs par défaut de recharge.js).
- **Le nom** : « My » + le mot « vendeur » de la langue du téléphone (`NOMS`, 21 langues : MyVendeur, MySeller, My店员…), le même tableau dans `demo.js` et `vendeur.html` (banc t401). Dans l'app (français ou anglais) : MyVendeur / MySeller. Face aux clients, le vendeur parle au nom de la boutique, sous le prénom choisi par le commerçant.

## Pour tous les commerces (07/12/2026, après l'auto-évaluation)

Le patron : « évalue-toi toi-même… quelles insuffisances, en prenant en compte la complexité de tout type de commerce en Afrique et dans le monde ? », puis « go pour tous les blocs de correction ». Banc : t402 (cerveau, 36), t403 (caisse, 8), t392 (serveur).
- **Stock jamais compté** : la même règle que la caisse (`_stockJamaisCompte`). Le stock est `null`, voir_stock répond « stock non compté », jamais « épuisé », et la commande passe.
- **Devise et heure du pays** : `argent()` écrit comme `fmt()` de la caisse (`cfg.s`, ₦ devant), `fuseauDe()` donne l'heure d'après `cfg.pays.cc`. Pays et devise sont dans le bloc de la boutique ; la consigne ne dit plus « au Cameroun ».
- **Carton, prix de gros, kilo** : `gros` (umSac / pxGros / paGros, comme `_grosDe`) et `en_gros` dans negocier et creer_commande ; le plancher du carton vient du prix de gros. Au kg ou au L : des décimales ; à la pièce : un nombre entier. Les consignes de bouteilles sont au catalogue. Dans la caisse, `agtPreparer` pose le carton par `_ajouterLot` et le kilo comme le pavé.
- **Photos** : `montrer_photo`, avec seulement nos adresses (`photoSure` : notre stockage, /photos-off/). Sur WhatsApp, un message image avec sa légende. Dans l'essai, l'image passe par `srcSure`.
- **Suivi de commande** : `suivre_commande` lit DB.livraisons par le numéro qui écrit ; le reste à payer suit `livReste`. Changer une commande : la refaire, puis passer la main avec la raison `modification_commande`.
- **Métier** : `profilDe` (cfg.agent.metier choisi dans « Régler mon vendeur », sinon cfg.rayon ou cfg.secteur). Chaque métier a ses règles (`PROFILS`) : pharmacie (jamais de diagnostic ni de dose, l'ordonnance), restaurant (accompagnements, heure), boissons (casiers, consigne, pas d'alcool aux mineurs), téléphonie et quincaillerie (ne jamais deviner une compatibilité), services (rendez-vous passé au commerçant).
- **Plafond de tous les essais** : `agent_plafond('essai', 2000)` par jour, en plus des 30 par boutique.
- **Vocaux** : la transcription reçoit le pays et la devise de la boutique, sans langue imposée.
- **Banc des vraies questions** : 55 cas, dont épicerie, dépôt, pharmacie, restaurant, Nigeria (naira, pidgin), services, suivi, photos (`boutiqueDe`). Il est payant : il attend la clé.
- Publié en 24.97 (07/12/2026), banc complet ×2 : 3 630 ✅.
- **Pas encore fait (décision du patron)** : la réponse vocale (choisir un service de synthèse vocale) et le lien de paiement (CamPay ou CinetPay).

## Face à l'agent de Meta (06/12/2026, testé par le patron)

Le patron a pris l'essai Meta One (Essential à 5 399 F, Advanced à 17 990 F, Expert à 53 990 F, Max à 179 900 F par mois, payés par carte via Google Play) et a posé nos questions à l'agent de Meta.

- **Côté patron**, il a avoué lui-même : il ne connaît le stock que si on le lui dit, n'enlève rien du stock, ne sait ni les gains du jour ni le meilleur article, et ne compare pas plusieurs boutiques (« dites-moi vos ventes chaque soir »). Il ne relance pas un client qui doit, et ne répond pas en vocal.
- **Côté client**, 9 questions dans un message : il a transféré **toute** la conversation au commerçant, et le client n'a **rien** reçu.

Ce qu'on a fait en réponse (24.99) :
- **Le filet** (`traiterSur`, whatsapp.js, banc t423) : si le message devait recevoir une réponse et qu'aucune n'est partie (base injoignable, vocal qui casse), le client reçoit « Bien reçu… le commerçant te répond » et le téléphone du patron sonne. Il ne parle jamais quand le silence est voulu : boutique éteinte, doublon, patron qui a repris la main. Une caisse injoignable ne prive plus le client de sa vraie réponse.
- **Répondre à tout ce qu'on sait** : la consigne demande de répondre à chaque question possible, et de ne passer la main que pour le reste, en le disant au client. Le bloc exact de Meta est dans le banc des vraies questions (`bloc-test-meta`).
- **Côté patron** (patron.js, banc t424) :
  - `ventes_periode` (hier, 7 jours) et `meilleures_ventes` : l'app les compte dans le résumé (`_resumePeriode`, `top7`) avec les règles de Rapports, au franc près.
  - `stock_article` : le stock d'un article précis.
  - `rappel_dette` : le montant exact de la caisse et un lien `wa.me` vers le numéro du client, avec le message prêt. Le patron appuie sur Envoyer, depuis son propre WhatsApp, donc sans message modèle payant.
- **Un vendeur qui agit** (le patron : « au lieu de « je préviens le commerçant », prouve que l'agent est compétent ») : quand le modèle ne parle pas, `attente()` (cerveau.js, banc t425) choisit la phrase d'après la raison ou les mots du client : « je vérifie le stock au magasin », « je vérifie la réception du paiement », « je vérifie ta commande », « je regarde avec le responsable », « je regarde le planning ». En anglais si le client écrit en anglais. `passer_la_main` demande au modèle la même chose.
- Publié en 24.99 (06/12/2026).

## Les 8 corrections et les écritures depuis WhatsApp (25.00, le patron : « go pour tout »)

**Côté clients (cerveau.js, whatsapp.js, banc t426)**
- **Sans l'IA** (`sansIA`) : un salut tout seul et le bouton « ✅ C'est bon » du reçu reçoivent une réponse écrite par le code, à 0 F.
- **Le reçu avec boutons** (`messageBoutons`, `BOUTONS_RECU`) : « ✅ C'est bon » / « ✏️ Modifier », gratuits dans la fenêtre de 24 h.
- **« 🎤 J'ai entendu : … »** (`echoVocal`) : la transcription exacte, redite par le code avant la réponse.
- **Le stock réservé** (`reservationsDe`, `vitrine(db, reserve)`) : les commandes WhatsApp en attente sont retirées du stock montré. Le dernier article ne se vend plus deux fois quand le téléphone du patron est éteint.
- **L'heure de la boutique** (`heureBoutique`) : quand des horaires sont réglés, elle est dite à chaque message, hors du préfixe en cache. Le soir, il annonce que la commande sera confirmée à l'ouverture.
- **Le journal** (`noter`, `conv.journal`, action `journal`) : remises, contre-offres, refus, commandes et mains passées. L'app le montre dans « Ce que MyVendeur a fait ».

**Côté patron : les écritures (patron.js, whatsapp.js, bancs t426 et t427)**
- **7 outils** qui *préparent* seulement : `preparer_arrivage`, `preparer_depense`, `preparer_remboursement`, `preparer_prix`, `preparer_article`, `confirmer_commande`, `annuler_operation`. Rien pour supprimer, effacer, clôturer, ni pour toucher aux vendeurs ou aux codes.
- **Le parcours** : récapitulatif écrit par le code avec ✅ / ❌ → « tape ton code WhatsApp » → vérification. Un message de 4 à 6 chiffres n'est jamais gardé dans la conversation ni envoyé au modèle. Un récapitulatif expire après 10 min.
- **Le code WhatsApp**, à part du PIN de la caisse : il est posé dans « Régler mon vendeur » (action `code_wa`), haché en PBKDF2 avec un sel par boutique (table `agent_codes_wa`, fermée). 3 essais faux bloquent 1 h, et le téléphone du patron sonne. L'app ne garde que le drapeau `cfg.agent.waEcrit`.
- **L'application** : l'opération part en proposition `op`, et l'app l'applique avec ses vraies écritures (`_agtAppliquerOp` : mouvement de stock, dépense, encaissement, prix, article). Chaque écriture porte l'identifiant `waop_…` : deux téléphones ne la comptent qu'une fois. Seuls les téléphones du patron appliquent, ceux qui ont le code posé (`agtAppliquerOps`, toutes les 2 min et au retour sur l'app).
- **Confirmer une commande** : la commande est marquée `confirmee` et le client est prévenu par le numéro de la boutique, seulement s'il a écrit il y a moins de 24 h. Au-delà, il faudrait un message modèle payant : on le dit au patron.

**Aussi**
- **La relance unique** (action `relances`, pg_cron `agent-relances` chaque heure à :17) : une commande pas traitée après 2 h fait sonner le patron une fois de plus.
- **Le bandeau** « N commandes WhatsApp t'attendent », une fois par ouverture.
- **L'essai compté à part** (`agent_usage.essai_reponses`, `agent_compter(…, p_essai)`) : le prix se fixera sur l'usage des vrais clients.
- SQL : `base-de-donnees/2026-12-08-agent-ecritures-whatsapp.sql`, joué sur MyBoutiQ-essai avec un banc SQL, puis en production.
- Publié en 25.00 (06/12/2026), banc complet ×2 : 3 753 ✅.

## 25.01 : un vendeur qui connaît ses clients, la voix, le paiement, la vente à crédit

- **« Comme la dernière fois »** : `derniere_commande` reprend `conv.historique` (les commandes WhatsApp, gardées au-delà des 24 h) et les achats de la caisse faits par ce client, retrouvé par son numéro. `noter_preference` garde sa taille, sa couleur ou son quartier (`conv.profil`). Banc t428.
- **Les signaux d'arnaque** (`signauxArnaque`) : 3 « preuves » de paiement en 10 min, ou un montant sur la capture (`montant_vu`) différent de la commande. Le patron est prévenu (raison `arnaque`) et le journal le note.
- **La relance du jour** (`relancesDuJour`, dans l'action `relances` de chaque heure) : elle part seulement si la boutique a coché « Relancer les clients ». Le client a regardé un article (`conv.interet`) il y a 3 à 20 h sans commander, l'article est toujours en stock : une seule relance, écrite par le code, dans la fenêtre de 24 h, donc gratuite.
- **Le mélange de langues** : une ligne de consigne, et 3 cas ajoutés au banc des vraies questions (59 cas).
- **La vente à crédit depuis WhatsApp** (`preparer_vente_credit`) : après ✅ et le code, elle attend dans « Commandes WhatsApp ». `agtPreparerCredit` remplit le panier et choisit le client et le crédit ; le patron touche Encaisser. C'est la vraie vente, et l'échéance va sur la fiche du client. Banc t429.
- **La voix** (`voix.js`, Azure) : le vendeur répond en vocal seulement si le client a envoyé un vocal. Le fichier OGG/Opus est déposé chez Meta, puis envoyé. **Fermé** sans les Secrets `VOIX_CLE_AZURE` et `VOIX_REGION_AZURE` (voix changeables par `VOIX_AZURE_FR` et `VOIX_AZURE_EN`).
- **Le lien de paiement** (`campay.js`) : le lien est créé par le code et lié à la commande de la caisse. Le webhook est signé (JWT HS256, `?campay=1`), et la commande est marquée `paye` par l'opérateur, jamais sur une capture. **Fermé** tant que `PAIEMENT_LIEN_ACTIF` ne vaut pas `oui` et que les Secrets `CAMPAY_UTILISATEUR`, `CAMPAY_MOT_DE_PASSE` et `CAMPAY_CLE_WEBHOOK` ne sont pas posés. Il faut aussi que la boutique coche `cfg.agent.paiementLien`. ⚠️ **Décision du patron d'abord : à qui arrive l'argent ?** Soit sur le compte CamPay de chaque commerçant, soit sur celui de MyBoutiQ, qui reverse. Les adresses de l'API sont à revérifier à l'ouverture du compte.

## Reste à faire (décisions du patron d'abord)

1. `index.ts` : l'authentification (compte du patron ou PIN), le quota par boutique, une table de conversations (RLS fermée, accès seulement par RPC, puis `revoke … from anon, authenticated`).
2. Les commandes WhatsApp dans la caisse : une collection `DB.commandes`, avec une **règle de fusion dans `mergeDB`** et sa place dans `migrateDBData`, montrée là où le commerçant regarde déjà.
3. Le bouton « Apprendre mes prix » (photo ou voix) dans l'app, qui range les articles par les vraies fonctions de création.
4. Meta : le webhook WhatsApp (Tech Provider, coexistence), puis le lien de paiement (CamPay ou CinetPay, à choisir).

## 25.02 — goûter avec TES prix (page /vendeur)

- `demo_prix` : photo du cahier (ou prix tapés) → liste d'articles (offres.js), comptée comme un message du lien public et plafonnée pour tous (`agent_reglages.demo_prix_jour`, 300 par défaut ; compteur `agent_demo` clé `plafond:demoprix`). Rien n'est gardé au serveur.
- `demo` accepte `articles` (la liste gardée dans le téléphone) : `boutiqueVisiteur` (demo.js) la nettoie, conversation à part (`demo:<empreinte>:p`), consigne des peurs (`CONSIGNE_VISITEUR`).
- Conversion : les boutiques créées par ce chemin portent `cfg.origine.s = 'essaivendeur'`.

## 25.04 — l'inscription par WhatsApp, et les planchers appris au marchandage

Le patron : « faciliter les inscriptions à travers l'agent WhatsApp… en quelques clics ». Après la critique (une conversation est mauvaise pour saisir une liste ; les planchers demandés à froid sont de la friction ; une boutique sans caisse ressemble à ce que fait déjà Meta) : « je veux avancer », sur la version minimale. Bancs : t433 (38), t434 (21).

- **L'inscription** (`inscription.js`) : un numéro qui n'a aucune boutique écrit au numéro de MyBoutiQ. Trois messages écrits par le code : le nom, la photo du cahier (ou les prix tapés, ou dits en vocal), puis « ✅ C'est bon ». Il reçoit un lien `myboutiq.online/index.html?entrer=nouveau&src=inscriptionwa&i=<jeton>`. La caisse lit le jeton (`inscription_lire`), pose le nom et le numéro (vérifié par Meta, verrouillé), et ses prix suivent le chemin de 25.02 (« vérifie les prix », puis les 3 questions de 25.03). Il ne choisit que ses 6 chiffres. Le lien est brûlé après la création (`inscription_utiliser`).
  - **Pourquoi un lien, et pas la boutique créée par le serveur** : le serveur n'écrit toujours rien dans une boutique. Elle naît par les vraies fonctions (compte, filet d'identité, une seule boutique). Le code secret ne passe jamais par WhatsApp.
  - **Plafonds** : 6 lectures par l'IA et 3 liens par numéro et par jour ; `agent_plafond('inscription', inscription_jour)` pour tout le monde (500 par défaut), compté avant l'appel payant. « riz 600, savon 250 » et « le riz 600 et le savon 250 » (vocal) sont lus par le code, sans IA.
  - SQL : `base-de-donnees/2026-12-09-agent-inscription-whatsapp.sql` (table fermée `agent_inscriptions`, 48 h, une fois ; la purge garde les conversations « inscription » 3 jours au lieu de les effacer chaque nuit). Joué sur MyBoutiQ-essai avec son banc SQL.
  - **Pas encore** : le bouton « Créer ma boutique sur WhatsApp » sur le site (il faut le numéro de MyBoutiQ chez Meta) ; l'anglais (les messages sont en français).
- **Les planchers appris** (`whatsapp.js`, `cerveau.js` `limiteDe`) : un client propose sous la limite → negocier répond « en attente du patron » → le patron reçoit, sur le numéro de MyBoutiQ, « 💬 Awa veut Huile de coco à 1 000 F (affiché 1 500 F, ta limite 1 350 F). Tu acceptes ? ✅ / ❌ ». Sa réponse est traitée par le code, part au client par le numéro de la boutique, et devient la limite de l'article (`agent_conversations`, tel `planchers` : `{px, refus}`), jamais montrée au modèle.
  - Seulement si le patron a écrit au numéro de MyBoutiQ depuis moins de 23 h 30 (fenêtre gratuite de Meta). Sinon, la contre-offre habituelle : aucun message payant.
  - Jamais sous le prix d'achat ni le plancher de l'app, jamais sous la moitié du prix, une fois par article et par conversation, jamais à un prix déjà refusé. Une question vit 2 h.
  - Limite connue : un patron à plusieurs boutiques n'est interrogé que pour sa première (sa conversation vit sous elle).

## 25.05 — se différencier de l'agent de WhatsApp : le bilan du soir et le crédit intelligent

Le patron : « nous continuons à construire l'agent, en sachant que WhatsApp a déjà déployé le sien ; concentrons-nous sur les différenciateurs ». La règle retenue : chaque nouvelle fonction utilise une donnée ou une action de la caisse ; ce que l'agent de Meta peut faire sans MyBoutiQ, on ne le construit pas. Bancs : t435 (22), t436 (22).

- **Le bilan du soir** (`bilanDuSoir`, dans index.html ET patron.js, copies identiques vérifiées mot pour mot au banc) : vendu, ce qui part le mieux (7 jours), qui doit le plus, à racheter, ce que MyVendeur a vendu. Les chiffres viennent de `DB.resume`.
  - Dans la caisse : la clôture le dit à voix haute (voix du téléphone, gratuite, hors ligne), et « 🔊 Écouter ma journée » dans la feuille de clôture le redit, même voix des ventes coupée (`parler(texte, exprès)`).
  - Sur WhatsApp (`bilanAEnvoyer`, action `relances` de chaque heure) : seulement au patron, dans la fenêtre gratuite de 24 h, après 20 h (`cfg.agent.bilanHeure`, 17 à 22), une fois par jour, avec les chiffres du jour et au moins une vente ; en vocal aussi si la voix Azure est ouverte. Mission « bilan » respectée.
  - Trouvé en route : un article jamais compté se lisait 0 et partait dans « épuisés » (`_resumeDuJour`) : l'assistant du patron et le bilan disaient « à racheter » pour tout ce qu'il ne compte pas.
- **Le crédit intelligent** (`demander_credit`, `confianceCredit`, `echeanceSure`) : le modèle ne décide jamais.
  - La confiance est lue dans la caisse : dette (`client.credit`), échéance (`client.date`), crédits et remboursements (`client.hist`). En retard → refusé par le code ; au moins 2 crédits remboursés et sous le plafond du patron (`cfg.agent.creditMax`, réglé dans « Régler mon vendeur », 0 par défaut = jamais seul) → accordé ; sinon → le patron répond ✅ / ❌ (même mécanisme que les planchers) ; sans fiche client → jamais.
  - Le crédit vaut pour UNE commande, jusqu'au montant accordé. La commande arrive dans « Commandes WhatsApp » (« Crédit accordé par MyVendeur ») et « Enregistrer la vente à crédit » fait la vraie vente : reçu, stock, dette, échéance.
- À déployer avec la fonction agent (v8, avec 25.04).
- Publié en 25.05 (11/12/2026), banc complet ×2 : 3 992 ✅. Le bilan à voix haute marche dans la caisse dès la publication ; le bilan sur WhatsApp et le crédit attendent la fonction agent v8.

## 25.06 — le réassort chez le grossiste, proposé par MyVendeur

Le patron : « go » pour le 3e différenciateur. La liste « À commander » existait déjà dans Stock (vitesse de vente sur 30 jours, cartons, plus urgent d'abord, « Envoyer la liste ») : on ne la refait pas, on la donne à MyVendeur. Banc : t437 (13).
- `_texteCommande` (index.html) : le message au grossiste, sorti de `partagerCommande`. Le même texte part de la liste et de WhatsApp.
- `_reassortResume` → `DB.resume.reassort` : `{ n, zero, texte, tel, fourn }`, recalculé au plus toutes les 5 minutes (le résumé est refait à chaque vente). `tel` seulement s'il n'y a qu'UN fournisseur avec un numéro : on ne devine jamais à qui envoyer.
- `commande_grossiste` (patron.js) : outil de lecture. « commande » → le message et un lien wa.me (chez le grossiste s'il est connu). Le patron envoie depuis SON WhatsApp : aucun message payant.
- Le bilan du soir ÉCRIT (WhatsApp) le propose : « 📦 N articles à commander : réponds « commande »… ». Le bilan dit à voix haute, non.
- À déployer avec la fonction agent v8.
