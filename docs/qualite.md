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

Les fonctions `private.*` utilisées par les règles RLS restent exécutables par `anon`, parce que ces règles les appellent.
Les fonctions internes que seules des fonctions `security definer` appellent sont réservées à leur propriétaire : `private.enforce_form_rate_limit` (FA-270) et `private.form_signing_key_fingerprint` (FA-263).
Le schéma `private` n'est pas publié par l'API REST : elles ne sont pas appelables par HTTP.

## Points d'audit acceptés (FA-269) — 12 décembre 2026

Deux constats de l'audit de décembre 2026 sont conservés en l'état, après vérification en
production. Les revoir si l'une des conditions indiquées change.

### `Access-Control-Allow-Origin: *` sur les pages publiques (audit BUG-011)

- **Constat** : Vercel ajoute cet en-tête aux réponses servies depuis son cache (pages pré-rendues,
  `sitemap.xml`, réponses 404). Il n'est pas émis par le code du site et sa présence varie selon
  l'état du cache : une même page peut l'avoir ou non d'un chargement à l'autre. Il est absent des
  redirections de `/admin` et `/compte`.
- **Pourquoi c'est sans risque** :
  - un autre site peut seulement lire le HTML public, que n'importe qui obtient déjà en ouvrant la
    page ;
  - `Access-Control-Allow-Credentials` n'est jamais envoyé : avec `*`, le navigateur refuse de
    transmettre les cookies d'une requête venant d'un autre site. Aucune page de compte ou
    d'administration n'est donc lisible ainsi ;
  - la requête de contrôle préalable (`OPTIONS`) n'autorise que `GET`, `HEAD` et `OPTIONS` : un
    autre site ne peut pas déclencher les envois de formulaires (actions serveur).
- **Décision** : conservé, pas de neutralisation dans `headers()` (on ne sait pas si un en-tête
  déclaré par Next.js l'emporterait sur celui du cache de Vercel : non testé).
- **À revoir si** : une route renvoie un jour des données personnelles sans session (lien signé,
  export), ou si `Access-Control-Allow-Credentials` apparaît dans les en-têtes.
- **Vérification** :

  ```sh
  curl -sI -H "Origin: https://exemple-tiers.test" https://<domaine>/vehicules | grep -i access-control
  ```

  Attendu : au plus `Access-Control-Allow-Origin: *`, jamais `Access-Control-Allow-Credentials`.

### `'unsafe-inline'` dans `script-src` (audit BUG-012)

- **Constat** : la CSP autorise les scripts en ligne, ce qui affaiblit la protection contre
  l'injection de script (XSS).
- **Pourquoi** : Next.js écrit des scripts en ligne pour l'hydratation. Un nonce imposerait le
  rendu dynamique de chaque page et casserait le pré-rendu partiel (`cacheComponents`) ; une
  empreinte (`sha256-…`) est impossible, car le contenu de ces scripts change avec chaque page.
  Voir `src/lib/security-headers.ts`.
- **Protections en place** :
  - React échappe tout texte affiché ;
  - une seule injection de HTML brut dans le site : les données structurées JSON-LD
    (`src/components/seo/json-ld.tsx`), échappées par `serializeJsonLd` (`<`, `>`, `&`, U+2028,
    U+2029), qui ne peuvent donc pas fermer la balise `<script>` ;
  - aucun script tiers : seule l'origine de Cloudflare Turnstile est ouverte, et seulement quand sa
    clé est configurée ;
  - le reste de la CSP limite les dégâts d'une injection : `object-src 'none'`,
    `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, `connect-src` limité au
    site et à Supabase ;
  - la CSP est figée par `tests/unit/securite-entetes.test.ts`.
- **Décision** : conservé (choix documenté depuis FA-164).
- **À revoir si** : un script tiers est ajouté, si du HTML saisi par l'équipe ou les clients est
  affiché tel quel (`dangerouslySetInnerHTML`, Markdown converti en HTML), ou si Next.js permet un
  nonce compatible avec le pré-rendu partiel.

## Régénération des pages pré-générées (FA-271) — 12 décembre 2026

Constat d'audit BUG-013, reproduit sur le build de production (`next start`) avec une base
Supabase locale : après un enregistrement dans l'administration (par exemple les réglages des
réservations), les fiches véhicule et les pages marque pré-générées (`/vehicules/[slug]`,
`/marques/[slug]`) répondaient en 500 jusqu'au déploiement suivant. Journal :
« `usePathname()` in a Client Component outside of `<Suspense>` ».

- **Cause** : avec `cacheComponents`, l'adresse de la page n'est connue qu'à la demande. Les menus
  de l'en-tête (`desktop-nav.tsx`, `mobile-nav.tsx`) et la mesure d'audience la lisaient sans
  `<Suspense>`, ce qui bloque la régénération des pages à paramètres.
- **Correction** : ces trois composants lisent l'adresse sous `<Suspense>`. Le rendu d'attente
  montre les mêmes menus, sans page signalée ; le lien de la page en cours est signalé dès que
  l'adresse arrive.
- **Garde-fou** : `tests/unit/navigation-suspense.test.ts` vérifie que tout composant de
  `src/components/site` qui lit l'adresse se protège par `<Suspense>`.
- **Vérification** : même scénario après la correction, les 7 pages pré-générées restent en 200.

## Fiche inexistante : vrai statut 404 (FA-275) — 12 décembre 2026

Audit BUG-014 : une fiche inexistante (véhicule, réservation, pièce, marque, guide) répondait 200
à sa première visite, puis 404. Avec Cache Components, une adresse que `generateStaticParams` ne
connaît pas est rendue à la demande : le squelette part aussitôt en 200, et le `notFound()` de la
page ne peut plus qu'ajouter un `noindex` (documentation Next.js, « Status codes »).

- Le proxy vérifie l'existence avant le rendu (`src/features/seo/missing-pages.ts`) : un comptage
  sur la vue publique (`vehicles_public`, `spare_parts_public`, `brands`), aucune requête pour une
  adresse sans référence valable ; pour les guides, la liste des fichiers fixée au build
  (`GUIDE_SLUGS`, `next.config.ts`).
- Fiche absente : réécriture vers `/page-introuvable`, prérendue en 404 avec l'en-tête et le pied
  du site. Un `status: 404` passé à la réécriture de l'adresse d'origine est ignoré par Next.
- Seul le chargement complet d'une page est contrôlé : une navigation interne (RSC, préchargement)
  ne fait aucune requête. Base indisponible : la page s'affiche comme avant, jamais de 404 par
  erreur.
- Coût : une requête légère (comptage, sans contenu) par chargement complet d'une fiche.
- Limite : un guide en brouillon, en production, reste une page « introuvable » en 200 avec
  `noindex` (aucun brouillon à ce jour).
- Vérifié en local (site construit) : 8 adresses inexistantes en 404 dès la première visite,
  12 pages existantes en 200, navigation interne et redirection d'une ancienne adresse intactes.
- Test : `tests/unit/fiche-inexistante-404.test.ts`.

## Session fermée refusée aussitôt (FA-276) — 12 décembre 2026

Audit BUG-017 : une session supprimée ou fermée restait acceptée jusqu'à l'expiration du jeton
d'accès (1 h au plus), car `getCurrentUser` ne vérifiait que la signature du jeton
(`getClaims`). Cas concret : des cookies copiés sur un autre appareil restaient valables après la
déconnexion de leur propriétaire.

- `getCurrentUser` valide désormais la session auprès de Supabase Auth (`getUser`) : pages, Server
  Actions et routes protégées refusent une session fermée dès la requête suivante.
- Coût : un appel à Supabase Auth par requête connectée (une seule par requête, mémorisée) ; aucun
  pour un visiteur sans session.
- Limite : l'API Supabase (PostgREST) accepte encore un jeton copié jusqu'à son expiration.
- Vérifié en local : session supprimée (personnel et client) et cookies copiés puis déconnectés
  sur l'appareil d'origine : accès coupé à la requête suivante ; navigation normale inchangée ;
  connexion, mot de passe oublié et désactivation d'un compte toujours conformes.
- Test : `tests/unit/session-revoquee.test.ts`.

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
