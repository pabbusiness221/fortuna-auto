# Sauvegardes de la base (FA-170, FA-193)

Objectif : sauvegardes actives **avant toute donnée réelle** (section 16, Sprint 2), et test
de restauration avant la mise en production (FA-193, Sprint 11).

## Deux niveaux

| Niveau                    | Mécanisme                                                                                       | Fréquence                              | Conservation                                            | Statut                                        |
| ------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------- | --------------------------------------------- |
| 1. Supabase (plan payant) | Sauvegardes automatiques gérées par Supabase ; option de restauration à un instant donné (PITR) | Quotidienne                            | Selon le plan (à vérifier au moment de la souscription) | Dès la souscription du plan payant (FA-176)   |
| 2. Export indépendant     | Workflow GitHub `sauvegarde-base.yml` : `pg_dump` chiffré AES-256                               | Hebdomadaire (dimanche 02:00) + manuel | 35 jours                                                | Prêt ; actif dès que les secrets sont définis |

Le niveau 2 protège contre une perte du projet Supabase lui-même (suppression, compte
inaccessible). Le fichier est chiffré avant de quitter le runner ; la phrase secrète
`BACKUP_PASSPHRASE` est conservée par le propriétaire **hors de GitHub** (gestionnaire de mots de
passe). Ce stockage est un transfert de données supplémentaire à mentionner dans la note CDP.

## Activer le niveau 2

1. Supabase → _Project Settings_ → _Database_ → _Connection string_ → **Session pooler**
   (port 5432), avec le mot de passe de la base.
2. GitHub → _Settings_ → _Secrets and variables_ → _Actions_ :
   `SUPABASE_DB_URL` et `BACKUP_PASSPHRASE`.
3. _Actions_ → _Sauvegarde de la base_ → _Run workflow_ : vérifier l'artefact produit.

## Restaurer (FA-193)

```powershell
gpg --decrypt --output sauvegarde.dump fortuna-auto-AAAAMMJJ-HHMM.dump.gpg
pg_restore --no-owner --dbname "<URL d'une base de restauration>" sauvegarde.dump
```

Toujours restaurer d'abord dans un projet **distinct** (jamais par-dessus la production).

**Les droits ne doivent pas être omis** (`--no-privileges` interdit, à l'export comme à la
restauration). Le modèle de sécurité repose en partie sur des `REVOKE` (fonctions réservées au
personnel, vues publiques en lecture seule). Sans eux, les droits par défaut de Supabase
s'appliqueraient aux rôles `anon` et `authenticated`.

### Vérifier

Exécuter [`supabase/verification-restauration.sql`](../supabase/verification-restauration.sql)
(SQL Editor, lecture seule) **sur la production puis sur la base restaurée** : les deux résultats
doivent être identiques ligne à ligne.

| Contrôle                      | Attendu                                                                                                                                  |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `donnees.*`                   | Identiques : volumes, dernier événement du journal, total des paiements confirmés, compteurs de numérotation des documents               |
| `securite.tables_sans_rls`    | `0`                                                                                                                                      |
| `securite.fonctions_anonymes` | `reservation_quote, submit_brokerage_request, submit_contact_message, submit_part_reservation, submit_parts_request, submit_reservation` |
| `securite.lectures_anonymes`  | Référentiels et vues `*_public` uniquement                                                                                               |
| `securite.politiques_rls`     | Identique à la production                                                                                                                |

### Test automatisé

`tests/db/sauvegarde-restauration.test.ts` rejoue la procédure à chaque exécution de la CI.
Il sauvegarde la base de test complète, la restaure dans une instance neuve, puis compare les deux
résultats de la requête. Il vérifie aussi que la requête détecte une restauration incomplète.

Ce test ne remplace pas **un exercice réel avant la mise en production**. L'exercice suit les
étapes ci-dessous ; les dates de chaque exercice sont à consigner ici.

1. Lancer le workflow à la main.
2. Télécharger l'artefact et le déchiffrer.
3. Le restaurer dans un projet Supabase gratuit temporaire.
4. Comparer les deux résultats de la requête de vérification.
5. Supprimer le projet temporaire.

| Date                                         | Sauvegarde | Résultat | Par |
| -------------------------------------------- | ---------- | -------- | --- |
| _à faire avant la mise en ligne (Sprint 12)_ |            |          |     |
