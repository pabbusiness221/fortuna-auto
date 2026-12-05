# Qualité, sécurité et performances (EPIC 16, Sprint 11)

## Audit de sécurité (FA-164) — 5 décembre 2026

| Domaine                | Constat                                                                                                                                                                         | Action                                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| En-têtes HTTP          | Aucun en-tête de sécurité                                                                                                                                                       | CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP ; `X-Powered-By` retiré (`src/lib/security-headers.ts`)   |
| CSP                    | Nonce incompatible avec le pré-rendu partiel                                                                                                                                    | CSP statique : `'self'` + Supabase ; `'unsafe-inline'` requis par l'hydratation Next ; aucun script tiers ; `'unsafe-eval'` en développement seulement |
| API publique (FA-194)  | Base distante : 10 vues/référentiels en lecture, 4 fonctions de formulaire (`security definer`, `search_path = ''`)                                                             | Surface figée par `tests/db/audit-securite.test.ts` : toute ouverture fait échouer la CI                                                               |
| RLS                    | Aucune table accessible par l'API sans RLS (local et distant)                                                                                                                   | Testé                                                                                                                                                  |
| Fonctions privilégiées | Toutes les `security definer` fixent `search_path = ''`                                                                                                                         | Testé                                                                                                                                                  |
| Suppressions           | Aucune règle DELETE sur les dossiers ; exceptions documentées (brouillons, médias, référentiels, orphelins)                                                                     | Liste figée par test                                                                                                                                   |
| Concurrence (FA-159)   | Index uniques partiels : 1 réservation confirmée, 1 vente finalisée, 1 brouillon par véhicule                                                                                   | Testé : la seconde écriture échoue même hors fonctions                                                                                                 |
| Sauvegardes (FA-193)   | `pg_dump --no-privileges` : une restauration aurait perdu les `REVOKE`                                                                                                          | Option retirée ; requête de vérification et test de restauration                                                                                       |
| Routes                 | Cron : secret ≥ 16 caractères, comparaison à temps constant ; redirections `suivant` limitées aux chemins internes ; exports et justificatifs revérifient session et permission | Conforme                                                                                                                                               |
| Secrets                | Variables d'environnement uniquement ; rotation de la clé secrète Supabase conseillée                                                                                           | Rappel                                                                                                                                                 |

Les fonctions `private.*` restent exécutables par `anon` parce que les règles RLS les appellent.
Le schéma `private` n'est pas publié par l'API REST : elles ne sont pas appelables par HTTP.

## Performances (FA-163) — mesure de référence

Mesures faites sur le build de production (`next start`), JavaScript compressé (gzip) chargé à la
première visite :

| Page         | HTML (gzip) | JavaScript (gzip) |
| ------------ | ----------- | ----------------- |
| `/`          | 14 Ko       | 194 Ko            |
| `/vehicules` | 22 Ko       | 195 Ko            |
| `/contact`   | 20 Ko       | 244 Ko            |
| `/connexion` | 5 Ko        | 240 Ko            |

Les pages publiques sont pré-rendues : le HTML est servi immédiatement, puis les données
dynamiques arrivent en streaming. Le socle React/Next représente environ 120 Ko de ce total. Les
pages de formulaire chargent en plus la validation Zod côté navigateur. Piste si la mesure terrain
(Vercel Speed Insights, Sprint 12) le justifie : `zod/mini` pour les schémas utilisés côté client.

## Inventaire des tests

| Ticket          | Couverture                                                                                                |
| --------------- | --------------------------------------------------------------------------------------------------------- |
| FA-153 / FA-154 | Vitest (unitaires + base PGlite) ; Playwright mobile (Pixel 7) et bureau                                  |
| FA-155          | Services métier : `tests/unit/*` (calculs, schémas, permissions, CSV, périodes)                           |
| FA-156          | Routes : exports, justificatifs, cron, confirmation (`tests/e2e/*`, `tests/unit/*`)                       |
| FA-157 / FA-158 | Matrice des rôles et RLS : `tests/db/securite.test.ts`, `audit-securite.test.ts` et un fichier par module |
| FA-159          | `tests/db/reservations.test.ts`, `audit-securite.test.ts`                                                 |
| FA-160          | `tests/unit/money.test.ts`, `ventes-finances.test.ts`, `tests/db/ventes-finances.test.ts`                 |
| FA-161          | Schémas Zod de chaque formulaire, anti-spam et limitation de débit (`tests/db/site-public.test.ts`)       |
| FA-162          | `tests/e2e/qualite.spec.ts` : aucun débordement horizontal sur 13 pages, mobile et bureau                 |
| FA-163          | Mesure de référence ci-dessus                                                                             |
| FA-164          | Audit ci-dessus ; `tests/unit/securite-entetes.test.ts` ; en-têtes vérifiés en E2E                        |
| FA-165          | Suite complète en CI à chaque push (`.github/workflows/ci.yml`)                                           |
| FA-193          | `tests/db/sauvegarde-restauration.test.ts` ; procédure dans `docs/sauvegardes.md`                         |
| FA-194          | `tests/db/securite.test.ts`, `audit-securite.test.ts`                                                     |
