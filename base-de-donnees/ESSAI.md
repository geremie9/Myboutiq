# La base d'essai

Créée le 04/12/2026 : projet Supabase **`MyBoutiQ-essai`** (`kjjfmkobvuqwnfmhsbrq`, eu-west-1, plan gratuit), dans la même organisation que la production (`bbncilovxzkcvlxvoqtg`).

## À quoi elle sert

Avant elle, chaque changement SQL partait directement en production, sur les boutiques de vrais commerçants. Désormais, une migration se joue **d'abord ici**, avec un petit banc SQL (on prend le rôle `authenticated` ou `anon` avec `set role` et `request.jwt.claims`, comme le ferait un téléphone). Elle ne part en production qu'une fois le résultat vérifié.

Elle a servi la première fois pour `2026-12-04-abonnement-et-suppression.sql`, et elle y a déjà attrapé un oubli : la règle DELETE sur les photos ne suffisait pas, il fallait aussi la règle SELECT.

## Ce qu'elle contient

- **La structure de la production au 04/12/2026, sans aucune donnée de boutique.** Une empreinte (md5) a été comparée des deux côtés : colonnes, fonctions (corps hors commentaires), droits d'exécution, règles RLS (public et storage), droits sur les tables et déclencheurs. Tout est identique.
- Les deux seaux de stockage (`APP`, `annonces-voix`) et la publication Realtime.
- La sauvegarde de nuit (pg_cron), qui y tourne à vide.
- **Pas** la tournée des notifications : elle enverrait de vraies notifications. **Pas** les secrets : clés VAPID, clés de la voix, clés de l'agent.
- Des comptes d'essai `…@essai.app`, aux identifiants `1111…`, `2222…` (exploitant) et `3333…`.

## Ce qu'il faut savoir

- **Elle dérive.** Les tables `agent_*` de l'agent WhatsApp ont été créées en production pendant la copie et n'y sont pas. Avant de tester un changement qui touche une table, il faut la recopier depuis la production : la requête de structure figure dans l'historique de la session du 04/12, et elle peut être rejouée.
- **Plan gratuit** : la base s'endort après une semaine sans usage. On la réveille depuis le tableau de bord Supabase. Un plan gratuit ne permet que deux projets actifs ; `MyBar` et `Confidente` sont en pause.
- **On n'y copie jamais les données des commerçants.** Pour tester avec une vraie boutique, on fabrique une boutique d'essai.
- **L'app n'y est pas branchée.** `index.html` vise toujours la production. Brancher une version de test de l'app sur cette base demanderait de changer l'adresse et la clé publique : c'est une étape à décider plus tard.
