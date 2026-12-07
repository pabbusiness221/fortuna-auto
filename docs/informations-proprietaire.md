# Informations et décisions attendues du propriétaire (FA-208, section 21)

Tant qu'une information manque, une valeur `PROVISOIRE` est utilisée
(`src/lib/business-defaults.ts`, puis table `business_settings` à partir du Sprint 2).

## 1. Informations légales et commerciales (section 1.1 bis) – FA-208

| Information                                               | Utilisation                      | Statut        |
| --------------------------------------------------------- | -------------------------------- | ------------- |
| Raison sociale et forme juridique                         | Mentions légales, factures       | ☐ À fournir   |
| NINEA                                                     | Mentions légales, factures       | ☐ À fournir   |
| RCCM                                                      | Mentions légales, factures       | ☐ À fournir   |
| Adresse du point de vente                                 | Retrait, contact, factures       | ☐ À fournir   |
| Horaires d'ouverture                                      | Retrait, contact                 | ☐ À fournir   |
| Comptes Wave et Orange Money professionnels               | Paiement des versements          | ☐ À fournir   |
| Fichier original du logo (SVG ou PNG transparent HD)      | Déclinaisons, favicon, documents | ☐ À fournir   |
| Confirmation du numéro +221 78 181 30 43 (WhatsApp actif) | Liens WhatsApp et appel          | ☐ À confirmer |
| E-mail professionnel de contact                           | Mentions légales, notifications  | ☐ À fournir   |
| Nom du directeur de la publication                        | Mentions légales                 | ☐ À fournir   |

## 2. Décisions ouvertes

| N°  | Question                                   | Proposition par défaut appliquée                                | Échéance                           |
| --- | ------------------------------------------ | --------------------------------------------------------------- | ---------------------------------- |
| 7   | Livraison en trois phases                  | Appliquée (Sprint 0)                                            | ✅ par défaut                      |
| 3   | Montant de l'acompte (FCFA, euro, paliers) | **Aucune valeur inventée** : paramètre vide à renseigner        | Sprint 1                           |
| 4   | Acompte ou arrhes                          | Projet de conditions avec les deux options (`docs/juridique/`)  | Sprint 1                           |
| 9   | Hébergement hors du Sénégal, CDP           | Note de cadrage ; région Supabase européenne proposée           | Sprint 1 (région : avant Sprint 2) |
| 10  | Informations légales (tableau 1)           | Valeurs `PROVISOIRE`                                            | Sprint 1                           |
| 2   | Devises d'achat (importations)             | XOF, EUR, USD, AED                                              | Sprint 2                           |
| 5   | Source des taux de change                  | Saisie manuelle datée par le Comptable                          | Sprint 2                           |
| 1   | Authentification client et canal du code   | E-mail + mot de passe appliqué ; code SMS/WhatsApp au Sprint 7  | Sprint 3                           |
| 6   | Matrice des permissions                    | Matrice de la section 10 appliquée (`docs/authentification.md`) | Sprint 3                           |

Sprint 3 – à fournir : l'adresse e-mail et le nom du premier super administrateur (création par
`scripts/create-admin.mjs`, voir `docs/authentification.md`).

## 3. Point d'attention – logo

Le logo transmis représente un véhicule portant l'emblème d'un constructeur (étoile
Mercedes-Benz). L'usage d'une marque tierce dans un logo commercial est à faire vérifier ;
une version sans emblème identifiable peut être demandée au graphiste avec le fichier original.
