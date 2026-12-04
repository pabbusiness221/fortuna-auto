# Base de données FORTUNA AUTO (Sprint 2 – EPIC 04)

Sources : `supabase/migrations/` (une migration par domaine, chacune documentée en en-tête).
Tests : `tests/db/` (PGlite, PostgreSQL embarqué : exécutés par `npm run test`, sans Docker).

## 1. Schéma relationnel (section 13)

```mermaid
erDiagram
  profiles ||--o| customers : "1 à 0..1"
  roles ||--o{ profiles : role
  customers ||--o{ reservations : ""
  vehicles ||--o{ reservations : "≤ 1 confirmée"
  vehicles ||--|| vehicle_private : "accès restreint"
  vehicles ||--o{ vehicle_images : ""
  vehicles ||--o{ vehicle_documents : ""
  vehicles ||--o{ vehicle_history : ""
  brands ||--o{ vehicle_models : ""
  vehicle_models ||--o{ vehicles : ""
  vehicle_categories ||--o{ vehicles : ""
  imports }o--o| vehicles : "facultatif"
  imports }o--o| customers : "facultatif"
  imports ||--|| import_financials : "accès restreint"
  imports ||--o{ import_expenses : ""
  imports ||--o{ import_documents : ""
  imports ||--o{ import_status_history : ""
  customers ||--o{ brokerage_requests : ""
  brokerage_requests ||--o{ brokerage_proposals : ""
  brokerage_requests |o--o| imports : "transformée en"
  brokerage_requests |o--o| reservations : "transformée en"
  reservations |o--o| sales : "0..1"
  customers ||--o{ sales : ""
  vehicles ||--o{ sales : "≤ 1 finalisée"
  reservations ||--o{ payments : "OU"
  sales ||--o{ payments : "OU"
  payments ||--o{ refunds : ""
  currencies ||--o{ exchange_rates : ""
```

## 2. Choix de conception

| Règle                 | Mise en œuvre                                                                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Identifiants          | UUID (`gen_random_uuid()`) ; références lisibles uniques `VEH-2026-00001`, `CLI-`, `RES-`, `IMP-`, `CRT-`, `VTE-`, `PAY-`, `RMB-`                            |
| Montants              | `bigint` en plus petite unité (`*_minor`) ; décimales dans `currencies.decimals` (XOF 0, EUR 2) ; un test interdit toute colonne flottante                   |
| Multidevise           | Devise d'origine sur chaque transaction ; conversion = `exchange_rate_id` + montant converti ; taux immuables                                                |
| Devises de vente      | XOF et EUR (contrainte CHECK) ; devises d'achat : table `currencies` (⚠ n° 2 : XOF, EUR, USD, AED)                                                           |
| Téléphones            | Domaine `phone_e164` (`^\+[1-9][0-9]{7,14}$`), index pour la détection des doublons                                                                          |
| États du véhicule     | Trois axes indépendants (`publication_status`, `commercial_status`, `vehicle_private.commercial_origin`) ; transitions contrôlées par trigger et historisées |
| Données privées       | `vehicle_private` et `import_financials` (1 à 1) ; jamais dans les vues publiques                                                                            |
| Verrou de réservation | Index unique partiel `reservations (vehicle_id) where status = 'confirmed'`                                                                                  |
| Paiement              | CHECK « exactement une réservation OU une vente » ; enregistrement « En attente » puis confirmation par Comptable/Super admin ; aucune suppression           |
| Remboursement         | Lié au paiement confirmé, même devise, plafonné au montant restant, définitif                                                                                |
| Archivage             | Clés étrangères `on delete restrict` ; suppression d'un véhicule limitée aux brouillons                                                                      |
| Journal               | `activity_logs` alimenté par trigger sur 20 tables sensibles ; immuable ; lecture Super admin                                                                |
| Historiques           | `vehicle_history`, `reservation_history`, `import_status_history` (commentaire via `set_config('fortuna.status_comment', ...)`)                              |

## 3. Exposition des données

- **anon** : aucun droit sur les tables, sauf référentiels (`brands`, `vehicle_models`,
  `vehicle_categories`, `currencies`). Lecture seule des vues `vehicles_public`,
  `vehicle_images_public`, `vehicle_documents_public`, `testimonials_public`,
  `business_settings_public`. Vérifié par `tests/db/securite.test.ts` (FA-194).
- **authenticated** : politiques RLS selon la matrice de la section 10, rôle lu dans
  `profiles.role` par `private.app_role()`. Un nouveau compte est toujours « client ».
- **service_role** : contourne la RLS ; réservé aux tâches serveur identifiées. Les triggers
  métier s'appliquent quand même (paiements, remboursements, journal, taux).
- Fonctions internes dans le schéma `private`, non exposé par l'API ; toutes les fonctions
  `security definer` fixent `search_path` (vérifié par test).

## 4. Décisions prises par défaut (à valider)

| Sujet                     | Défaut                                                                                                                |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Statut « Indisponible »   | Transitions ajoutées : disponible ↔ indisponible, en importation → indisponible                                       |
| Dossier d'importation     | Étape « Annulé » ajoutée ; progression uniquement vers l'avant (étapes sautables)                                     |
| Témoignages               | Gérés par Super admin et Gestionnaire                                                                                 |
| Commission en pourcentage | Points de base (1 % = 100) pour éviter les décimales                                                                  |
| Statuts réservé / vendu   | Modifiables manuellement en Phase 1 ; réservés aux fonctions transactionnelles au Sprint 7 (réservation) et 9 (vente) |

## 5. Administration des véhicules et stockage des fichiers (Sprint 4 – EPIC 06)

Migration : `20261205091100_vehicules_administration.sql`.

| Élément             | Mise en œuvre                                                                                                                                                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Photos              | Compartiment `vehicle-images` **public** (affichage rapide par CDN) ; chemins `<id véhicule>/<uuid>.webp`, non devinables. Réduites à 2 000 px dans le navigateur, puis réencodées en WebP par le serveur (`sharp`) : métadonnées EXIF, dont la position GPS, supprimées |
| Documents           | Compartiment `vehicle-documents` **privé** ; ouverture par URL signée de 60 s (`/admin/vehicules/documents/[id]`), après contrôle de la permission ; type vérifié sur le contenu (PDF, JPEG, PNG), 4 Mo max.                                                             |
| Droits Storage      | Envoi et suppression : Super admin et Gestionnaire, dans le dossier d'un véhicule existant et non archivé. Lecture d'un document : seulement si sa fiche est visible (RLS)                                                                                               |
| Facture d'achat     | Type `purchase_invoice` : invisible du Commercial (fiche et fichier), jamais publiable (CHECK) – FA-185                                                                                                                                                                  |
| Archivage           | Fiche, photos et documents d'un véhicule archivé figés (triggers) ; suppression réservée aux brouillons, par le Super admin                                                                                                                                              |
| Couverture et ordre | Fonctions `set_vehicle_cover` et `reorder_vehicle_images` (transaction unique, droits de l'appelant)                                                                                                                                                                     |
| Liste               | Vue `vehicles_admin_list` (`security_invoker` : la RLS s'applique ; interdite à l'anonyme)                                                                                                                                                                               |
| Transitions         | Tables `PUBLICATION_TRANSITIONS` et `COMMERCIAL_TRANSITIONS` (TS) vérifiées par test contre le trigger, pour chaque couple d'états                                                                                                                                       |

Décisions par défaut (à valider) :

| Sujet                              | Défaut                                                                                                                    |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Photos publiques                   | Une photo n'est pas une donnée privée ; celles d'un brouillon ne sont accessibles qu'à qui connaît leur adresse aléatoire |
| Limite de fichier                  | 4 Mo par envoi (limite de requête de l'hébergement Vercel : 4,5 Mo)                                                       |
| Publication sans photo             | Autorisée, avec un avertissement dans l'interface                                                                         |
| Kilométrage                        | Obligatoire pour un véhicule d'occasion                                                                                   |
| Suppression des marques et modèles | Jamais : désactivation (ils restent affichés sur les véhicules existants)                                                 |
