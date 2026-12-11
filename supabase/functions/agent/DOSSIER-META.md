# Dossier Meta — MyVendeur sur la plateforme WhatsApp Business

Préparé le 04/12/2026 pour le patron, qui fait les démarches lui-même depuis son compte Meta Business. **Rien ici ne se fait depuis le serveur ou par Claude.** Les règles de Meta bougent souvent : chaque point marqué ⚠️ se revérifie sur developers.facebook.com le jour du dépôt.

## 0. Ce qui est déjà prêt chez nous

| Ce que Meta demande | Où c'est chez nous |
|---|---|
| URL du webhook | `https://bbncilovxzkcvlxvoqtg.supabase.co/functions/v1/agent` (GET = vérification, POST signé = messages) |
| Jeton de vérification | Secret Supabase `WA_JETON_VERIF` : une longue chaîne au hasard, choisie par le patron, recopiée dans Meta |
| Secret de l'app (signature `X-Hub-Signature-256`) | Secret Supabase `WA_SECRET_APP` (Meta › App › Paramètres › Général) |
| Jeton d'accès système | Secret Supabase `WA_JETON` (utilisateur système du Business Manager), ou un jeton par boutique dans `agent_numeros.jeton` |
| Politique de confidentialité | https://myboutiq.online/politique-confidentialite.html — section « Le vendeur WhatsApp (MyVendeur) » |
| Instructions de suppression des données | Même page, « Vos droits » et « Vous êtes client d'une boutique… » |
| Icône de l'app (1024 × 1024) | `icon-512.png` agrandi, ou à refaire proprement |
| Champs webhook à cocher | `messages`, `smb_message_echoes` (coexistence), ⚠️ `history` et `smb_app_state_sync` si on reprend l'historique |

Tant que `AGENT_CLE_ANTHROPIC` n'est pas posé, la porte reçoit mais ne répond pas : aucun risque de dépense pendant les essais de Meta.

## 1. Les étapes, dans l'ordre

1. **Vérifier l'entreprise** (Business Verification) dans le Business Manager : document officiel (RCCM ou équivalent), adresse, site myboutiq.online, numéro joignable. Sans elle, pas de Tech Provider ni de levée des limites d'envoi.
2. **Créer l'app** de type « Business » sur developers.facebook.com, ajouter le produit WhatsApp.
3. **Devenir Tech Provider** (⚠️ le parcours s'appelle « Become a Tech Provider » dans le tableau de bord) : c'est ce qui permet de brancher les numéros des commerçants par Embedded Signup, au lieu de les gérer nous-mêmes un par un.
4. **App Review** des permissions (section 2), avec la vidéo (section 3).
5. **Embedded Signup v4** configuré avec la coexistence (le commerçant garde son app WhatsApp Business). ⚠️ La v2 est retirée depuis le 15/10/2026.
6. **Numéro de MyBoutiQ** (+237 689 335 389 ou un autre) branché avec le rôle `myboutiq` dans `agent_numeros` : c'est là que les patrons parlent à leur caisse.
7. **Pilote** : 3 à 5 boutiques, en janvier 2027 (avancé de février le 11/12), une à la fois (`agent_boutiques`, puis `agent_numeros` avec le `phone_number_id` reçu).

## 2. Les permissions à demander, et quoi écrire

### `whatsapp_business_messaging`
> MyBoutiQ is a till and stock app for small shopkeepers in Cameroon. When a shop owner turns on "MyVendeur", our server receives the messages that customers send to the shop's own WhatsApp Business number and replies on behalf of the shop: product prices and availability from the shop's catalogue, bargaining within a discount limit set by the owner, and taking orders that the owner then confirms in the app. The assistant only talks about that shop's products and orders; it says it is an automated assistant and hands over to the owner on request.

### `whatsapp_business_management`
> Used during Embedded Signup to read the WhatsApp Business Account and phone number ID that the shop owner connects, to subscribe our app to that account's webhooks, and to manage the shop's message templates (order confirmation, delivery update).

⚠️ Ne demander **que** ces deux-là au départ. `business_management` seulement si Meta l'exige pour Embedded Signup au moment du dépôt.

## 3. La vidéo de démonstration (≈ 2 minutes, en anglais ou sous-titrée)

1. Le patron ouvre MyBoutiQ › Réglages › « Régler mon vendeur » : remise 10 %, livraison Akwa 1 000 F, Orange Money.
2. Embedded Signup : il relie son numéro (coexistence, QR code scanné dans WhatsApp Business).
3. Sur un autre téléphone, un client écrit « c'est combien la robe rouge ? » : réponse avec le prix.
4. Le client marchande à 6 000 : contre-offre au prix plancher, jamais en dessous.
5. Le client commande, donne son quartier : reçu « Reçu MyBoutiQ · myboutiq.online ».
6. Le téléphone du patron sonne (« 🛒 Commande WhatsApp ») ; il prépare la livraison dans la caisse.
7. Le client demande « je veux parler au patron » : l'assistant passe la main, le patron répond depuis son app WhatsApp Business et l'assistant se tait (écho de coexistence).
8. Le client pose une question hors sujet (« écris-moi un poème ») : l'assistant ramène poliment vers la boutique.

## 4. La règle « pas d'assistant généraliste » (Meta, depuis le 15/01/2026)

Meta interdit les chatbots d'IA « à usage général » sur la plateforme ; les assistants qui servent l'activité de l'entreprise (support, ventes, commandes) restent permis. ⚠️ Relire le texte exact de la politique WhatsApp Business le jour du dépôt. Ce qui nous range du bon côté, **et qui est tenu par le code, pas seulement par la consigne** :
- 6 outils, tous liés à la boutique : chercher un article, voir le stock, négocier, créer une commande, voir le crédit **du numéro qui écrit**, passer la main (`cerveau.js`, `OUTILS`, stricts).
- La consigne refuse les sujets hors boutique (banc `t386`, cas « hors sujet » de `questions.json`).
- Pas de recherche web, pas de génération d'images, pas de conversation libre.

## 5. Questions de traitement des données (Data Use Checkup / App Review)

| Question | Réponse |
|---|---|
| Données reçues | Messages des clients au numéro de la boutique (texte, photo, vocal), nom de profil et numéro WhatsApp |
| Usage | Répondre au nom de la boutique, proposer des commandes au commerçant. Rien d'autre |
| Partage | Sous-traitants : Anthropic (rédaction des réponses), Groq (transcription des vocaux). Hébergement : Supabase (Irlande) |
| Publicité, revente | Aucune |
| Conservation | 90 jours après le dernier message (`agent_purger`, chaque nuit) ; tout de suite effacé la nuit suivante si la boutique est supprimée |
| Suppression à la demande | Par WhatsApp au +237 689 335 389, sous 30 jours |
| Sécurité | Signature HMAC de chaque webhook vérifiée en temps constant ; tables fermées (RLS sans politique, aucun accès anon/authenticated) ; clés dans les secrets Supabase |

⚠️ **La purge (`base-de-donnees/2026-12-04-agent-purge.sql`) doit être appliquée en production avant le dépôt** : la page de confidentialité annonce les 90 jours.

## 6. Modèles de messages (templates) à faire valider

Hors de la fenêtre de 24 h, on ne peut écrire au client qu'avec un modèle approuvé. Catégorie **Utility**, en français et en anglais :
- `commande_confirmee` : « Bonjour {{1}}, {{2}} a bien reçu ta commande de {{3}}. Livraison : {{4}}. »
- `commande_en_route` : « {{1}}, ta commande de {{2}} est partie. Le livreur t'appellera. »
- Plus tard (missions « relances », « promos ») : catégorie **Marketing**, payante, et seulement aux clients qui l'ont accepté.

## 7. Coûts côté Meta (à revérifier)

⚠️ Depuis juillet 2025 Meta facture **par modèle envoyé** (et non plus par conversation) ; les réponses dans la fenêtre de 24 h ouverte par le client sont gratuites, les modèles Utility envoyés dans cette fenêtre aussi. Pour MyVendeur, qui répond surtout à des clients qui écrivent les premiers, le coût Meta reste proche de zéro. Vérifier la grille du Cameroun (zone « Rest of Africa ») au moment du lancement.

## 8. Ce que le patron doit me donner ensuite

- Le `phone_number_id` et le `waba_id` du numéro de MyBoutiQ (pour `agent_numeros`).
- La confirmation que `WA_JETON_VERIF`, `WA_SECRET_APP`, `WA_JETON` et `AGENT_CLE_ANTHROPIC` sont posés (jamais leurs valeurs dans le chat).
- Les codes des boutiques du pilote.
