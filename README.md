# AXIS AUTO

> Roulez vers un avenir meilleur

Plateforme web d'AXIS AUTO : vente, courtage, importation automobile et pièces détachées au Sénégal.
La référence fonctionnelle et technique est le **Cahier des charges v2.1** (tickets FA-001 à FA-208).

## Stack

| Domaine           | Outil                                                       |
| ----------------- | ----------------------------------------------------------- |
| Application       | Next.js 16 (App Router), React 19, TypeScript strict        |
| Styles            | Tailwind CSS 4, shadcn/ui                                   |
| Données           | Supabase : PostgreSQL, Auth, RLS, Storage, fonctions SQL    |
| Formulaires       | Zod, React Hook Form                                        |
| E-mails           | Resend (Sprint 6)                                           |
| Tâches planifiées | pg_cron ou Vercel Cron (Sprint 7)                           |
| Tests             | Vitest (unitaires), Playwright (E2E, mobile + desktop)      |
| Hébergement       | Vercel (Pro en production), Supabase (payant en production) |

## Prérequis

- Node.js 24 et npm 11
- [Docker Desktop](https://www.docker.com/products/docker-desktop/), nécessaire à Supabase en local
- Git

> **Windows / PowerShell** : si `npm` affiche « l'exécution de scripts est désactivée sur ce
> système », utilisez `npm.cmd` à la place de `npm` (par exemple `npm.cmd run dev`), ou
> autorisez les scripts locaux pour votre compte :
> `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

## Documentation

- [Charte graphique](docs/charte-graphique.md) – page de validation : http://localhost:3000/charte
- [Informations et décisions attendues du propriétaire](docs/informations-proprietaire.md)
- [Projets de textes juridiques](docs/juridique/README.md)
- [Base de données : schéma, sécurité, décisions](docs/base-de-donnees.md)
- [Authentification, sessions et permissions ; création du premier administrateur](docs/authentification.md)
- [Règles des migrations SQL](supabase/migrations/README.md)
- [Sauvegardes et restauration](docs/sauvegardes.md)
- [Qualité, audit de sécurité et performances](docs/qualite.md)
- [Mise en production : Vercel, domaine, HTTPS, e-mails, vérification](docs/mise-en-production.md)
- [Guide d'administration par rôle](docs/administration.md)

## Installation (FA-172)

```powershell
npm install
Copy-Item .env.example .env.local
npx playwright install chromium
```

### Supabase en local

```powershell
npm run db:start
```

La commande affiche l'URL de l'API et la clé `anon` : reportez-les dans `.env.local`
(`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`). Studio est disponible sur
http://127.0.0.1:54323.

| Commande                       | Rôle                                                                 |
| ------------------------------ | -------------------------------------------------------------------- |
| `npm run db:start` / `db:stop` | Démarrer / arrêter la stack Supabase locale                          |
| `npm run db:reset`             | Recréer la base locale : migrations puis `supabase/seed.sql`         |
| `npm run db:new -- <nom>`      | Créer une migration versionnée dans `supabase/migrations/`           |
| `npm run db:types`             | Générer les types TypeScript de la base dans `src/types/database.ts` |

### Lancer l'application

```powershell
npm run dev
```

Puis ouvrir http://localhost:3000.

## Qualité

| Commande                          | Rôle                                                                 |
| --------------------------------- | -------------------------------------------------------------------- |
| `npm run lint`                    | ESLint                                                               |
| `npm run format` / `format:check` | Prettier (avec tri des classes Tailwind)                             |
| `npm run typecheck`               | Vérification TypeScript                                              |
| `npm run test`                    | Vitest : tests unitaires et tests de la base (PGlite, sans Docker)   |
| `npm run test:e2e`                | Tests Playwright (build de production puis serveur sur le port 3100) |
| `npm run check`                   | Format, lint, typage et tests unitaires en une commande              |

La CI GitHub Actions (`.github/workflows/ci.yml`) exécute ces contrôles, le build et les E2E à
chaque push sur `main` et à chaque pull request.

## Structure (section 12 du cahier des charges)

```text
public/            images, logos (provisoires), icônes
src/app/           routes : (public), (auth), (customer), admin, api/cron
src/components/    ui (shadcn), layout, vehicles, forms, dashboard
src/features/      logique métier par domaine (vehicles, imports, brokerage, ...)
src/services/      accès aux services externes (Resend, captcha, ...)
src/lib/           configuration partagée (env, clients Supabase)
src/schemas/       schémas Zod
src/types/ utils/ hooks/
supabase/          config.jsonc, migrations/ (versionnées et documentées), functions/, seed.sql
tests/unit/        Vitest
tests/e2e/         Playwright
```

Règles : la logique métier reste hors des composants graphiques ; le site public ne lit que
les vues publiques (`vehicles_public`) ; la clé `service_role` n'est jamais importée côté client.

## Environnements (FA-009)

| Environnement        | Application                          | Base                          | Plan                                      |
| -------------------- | ------------------------------------ | ----------------------------- | ----------------------------------------- |
| Développement        | `npm run dev`                        | Supabase local (Docker)       | Gratuit                                   |
| Test / préproduction | Vercel Preview (chaque pull request) | Projet Supabase de test       | Gratuit (pas d'exploitation commerciale)  |
| Production           | Vercel Production (branche `main`)   | Projet Supabase de production | **Vercel Pro + Supabase payant** (FA-176) |

`NEXT_PUBLIC_APP_ENV` indique l'environnement (`development`, `test`, `production`).

## Déploiement (FA-166 à FA-175)

Procédure complète dans [docs/mise-en-production.md](docs/mise-en-production.md) : plans payants,
variables par environnement, domaine et HTTPS, e-mails, sauvegardes, surveillance des erreurs.
Avant l'ouverture au public :

- `/admin/parametres/mise-en-ligne` ne doit afficher aucun point bloquant ;
- `npm run verifier:lancement -- https://<domaine>` doit réussir.

## Informations provisoires

Les informations de l'entreprise se saisissent dans l'administration (`business_settings`) :
coordonnées dans **Paramètres**, informations légales dans **Ventes → Paramètres**, acomptes et
conditions dans **Réservations → Paramètres**. Tant qu'elles manquent :

- les pages légales affichent « à compléter » ;
- la page **Mise en ligne** les signale comme bloquantes.

Les logos de `public/logos/` sont provisoires, sauf l'image du logo complet transmise.
