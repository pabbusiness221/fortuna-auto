# Note de cadrage – Hébergement hors du Sénégal et formalités CDP (FA-205)

> Décision ouverte n° 9 (section 21). Note préparatoire destinée au juriste et, le cas
> échéant, à la Commission de protection des données personnelles (CDP). Ce n'est pas un
> avis juridique.

## 1. Constat

La plateforme repose sur des prestataires dont les serveurs sont situés hors du Sénégal
(section 14.4). Les données de clients (identité, téléphone, e-mail, dossiers de réservation,
d'importation et de vente) y seront stockées ou y transiteront.

## 2. Flux de données prévus

| Prestataire                                                 | Données concernées                         | Localisation                             | Phase |
| ----------------------------------------------------------- | ------------------------------------------ | ---------------------------------------- | ----- |
| Vercel (hébergement applicatif)                             | Requêtes, journaux techniques, adresses IP | États-Unis / réseau mondial              | 1     |
| Supabase (base, authentification, fichiers)                 | Toutes les données métier                  | Région à choisir à la création du projet | 1     |
| Cloudflare Turnstile (anti-spam)                            | Signaux techniques du navigateur           | Réseau mondial                           | 1     |
| Resend (e-mails transactionnels)                            | Nom, e-mail, contenu des notifications     | États-Unis                               | 2     |
| Prestataire SMS ou WhatsApp (code de vérification)          | Numéro de téléphone                        | À déterminer                             | 2     |
| GitHub (sauvegardes chiffrées AES-256, docs/sauvegardes.md) | Copie chiffrée de la base                  | États-Unis                               | 1     |

## 3. Choix techniques qui réduisent l'exposition

- **Région Supabase** : choisir une région européenne (par exemple Paris `eu-west-3` ou
  Francfort `eu-central-1`) : meilleure latence depuis Dakar que les régions américaines et
  cadre de protection connu. Ce choix est définitif pour un projet : à arrêter **avant le
  Sprint 2** pour l'environnement de production.
- Données minimales : téléphone et nom suffisent pour une demande ; e-mail facultatif.
- Données sensibles absentes (pas de pièce d'identité stockée en Phase 1).
- Accès restreint par rôle (RLS) et journal d'activité.

## 4. Questions à trancher avec le juriste / la CDP

1. Quelle formalité préalable s'applique (déclaration ou demande d'autorisation) pour les
   traitements de la plateforme ?
2. Le transfert vers les États-Unis et l'Union européenne requiert-il une autorisation
   spécifique de la CDP, et sous quelles garanties (clauses contractuelles, engagements des
   prestataires) ?
3. Quelles durées de conservation retenir pour chaque traitement ?
4. Faut-il désigner un correspondant à la protection des données ?

## 5. Calendrier proposé

- Sprint 1 : transmission de cette note au juriste.
- Avant le Sprint 2 : choix de la région Supabase de production.
- Avant la mise en ligne de la Phase 1 (fin du Sprint 5) : formalités accomplies et politique
  de confidentialité validée.
