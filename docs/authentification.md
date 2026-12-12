# Authentification et permissions (Sprint 3 – EPIC 05)

## 1. Vue d'ensemble

| Couche                      | Fichier                                                | Rôle                                                                                                                             |
| --------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Proxy (ex-middleware)       | `src/proxy.ts`                                         | Rafraîchit la session Supabase ; redirection **optimiste** de `/admin/*` et `/compte/*` vers `/connexion?suivant=…` sans session |
| Couche d'accès à la session | `src/features/auth/session.ts`                         | `getCurrentUser` (une lecture par requête), `requireUser`, `requireStaff`, `requirePermission`, `authorizeAction`                |
| Matrice                     | `src/features/auth/permissions.ts`                     | Copie TS de `public.role_permissions` ; `can(role, domaine, niveau)`, `canSeeCosts`                                              |
| Base de données             | migrations RLS + `20261205091000_authentification.sql` | RLS selon la matrice ; garde-fous sur les rôles et l'activation                                                                  |

Les permissions sont appliquées **côté serveur ET en base** : une page ou une action vérifie la
permission avant d'agir, puis PostgreSQL l'applique de nouveau (RLS, triggers). Le menu filtré
n'est qu'un confort d'affichage. Un test (`tests/db/comptes.test.ts`) vérifie que la matrice TS et
la table sont identiques.

## 2. Parcours

| Ticket | Parcours                                                                              | Route                                                 |
| ------ | ------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| FA-045 | Connexion e-mail + mot de passe ; retour vers `suivant` (chemins internes uniquement) | `/connexion`                                          |
| FA-046 | Déconnexion de l'appareil courant                                                     | bouton du menu d'administration                       |
| FA-047 | Demande de lien → `/auth/confirm` (jeton vérifié côté serveur) → nouveau mot de passe | `/mot-de-passe-oublie`, `/reinitialiser-mot-de-passe` |
| FA-048 | Nom et téléphone (normalisé E.164) ; changement de mot de passe                       | `/admin/profil`                                       |
| FA-053 | Invitation par e-mail, changement de rôle, désactivation/réactivation                 | `/admin/utilisateurs`                                 |

Messages d'erreur génériques : on ne révèle jamais si une adresse possède un compte.

## 3. Sessions (FA-052)

- Jeton d'accès d'une heure, renouvelé par le proxy (rotation des jetons de rafraîchissement).
- `getCurrentUser` relit le profil à chaque requête (aucun cache entre requêtes) : un compte
  désactivé ou un rôle retiré prend effet immédiatement, et `private.app_role()` renvoie `null`
  pour un compte désactivé, ce qui coupe toute la RLS.
- La désactivation bloque aussi la connexion dans Supabase Auth (`ban_duration`).
- Session validée par Supabase Auth à chaque requête connectée (`getUser`, FA-276) : une
  session fermée (déconnexion, suppression) est refusée dès la requête suivante, même si ses
  cookies ont été copiés sur un autre appareil. Le proxy, lui, ne fait qu'un contrôle optimiste
  du jeton (`getClaims`). Limite : un jeton copié reste accepté par l'API Supabase elle-même
  (PostgREST) jusqu'à son expiration ; seule une durée de jeton plus courte, dans le tableau de
  bord Supabase, réduirait cette fenêtre.
- Durée maximale et expiration après inactivité (`auth.sessions.timebox` / `inactivity_timeout`) :
  disponibles sur le plan payant Supabase. Valeurs proposées : 7 jours / 8 heures, à activer
  lors de la souscription (FA-176).

## 4. Règles sur les comptes

- Espace client : le compte est créé à la première connexion sur `/inscription`, avec Google
  (FA-245) ou par code reçu par e-mail. Il exige « Allow new users to sign up » activé dans
  Supabase. Sans session, `/compte` mène à `/inscription`, `/admin` à `/connexion`.
- Connexion Google : `/auth/google` lance la connexion, `/auth/callback` ouvre la session puis
  rattache les dossiers soumis avec la même adresse (Google garantit qu'elle appartient au client).
  Elle est réservée aux clients : un compte du personnel est déconnecté de cet appareil et renvoyé
  vers `/connexion` (mot de passe) ; un compte désactivé n'ouvre aucune session.
- Tout compte est créé « client » ; seul un super administrateur attribue un rôle.
- Il reste toujours au moins un super administrateur actif (trigger, même en `service_role`).
- On ne modifie ni son propre rôle ni sa propre activation (contrôle serveur).
- Un compte n'est jamais supprimé : il est désactivé (archivage).
- Mot de passe : 10 caractères minimum, lettres et chiffres (config Supabase et Zod alignées).

## 5. Clé service_role

Utilisée uniquement par `src/lib/supabase/admin.ts` (module `server-only`) pour les tâches
identifiées de FA-053 : invitation, lecture des adresses e-mail, blocage de connexion ; et par
`scripts/create-admin.mjs`. Les changements de rôle et d'activation passent par la session du
super administrateur, pour que la RLS, les triggers et le journal s'appliquent.

## 6. Mise en service

1. Supabase hébergé → _Authentication_ :
   - _Sign In / Providers_ : **activer « Confirm email » avant** « Allow new users to sign up »
     (création des comptes clients ; un compte créé ainsi est toujours « client »). Sans
     confirmation, une inscription par mot de passe via l'API publique obtiendrait une adresse
     « vérifiée » sans preuve et pourrait se faire rattacher les dossiers d'un autre client.
     Mot de passe 10 caractères, lettres et chiffres ;
   - _Sign In / Providers → Google_ (FA-245) : activer, puis saisir l'identifiant et le secret du
     client OAuth créé dans Google Cloud (_APIs & Services → Credentials → OAuth client ID_, type
     « Web application »). Dans Google Cloud, _Authorized redirect URIs_ =
     `https://<projet>.supabase.co/auth/v1/callback` ; écran de consentement : nom « AXIS
     AUTO », portées `openid`, `email`, `profile` uniquement (pas de validation Google requise) ;
   - _URL Configuration_ : Site URL = URL du site ; Redirect URLs = `https://<domaine>/**` (le
     retour de Google arrive sur `/auth/callback` de l'adresse où le client a cliqué) ;
   - _Email Templates_ : copier `supabase/templates/recuperation.html` (Reset password),
     `invitation.html` (Invite user) et `code-client.html` dans **Magic Link** et **Confirm
     signup** : il affiche le code `{{ .Token }}` que le client saisit dans l'espace client ;
   - _SMTP_ : brancher Resend (Sprint 6, FA-136). Sans SMTP personnalisé, Supabase limite
     fortement le nombre d'e-mails et, sur le plan gratuit, **refuse les modèles personnalisés** :
     le modèle par défaut ne pointe pas vers `/auth/confirm`, donc les liens d'invitation et de
     récupération ne fonctionnent qu'une fois le SMTP et les modèles en place.
   - Réglages Auth (inscriptions, confirmation, mot de passe, URL) : `npx.cmd supabase config push`
     (le fournisseur Google se règle dans le tableau de bord, pas par `config.jsonc`)
     après `supabase login` et `supabase link`.
2. Créer le premier super administrateur :

   ```powershell
   node --env-file=.env.local scripts/create-admin.mjs --email prenom@exemple.com --nom "Prénom Nom"
   ```

   Tant qu'aucun SMTP n'est configuré, ajouter `--sans-email` : le lien d'invitation (usage
   unique, valable une heure) s'affiche dans le terminal au lieu d'être envoyé.

3. Se connecter via le lien reçu, choisir un mot de passe, puis inviter les autres membres
   depuis `/admin/utilisateurs`.

## 7. Décisions par défaut (à valider)

| Sujet                             | Défaut appliqué                                                                                                                                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| n° 1 – Authentification client    | E-mail + mot de passe (proposition), déjà opérationnel pour tous les comptes. Le code à usage unique (SMS ou WhatsApp) pour rattacher les dossiers est reporté au Sprint 7, le canal dépendant du coût |
| n° 6 – Matrice de permissions     | Matrice proposée appliquée telle quelle                                                                                                                                                                |
| Création des comptes du personnel | Invitation par e-mail (la personne choisit son mot de passe) ; aucun mot de passe transmis par l'administrateur                                                                                        |
| Double authentification (MFA)     | Non activée (plan payant) ; recommandée pour le super administrateur avant la production                                                                                                               |
| Anti-robot sur la connexion       | Limites de Supabase Auth (30 tentatives / 5 min / IP) ; Turnstile ajouté avec les formulaires publics (Sprint 5, FA-188)                                                                               |
