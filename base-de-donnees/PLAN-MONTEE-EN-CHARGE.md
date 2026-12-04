# Plan de montée en charge — mesuré le 04/12/2026

## Ce qui est mesuré

| Mesure | Valeur |
|---|---|
| Boutiques actives | 67 |
| Taille d'une boutique (colonne `data`) : médiane, 90 % des boutiques, plus grosse | 12 Ko / 117 Ko / **765 Ko** (1 000 ventes, 25 articles, 137 jours) |
| Poids d'une vente | **≈ 0,7 Ko** (moyenne des boutiques de plus de 50 ventes) |
| Base de production entière | 22 Mo |
| Plan Supabase de la production | **gratuit** (500 Mo de base, 5 Go de sortie par mois, aucune sauvegarde gérée par Supabase) |

## Comment les données voyagent aujourd'hui

- Chaque boutique est **une seule ligne**, et tout son contenu tient dans `boutiques.data`.
- **À chaque vente**, la caisse renvoie la boutique **entière** (`sauverEtEnvoyerVite` → `syncToSupa` → `boutique_ecrire2` ou update avec `data: DB`). Il n'existe ni envoi partiel ni compression.
- **À chaque écriture**, le signal Realtime réveille les autres téléphones de l'équipe, et chacun **retélécharge la boutique entière** (`boutique_lire`). Les vieux téléphones la relisent aussi toutes les 45 s.
- **Le téléphone** garde tout dans `localStorage`, plafonné vers 5 Mo selon les navigateurs. Au-delà, c'est `_telephonePlein()`.
- **Le rangement des vieilles ventes** (`archiverAnciennesVentes`) existe, mais il est **manuel**, dans Réglages.

## Ce que ça donne pour une boutique qui marche

Prenons 100 ventes par jour et deux vendeurs en plus du patron :

- **Croissance** : environ 70 Ko par jour, soit **2 Mo par mois**.
- **Le téléphone est plein** (vers 5 Mo) **en 2 à 3 mois** si personne ne range.
- **Données mobiles**, avec une boutique à 1 Mo : chaque vente envoie 1 Mo, et deux téléphones en reçoivent 1 Mo chacun. Cela fait **environ 300 Mo par jour** pour une seule boutique, alors que le forfait de nos commerçants se compte en centaines de Mo par mois.
- **Le serveur** : une poignée de boutiques comme celle-là épuise les 5 Go de sortie mensuels du plan gratuit.

**Conclusion : la limite ne viendra pas du nombre de boutiques. Elle viendra de la taille de chaque boutique multipliée par le nombre d'envois.** Elle frappera d'abord nos meilleurs clients, ceux qui vendent le plus.

## Le plan, par étapes

Aucune étape ne doit casser les téléphones déjà installés : ils ne se mettent à jour que quand le commerçant touche « Recharger ».

### Étape 0 — tout de suite, côté serveur, sans toucher à l'app

1. **Passer la production au plan Pro de Supabase** (25 $ par mois). On y gagne des sauvegardes quotidiennes gérées par Supabase, une base qui ne s'endort jamais, 8 Go de base et 250 Go de sortie. **C'est la seule protection contre la perte du projet lui-même** : nos copies de nuit vivent dans la même base. C'est une décision d'argent ; seul le propriétaire peut la prendre (tableau de bord › Billing).
2. Retirer `boutiques` de la publication Realtime (point O4 de l'audit) : cela économise le décodage de blocs de centaines de Ko à chaque écriture.

### Étape 1 — dans l'app, petit travail : le rangement automatique

- Quand la boutique dépasse **1,5 Mo**, ou que des ventes ont plus de **6 mois**, la caisse range d'elle-même les vieilles ventes en résumés mensuels. Le mécanisme existe déjà : `archiverAnciennesVentes`, `arch.upTo`, et `mergeDB` qui ignore ce qui est plus vieux que `arch.upTo`.
- Le patron en est **prévenu** (« J'ai rangé 1 200 vieilles ventes : ton stock et tes dettes ne changent pas »), jamais surpris.
- **Garde-fou** : synchroniser d'abord, comme le fait déjà le rangement manuel. Jamais pendant une vente.
- Banc à écrire :
  - une boutique de 3 000 ventes sur 9 mois retombe sous 1,5 Mo ;
  - stock, dettes et caisse du jour inchangés au centime ;
  - un second téléphone, non rangé, ne fait pas revenir les vieilles ventes.

**Effet** : la taille de chaque boutique est plafonnée. Le téléphone ne se remplit plus. Les envois restent lourds, mais bornés.

### Étape 2 — avant environ 200 boutiques actives, ou dès la première boutique à 2 Mo : n'envoyer que ce qui a changé

- Les ventes, les arrivages et les encaissements sont des **événements qui ne font que s'ajouter**, et `mergeDB` les réunit déjà par identifiant.
- Deux nouvelles fonctions SQL :
  - `boutique_ajouter(code, pin, evenements[], rev)` ajoute les nouveaux événements à `data` sans renvoyer le reste ;
  - `boutique_lire_depuis(code, pin, depuis)` ne rend que les événements plus récents que `depuis`, avec les articles, les clients et les réglages s'ils ont changé.
- Une vente envoie alors environ 1 Ko au lieu de la boutique entière. Les autres téléphones reçoivent environ 1 Ko.
- Les anciens téléphones gardent `boutique_ecrire2` et `boutique_lire`, qui restent ouvertes.
- **On joue tout d'abord sur la base d'essai** (`ESSAI.md`), puis dans le banc avec `faux-supa.mjs`, qui sait déjà mesurer la taille de chaque appel (`__fs.appels`) et simuler un réseau lent (`__fs.debit`).

### Étape 3 — vers quelques milliers de boutiques : une table par type d'événement

- Les événements sortent du bloc et vont dans `public.evenements (boutique_id, id, type, ts, data jsonb)`, avec un index sur `(boutique_id, ts)` et la RLS par boutique. Le bloc ne garde que l'état courant : articles, clients, réglages.
- C'est un gros chantier : migration de toutes les boutiques, compatibilité avec les vieux téléphones, nouvelles règles RLS. **Il ne se justifie pas avant que l'étape 2 montre ses limites.**

## Seuils de surveillance

À vérifier chaque mois, avec la requête en tête de ce fichier :

| Seuil | Ce qu'il déclenche |
|---|---|
| Une boutique dépasse 1,5 Mo | Étape 1 urgente |
| Une boutique dépasse 2 Mo, ou plus de 200 boutiques actives | Étape 2 |
| Sortie du mois à plus de 60 % du plan (tableau de bord › Usage) | Étape 2, ou plan supérieur |

Mesure :

```sql
select count(*) n,
       round(max(length(data::text)) / 1024) max_ko,
       round(percentile_cont(0.9) within group (order by length(data::text)) / 1024) p90_ko,
       pg_size_pretty(pg_database_size(current_database())) base
from boutiques
where actif;
```
