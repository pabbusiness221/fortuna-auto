# Guide d'administration (FA-173)

Guide d'utilisation quotidienne de l'administration (`/admin`), par rôle. Les droits détaillés
sont dans la matrice de la section 10, appliquée telle quelle (voir [authentification](authentification.md)).
Chaque écran n'affiche que ce que le rôle connecté a le droit de voir. La base de données
revérifie chaque opération, même si un bouton apparaissait par erreur.

## Les rôles

| Rôle                     | Travail principal                                                                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Super administrateur** | Tout, plus les comptes du personnel, les paramètres, le journal d'activité et la mise en ligne                                                                |
| **Gestionnaire**         | Catalogue (véhicules, pièces, témoignages), réservations, importations ; consulte clients, courtage, ventes, dépenses, coûts et marges                        |
| **Commercial**           | Demandes du site, clients, réservations, courtage, création des ventes, enregistrement des paiements (en attente) ; ne voit ni les prix d'achat ni les marges |
| **Comptable**            | Confirmation des paiements, remboursements, finalisation des ventes, reçus et factures, prix d'achat, dépenses, taux de change, exports                       |

## Tâches courantes

### Publier un véhicule (Gestionnaire)

1. Aller dans **Véhicules → Nouveau**. Remplir la fiche : prix de vente, devise, état, origine.
   Le prix d'achat est enregistré à part, par le Comptable ou le Super administrateur ; le
   Gestionnaire le consulte. Il reste invisible pour le public et le Commercial.
2. Ajouter les photos, puis choisir la photo de couverture. Ajouter les documents publics si
   besoin.
3. **Publier**. Le véhicule apparaît aussitôt sur le site. Un véhicule ne se supprime pas : il se
   dépublie ou s'archive. Seul un brouillon jamais publié peut être supprimé, par le Super
   administrateur.

### Gérer le catalogue des pièces détachées (Gestionnaire)

1. Aller dans **Pièces détachées → Nouvelle pièce**. Renseigner le nom, la catégorie, la marque
   compatible (ou « toutes marques »), la compatibilité, l'état et la quantité en stock. Le prix
   est facultatif : sans prix, le site affiche « Prix sur demande ».
2. Ajouter les photos : la première sert de couverture. Les flèches changent l'ordre.
3. **Publier au catalogue**. Le site n'affiche jamais la quantité, seulement la disponibilité :
   « En stock » (quantité positive), « Sur commande » (stock nul, pièce commandable) ou
   « Épuisé ». Mettre la quantité à jour à chaque entrée ou sortie de stock.
4. Une pièce ne se supprime pas : elle se retire du catalogue ou s'archive. Seul un brouillon
   peut être supprimé, par le Super administrateur. Les catégories se gèrent depuis le bouton
   **Catégories** de la liste.

Sous chaque fiche, le visiteur trouve le formulaire de demande prérempli : la demande arrive
dans **Demandes du site** avec la référence de la pièce (« Pièce du catalogue : PCE-… »).

### Réservations de pièces (Commercial, Gestionnaire)

Une pièce en stock ou sur commande peut être réservée en ligne (bouton **Réserver cette
pièce** de la fiche), sans paiement : quantité (10 au plus), retrait au point de vente ou
livraison avec l'adresse du client. Elle arrive dans **Réservations de pièces**, statut
« En attente », et l'équipe est prévenue par e-mail.

1. **Confirmer** : indiquer le prix unitaire (prérempli s'il était affiché), les frais de
   livraison pour une livraison (0 s'ils sont offerts) et la date limite de retrait ou de
   livraison. **Le stock est déduit à ce moment-là** ; la confirmation est refusée si le stock
   est insuffisant (pièce sur commande : mettre le stock à jour à réception, puis confirmer).
2. **Pièce remise au client** une fois la pièce retirée ou livrée.
3. **Annuler** (motif obligatoire) : une réservation confirmée rend sa quantité au stock.
4. Une réservation confirmée non remise à la date limite expire d'elle-même et rend son stock.

Le client reçoit un e-mail à la réception, à la confirmation, à l'annulation et à
l'expiration, s'il a donné son adresse. S'il a un compte, il suit ses réservations dans son
espace client (« Mes réservations de pièces ») : statut, prix, frais, total et date limite.

### Traiter une demande du site (Commercial)

**Demandes du site** regroupe les messages de contact, les demandes de pièces détachées (badge
« Pièce détachée », filtre « Pièces détachées ») et les demandes d'importation et de courtage.
Une demande de pièce indique le véhicule, la pièce recherchée et les précisions du visiteur.
Pour chaque demande :

1. Ouvrir la fiche client. Les doublons sont signalés : les fusionner plutôt que créer un
   second client.
2. Répondre par téléphone ou WhatsApp, puis noter l'échange dans la fiche.

### Réservation avec acompte (Commercial, puis Comptable)

1. Une demande arrive « En attente ». La passer **En attente de paiement** : le délai de
   paiement démarre.
2. Le client paie (Wave, Orange Money, espèces, virement). Le Commercial **enregistre** le
   paiement, avec la référence de transaction et le justificatif.
3. Le Comptable **confirme** le paiement. Un paiement confirmé ne se modifie plus.
4. Le Commercial **confirme** la réservation (la durée de validité doit être réglée dans les
   paramètres des réservations). Le véhicule passe « Réservé ».
5. Documents, émis à la demande par le bouton **Émettre** : la confirmation de réservation depuis
   la réservation, le reçu de l'acompte par le Comptable depuis le paiement. Chaque type a sa
   numérotation continue.
6. Sans suite à l'échéance, la réservation **expire** automatiquement et le véhicule redevient
   disponible.
7. Une annulation exige un motif. Le remboursement de l'acompte est réservé au Comptable : il
   est plafonné au montant payé et se fait dans la même devise. Le paiement reste « Confirmé »,
   avec la mention « Remboursé » ou « Remboursé en partie ». Dans son espace, le client voit le
   montant et la date du remboursement, jamais le motif ni l'auteur.

### Vente (Commercial, puis Comptable)

1. Le Commercial ouvre **Ventes → Nouvelle** : choisir le client et le véhicule. Un seul
   brouillon est possible par véhicule. L'acompte d'une réservation d'origine est repris.
2. Le Commercial enregistre les paiements. Le Comptable les confirme.
3. Le Comptable **finalise** une fois le prix encaissé en totalité (réglage par défaut). Le
   véhicule passe « Vendu ».
4. Le Comptable émet ensuite la facture (**Émettre : facture**), avec une numérotation continue.
   Il faut d'abord renseigner, dans les paramètres de facturation (Super administrateur), la
   raison sociale, le NINEA, le RCCM, l'adresse et la mention fiscale.

Le Gestionnaire consulte les ventes sans les modifier.

### Importation (Gestionnaire) et courtage (Commercial)

- **Importations** (Gestionnaire) : suivre les étapes (chaque changement est historisé) et saisir les dépenses
  dans leur devise. Le taux de change est figé à la saisie, et le coût de revient est calculé.
- **Courtage** (Commercial ; le Gestionnaire consulte) : enregistrer les propositions faites au
  client. Une demande acceptée se
  transforme en opération. Chaque demande a un type : **Recherche** (formulaire de `/courtage`)
  ou **Importation** (formulaire de `/importation`, FA-246). Même traitement ; le filtre « Type »
  de la liste les sépare, et une demande d'importation acceptée se transforme en dossier
  d'importation.

### Fin de mois (Comptable, Super administrateur)

- **Tableau de bord** : choisir la période. On y trouve le chiffre d'affaires par devise, les
  acomptes, les paiements en attente, les dépenses et les marges (pour les rôles autorisés).
- **Exports** (ventes, dépenses, paiements) : fichiers CSV pour Excel, en français (`;` et
  virgule décimale). Dans l'export des paiements, retirer la colonne « Remboursé » de la colonne
  « Montant » pour obtenir la somme gardée.
- **Taux de change** : saisis par le Comptable, datés.

## Super administrateur

| Écran                          | Usage                                                                                                                                                                                                                   |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Utilisateurs**               | Inviter un membre du personnel (e-mail d'invitation), changer son rôle, désactiver un compte. Un compte désactivé est bloqué dès sa requête suivante. Le dernier super administrateur actif ne peut pas être désactivé. |
| **Paramètres**                 | Coordonnées affichées sur le site. Liens vers les réglages de chaque module : facturation et mentions légales, réservations, importations.                                                                              |
| **Paramètres → Mise en ligne** | Points bloquants avant l'ouverture au public.                                                                                                                                                                           |
| **Témoignages**                | Saisir, publier ou archiver des avis réels. Ne jamais inventer d'avis.                                                                                                                                                  |
| **Journal d'activité**         | Qui a fait quoi et quand, avec les champs modifiés. Personne ne peut le modifier ni le supprimer.                                                                                                                       |

## Bonnes pratiques

- **Un compte par personne**, jamais de compte partagé : le journal identifie l'auteur de
  chaque opération.
- Mot de passe propre à l'administration ; signaler toute connexion suspecte au super
  administrateur.
- Ne jamais transmettre une clé ou un mot de passe par WhatsApp ou par e-mail.
- En cas d'erreur à l'écran, noter la **Référence** affichée et la transmettre : elle permet de
  retrouver l'erreur dans les journaux (voir [mise en production](mise-en-production.md), étape 6).
