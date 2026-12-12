# Mise en production (EPIC 17 : FA-166 à FA-170, FA-174, FA-175, FA-219)

À dérouler dans l'ordre, à chaque mise en ligne (section 16 du cahier des charges). Les étapes
marquées 👤 se font dans les consoles Vercel, Supabase, Resend ou chez le registraire du domaine,
avec les comptes du propriétaire.

Avant de commencer, ouvrir **Administration → Paramètres → Mise en ligne**
(`/admin/parametres/mise-en-ligne`). Cette page liste ce qui manque dans l'application :
informations légales, acomptes, conditions, configuration du serveur.

## 1. Hébergement payant (FA-176) 👤

| Service  | Plan                                       | Pourquoi                                                                                                                  |
| -------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Vercel   | **Pro**                                    | Le plan Hobby interdit l'usage commercial. Le plan Pro ouvre les tâches planifiées horaires et les journaux sur 30 jours. |
| Supabase | **Pro**                                    | Sauvegardes quotidiennes et restauration à un instant donné. Pas de mise en pause après une semaine d'inactivité.         |
| Resend   | Gratuit au départ (3 000 e-mails par mois) | Notifications ; passer à l'offre supérieure si le volume l'exige.                                                         |

## 2. Environnements (FA-169) 👤

Trois environnements séparés (règle 12 de la section 18) :

| Environnement | Vercel                                     | Supabase                                  | `NEXT_PUBLIC_APP_ENV` |
| ------------- | ------------------------------------------ | ----------------------------------------- | --------------------- |
| Développement | `npm run dev`                              | Projet de développement ou Supabase local | `development`         |
| Préproduction | _Preview_ (chaque branche ou pull request) | Projet de **test** distinct               | `test`                |
| Production    | _Production_ (branche `main`)              | Projet de **production**                  | `production`          |

Dans Vercel, aller dans _Project → Settings → Environment Variables_. Renseigner chaque variable
de [`.env.example`](../.env.example) **séparément pour Preview et pour Production** :

- Les clés Supabase sont propres à chaque projet.
- Les secrets doivent être différents d'un environnement à l'autre.
- Générer chaque secret avec la commande suivante :
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

| Variable                                                    | Production                                                                           |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_SITE_URL`                                      | `https://<domaine final>`, sans barre finale. Absente : adresse de production Vercel |
| `NEXT_PUBLIC_APP_ENV`                                       | `production`. Seule cette valeur autorise l'indexation par les moteurs de recherche. |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Projet de production                                                                 |
| `SUPABASE_SERVICE_ROLE_KEY`                                 | Projet de production (secret, jamais préfixé `NEXT_PUBLIC_`)                         |
| `RESEND_API_KEY`, `EMAIL_FROM`                              | Domaine vérifié chez Resend (étape 4)                                                |
| `EMAIL_ADMIN_NOTIFICATIONS`                                 | Adresses de l'équipe, séparées par des virgules                                      |
| `CRON_SECRET`                                               | 32 octets aléatoires                                                                 |
| `RATE_LIMIT_SECRET`                                         | 32 octets aléatoires                                                                 |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`    | Recommandé (Cloudflare Turnstile)                                                    |
| `GOOGLE_SITE_VERIFICATION`                                  | Après l'étape 8                                                                      |

**Base de production** : appliquer les migrations de `supabase/migrations/` dans l'ordre, avec
`npx supabase link` puis `npx supabase db push`. **Ne jamais exécuter `supabase/seed.sql`** : il
contient des véhicules de démonstration. Créer ensuite le premier super administrateur avec
`scripts/create-admin.mjs` (voir [authentification](authentification.md)), puis un second.

**Clé signée des formulaires (FA-263)** : la base refuse les formulaires publics qui ne viennent
pas du site. Une fois le code déployé, enregistrer dans l'éditeur SQL de Supabase la **même
valeur** que `RATE_LIMIT_SECRET` de Vercel (Production) :

```sql
insert into private.form_signing_key (secret) values ('<valeur de RATE_LIMIT_SECRET>')
on conflict (singleton) do update set secret = excluded.secret, updated_at = now();
```

Vérifier sans afficher le secret : `select private.form_signing_key_fingerprint();` doit donner
la même empreinte que `node --env-file=.env.local scripts/empreinte-cle-formulaires.mjs`. Tout
environnement qui partage ce projet Supabase (Preview, poste local) doit utiliser la même
valeur de `RATE_LIMIT_SECRET`, sinon ses formulaires sont refusés (« Requête invalide »). Pour
changer le secret : modifier Vercel, redéployer, puis rejouer la requête ci-dessus.

Dans Supabase, ouvrir _Authentication → URL Configuration_ :

- _Site URL_ : `https://<domaine>`.
- _Redirect URLs_ : `https://<domaine>/**` (liens des e-mails sur `/auth/confirm`, retour de
  Google sur `/auth/callback`).

Les modèles d'e-mails sont dans `supabase/templates/` (voir [authentification](authentification.md),
section 6). Pour l'espace client, activer « Confirm email » puis « Allow new users to sign up »,
activer le fournisseur Google (identifiants OAuth de Google Cloud) et coller `code-client.html`
dans les modèles _Magic Link_ et _Confirm signup_. La connexion Google fonctionne sans domaine
ni SMTP ; le code par e-mail exige le SMTP de Resend sur un domaine vérifié.

## 3. Domaine et HTTPS (FA-167, FA-168) 👤

1. Dans Vercel, aller dans _Project → Settings → Domains_ et ajouter le domaine principal et
   `www`. Rediriger `www` vers le domaine principal (ou l'inverse : un seul domaine canonique).
2. Chez le registraire, créer les enregistrements DNS indiqués par Vercel : `A` ou `CNAME`.
3. Vercel émet et renouvelle automatiquement le certificat HTTPS (Let's Encrypt). HTTP est
   redirigé vers HTTPS.
4. L'application envoie l'en-tête HSTS (2 ans, sous-domaines inclus). Une fois le domaine
   stable, l'inscription sur la liste de préchargement HSTS est possible, mais elle est
   difficile à annuler : à décider plus tard.

## 4. E-mails (FA-136, critère « e-mails opérationnels ») 👤

1. Dans Resend, aller dans _Domains → Add Domain_ et ajouter les enregistrements SPF, DKIM et
   DMARC chez le registraire. Attendre le statut _Verified_.
2. Renseigner `EMAIL_FROM`, par exemple `AXIS AUTO <notifications@<domaine>>`.
3. Dans Supabase, aller dans _Authentication → SMTP Settings_ et utiliser le SMTP de Resend.
   Le SMTP intégré de Supabase est limité à quelques messages par heure.

## 5. Sauvegardes (FA-170, FA-193)

- Supabase Pro : sauvegardes quotidiennes automatiques.
- Sauvegarde indépendante : définir les secrets GitHub `SUPABASE_DB_URL` et `BACKUP_PASSPHRASE`.
  Voir [sauvegardes](sauvegardes.md).
- **Faire l'exercice de restauration** et le consigner dans [sauvegardes](sauvegardes.md).

## 6. Surveillance des erreurs (FA-171)

- Chaque erreur serveur écrit une ligne JSON `"event":"request_error"` dans les journaux Vercel.
  Pour les consulter : _Project → Logs_, niveau _Error_, puis rechercher `request_error`.
  - La ligne ne contient ni en-têtes, ni paramètres d'adresse ; e-mails et numéros sont masqués.
  - La « Référence » affichée au visiteur sur l'écran d'erreur correspond au champ `digest`.
- Alertes : _Vercel → Observability → Alerts_ (plan Pro), ou un _Log Drain_ vers un service
  externe. Le code n'a pas à changer.
- Tâches planifiées : _Vercel → Settings → Cron Jobs_ montre les dernières exécutions de
  `/api/cron/emails` et `/api/cron/reservations`.
- Performances réelles : activer _Speed Insights_ dans Vercel. Mesure de référence dans
  [qualité](qualite.md).

## 7. Préparer la production (FA-174)

- [ ] `/admin/parametres/mise-en-ligne` : **aucun point bloquant**.
- [ ] Pages légales et conditions de réservation validées par un juriste, puis saisies (FA-203,
      FA-204). Les projets de textes sont dans `docs/juridique/`.
- [ ] Note CDP et formalités accomplies (FA-205).
- [ ] Régime de TVA défini avec un comptable, puis mention fiscale saisie (FA-207).
- [ ] Numéro WhatsApp +221 78 181 30 43 confirmé.
- [ ] Logo : droits vérifiés (voir [informations du propriétaire](informations-proprietaire.md)).
- [ ] CI verte sur `main` (lint, typage, tests unitaires et base, build, E2E).
- [ ] Clé secrète Supabase renouvelée si elle a pu être exposée.

## 8. Vérifier le lancement (FA-175)

Une fois le domaine actif :

```powershell
npm.cmd run verifier:lancement -- https://<domaine>
```

Le script contrôle depuis l'extérieur :

- la redirection HTTP vers HTTPS ;
- l'accueil (disponibilité, temps de réponse, adresse canonique, indexation : aucun `noindex`) ;
- le référencement de l'accueil (FA-219) : données structurées JSON-LD valides, un seul titre
  H1, image de partage `og:image` en HTTPS qui répond bien par une image ;
- les en-têtes de sécurité ;
- `robots.txt` et le plan du site ;
- les pages publiques et légales ;
- la protection de l'administration et des tâches planifiées.

Il échoue si un contrôle bloquant ne passe pas.

Ensuite, à la main :

1. Déclarer le site aux moteurs de recherche : voir la section 9.
2. Parcours réel complet :
   1. une demande de contact, puis vérifier l'e-mail interne reçu ;
   2. une réservation : demande, paiement enregistré puis confirmé, et blocage du véhicule ;
   3. la connexion à l'espace client ;
   4. une facture émise.
3. Vérifier le journal d'activité.

Consigner chaque mise en ligne :

| Date | Version (commit) | Vérification | Par |
| ---- | ---------------- | ------------ | --- |
|      |                  |              |     |

## 9. SEO après lancement (FA-219) 👤

Le site n'est indexable qu'avec `NEXT_PUBLIC_APP_ENV=production` : avant ce réglage, `robots.txt`
refuse tout et chaque page porte `noindex, nofollow`. Ces démarches se font donc **après** la
bascule en production et la vérification de la section 8.

1. **Google Search Console** : ajouter la propriété du domaine, la valider (variable
   `GOOGLE_SITE_VERIFICATION` ou enregistrement DNS), puis soumettre
   `https://<domaine>/sitemap.xml`. Revenir quelques jours plus tard sur les rapports
   « Pages » (pages indexées ou exclues) et « Améliorations » (fil d'Ariane, FAQ).
2. **Bing Webmaster Tools** : importer la propriété depuis Search Console (ou la valider à part),
   puis soumettre le même plan du site.
3. **Google Business Profile** : créer ou revendiquer la fiche de l'entreprise. Le nom, l'adresse
   et le téléphone doivent être **exactement** ceux du site, à la lettre près : nom commercial,
   téléphone et ville dans **Paramètres → Coordonnées de l'entreprise**, adresse du point de
   vente dans **Ventes → Paramètres de facturation**. Ajouter l'adresse du site, les horaires
   (les mêmes que dans Paramètres) et des photos réelles.
4. **Informations locales du site** : dans Paramètres → Coordonnées de l'entreprise →
   « Référencement local », renseigner la ville, les horaires d'ouverture, les coordonnées GPS
   et les réseaux sociaux.
   Ils alimentent les données structurées (AutoDealer) et le titre des fiches véhicules.
5. **PageSpeed Insights** (`https://pagespeed.web.dev`) : tester l'accueil, le catalogue et une
   fiche véhicule, sur mobile. Viser le vert sur les signaux web essentiels (LCP, INP, CLS).
   Comparer avec Speed Insights dans Vercel, qui mesure les visites réelles.
6. **Test des résultats enrichis** (`https://search.google.com/test/rich-results`) : tester
   l'accueil (AutoDealer), une fiche véhicule (Car), la page Importation (FAQ) et un guide publié
   (Article). Corriger toute erreur signalée.
7. **Suivi** : publier les guides une fois validés (retirer `draft: true`, mettre `updated`), puis
   vérifier qu'ils apparaissent dans le plan du site.
