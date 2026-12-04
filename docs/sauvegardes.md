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

## Restaurer (procédure à tester, FA-193)

```powershell
gpg --decrypt --output sauvegarde.dump fortuna-auto-AAAAMMJJ-HHMM.dump.gpg
pg_restore --no-owner --no-privileges --dbname "<URL d'une base de restauration>" sauvegarde.dump
```

Toujours restaurer d'abord dans un projet **distinct** (jamais par-dessus la production), puis
vérifier : nombre de véhicules, clients, paiements ; dernière entrée du journal d'activité.
