# agent — l'assistant WhatsApp de MyBoutiQ

Chantier ouvert le 02/12/2026. **Rien ici n'est déployé** : pas de `index.ts`, pas de SQL, pas de secret. Le cerveau se construit et se teste d'abord sans Meta.

| Fichier | Rôle |
|---|---|
| `cerveau.js` | La boucle de conversation : consigne, catalogue en cache, 6 outils stricts, choix Haiku/Sonnet, garde-fous dans le code. Sans dépendance : le client Claude est injecté. |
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

## Reste à faire (décisions du patron d'abord)

1. `index.ts` : l'authentification (compte du patron ou PIN), le quota par boutique, une table de conversations (RLS fermée, accès seulement par RPC, puis `revoke … from anon, authenticated`).
2. Les commandes WhatsApp dans la caisse : une collection `DB.commandes`, avec une **règle de fusion dans `mergeDB`** et sa place dans `migrateDBData`, montrée là où le commerçant regarde déjà.
3. Le bouton « Apprendre mes prix » (photo ou voix) dans l'app, qui range les articles par les vraies fonctions de création.
4. Meta : le webhook WhatsApp (Tech Provider, coexistence), puis le lien de paiement (CamPay ou CinetPay, à choisir).
