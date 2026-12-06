# Politique de confidentialité et de cookies – PROJET (FA-204, FA-205)

> **Projet à faire valider par un juriste**, au regard de la loi sénégalaise n° 2008-12 du
> 25 janvier 2008 sur la protection des données à caractère personnel (ou du texte qui l'aurait
> remplacée, à vérifier) et des formalités auprès de la CDP. Voir la note
> [cdp-transfert-de-donnees.md](cdp-transfert-de-donnees.md).

## 1. Responsable du traitement

FORTUNA AUTO – [À COMPLÉTER : raison sociale, adresse, NINEA, contact].

## 2. Données collectées et finalités

| Traitement                  | Données                                             | Finalité                                  | Base                       | Durée de conservation                  |
| --------------------------- | --------------------------------------------------- | ----------------------------------------- | -------------------------- | -------------------------------------- |
| Formulaire de contact       | Nom, téléphone, e-mail, message                     | Répondre à la demande                     | Demande du visiteur        | [À COMPLÉTER]                          |
| Réservation                 | Nom, prénom, téléphone, e-mail, véhicule, versement | Gérer la réservation                      | Mesures précontractuelles  | [À COMPLÉTER]                          |
| Courtage, importation       | Identité, coordonnées, critères, budget             | Traiter la demande                        | Mesures précontractuelles  | [À COMPLÉTER]                          |
| Ventes, paiements, factures | Identité, adresse, montants, justificatifs          | Exécuter la vente, obligations comptables | Contrat, obligation légale | [À COMPLÉTER – durée légale comptable] |
| Compte client               | E-mail, téléphone vérifié, mot de passe (haché)     | Suivre ses dossiers                       | Contrat                    | Durée du compte + [À COMPLÉTER]        |
| Sécurité                    | Adresse IP, journaux techniques                     | Prévenir la fraude et le spam             | Intérêt légitime           | [À COMPLÉTER]                          |

## 3. Destinataires et sous-traitants

Personnel habilité de FORTUNA AUTO (accès selon le rôle) et prestataires techniques :

| Prestataire                | Rôle                                        | Localisation des serveurs      |
| -------------------------- | ------------------------------------------- | ------------------------------ |
| Vercel                     | Hébergement du site                         | États-Unis et réseau mondial   |
| Supabase                   | Base de données, authentification, fichiers | [Région choisie – à compléter] |
| Resend                     | Envoi des e-mails                           | États-Unis                     |
| Cloudflare (Turnstile)     | Protection anti-spam des formulaires        | Réseau mondial                 |
| [Prestataire SMS/WhatsApp] | Code de vérification du téléphone           | [À COMPLÉTER]                  |

Les données sont donc transférées hors du Sénégal : [À COMPLÉTER après examen avec la CDP –
garanties, autorisation ou déclaration].

Lorsque le visiteur choisit de nous écrire sur WhatsApp, l'échange est régi par les conditions
de WhatsApp (Meta).

## 4. Droits des personnes

Droit d'accès, de rectification, d'opposition et de suppression [à confirmer selon la loi
applicable] : [À COMPLÉTER – adresse de contact]. Réclamation possible auprès de la CDP.

## 5. Sécurité

Accès limité par rôle, chiffrement des échanges (HTTPS), journal des opérations sensibles,
sauvegardes régulières.

## 6. Cookies

- Cookies strictement nécessaires uniquement : session de connexion (espace client et
  administration), protection anti-spam. Aucun consentement préalable requis [à confirmer].
- Aucun cookie publicitaire ni de mesure d'audience.

## 6 bis. Mesure d'audience (FA-217) – texte à faire valider

Vercel Web Analytics et Vercel Speed Insights mesurent l'audience et la performance du site
**sans cookie** ni traceur déposé sur l'appareil, et sans identifier le visiteur : pages
consultées (adresse sans ses paramètres), type d'appareil, navigateur, pays, vitesse
d'affichage. Mesure active en production seulement, jamais dans l'espace client ni
l'administration. [À confirmer par le juriste : absence de consentement préalable requise pour
une mesure sans cookie, mention du transfert vers Vercel (hors du Sénégal) dans la note CDP.]
