# Charte graphique FORTUNA AUTO (Sprint 1 – EPIC 02)

Référence visuelle : page interne `/charte` (désactivée en production), sources dans
`src/app/globals.css`, `src/lib/brand.ts` et `src/components/`.

## 1. Logo (FA-011, FA-012, FA-017)

| Déclinaison         | Fichier / composant                                                                                                                         | Usage                                         | Statut                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ---------------------- |
| Logo complet        | `public/logos/fortuna-auto-logo-complet.jpg` (original transmis, non modifié) ; dérivé web `.webp` ; `fortuna-auto-logo-email.png` (600 px) | Bannière, connexion admin, documents, e-mails | Officiel (capture JPG) |
| Logotype horizontal | `<Logo variant="wordmark" />`                                                                                                               | En-tête, pied de page                         | **Provisoire**         |
| Icône de marque     | `public/logos/fortuna-auto-icone.svg`, `<Logo variant="icon" />`                                                                            | Favicon, application mobile, avatar           | **Provisoire**         |
| Favicon et icônes   | `src/app/icon.svg`, `src/app/apple-icon.png`, `public/icons/icon-192.png`, `icon-512.png`, `src/app/manifest.ts`                            | Navigateurs, écran d'accueil mobile           | **Provisoire**         |

Règles :

- Le logo complet a un fond blanc : il se pose uniquement sur fond clair, ou dans un cartouche
  blanc sur fond noir.
- Zone de protection : au moins la hauteur du mot « AUTO » autour du logo.
- Ne pas déformer, recolorer, ni ajouter d'ombre ou d'effet.
- Les dérivés sont régénérés par `node scripts/prepare-logos.mjs` dès réception du fichier
  original (vectoriel SVG ou PNG transparent haute définition).

> ⚠ Le logo transmis représente un véhicule portant l'emblème d'un constructeur (étoile
> Mercedes-Benz). L'usage d'une marque tierce dans un logo commercial doit être vérifié
> (droit des marques) avant la mise en production.

## 2. Couleurs (FA-013, FA-235)

Palette alignée sur la maquette de référence (FA-235) : noir, or en dégradé, fonds clairs chauds.

| Token Tailwind     | Code    | Usage                                                                       |
| ------------------ | ------- | --------------------------------------------------------------------------- |
| `brand-black`      | #111111 | Texte, boutons principaux, bandeaux de titre, pied de page                  |
| `brand-gold`       | #D3AC41 | Accents de marque, filets, focus — **jamais en texte sur fond clair**       |
| `brand-champagne`  | #E3C566 | Début du dégradé doré, statut « Disponible »                                |
| `brand-white`      | #FFFFFF | Fonds, texte sur fond sombre                                                |
| `brand-gray-light` | #F4F3F0 | Sections secondaires                                                        |
| `brand-gray-dark`  | #292929 | Texte secondaire, surfaces secondaires                                      |
| `brand-gold-deep`  | #8A6000 | _Ajout d'accessibilité_ : petits textes et icônes dorés sur fond clair (AA) |

Utilitaires (`globals.css`) :

- `bg-gold-gradient` : or en dégradé (#E3C566 → #D3AC41 → #AC7D1B), pour les appels à l'action
  (téléphone de l'en-tête, bouton `variant="gold"`).
- `text-gold-gradient` : mot mis en avant en or dégradé ; sur fond clair, le dégradé est assombri
  (#B08A2A → #8A6000) pour garder un contraste de 3:1 sur les grands titres.
- `shadow-gold` : halo doré des cartes au survol et des cartouches mis en avant.

- L'or est un **accent** : il ne couvre jamais une grande surface (pas de fond doré de section).
- Contrastes vérifiés automatiquement (WCAG AA, 4,5:1) par `tests/unit/brand.test.ts`.
- Les variables shadcn/ui (`--primary`, `--ring`…) sont alignées sur cette palette ; la classe
  `.dark` sur un conteneur bascule ses composants en version sombre (boutons dorés).

## 3. Typographies (FA-014, FA-235)

| Rôle              | Police                   | Classe                   |
| ----------------- | ------------------------ | ------------------------ |
| Titres            | Playfair Display 600-700 | `font-display`           |
| Texte courant     | Inter                    | `font-sans` (par défaut) |
| Slogan uniquement | Great Vibes              | `font-script`            |

Polices servies par `next/font` (auto-hébergées, aucune requête vers Google côté visiteur),
Playfair Display et Inter sont préchargées ; Great Vibes, réservée au slogan (en écho au slogan
manuscrit du logo officiel), ne l'est pas.
Le logo est conservé tel quel (FA-235) : le logotype horizontal reste un SVG (FA-227, contours
d'Archivo italique déjà dessinés, or #C99A32), sans police à télécharger.
Tailles minimales sur mobile : 16 px pour le texte courant, 12 px pour les mentions.

## 4. Espacements (FA-015)

| Utilitaire        | Valeur                                                                    |
| ----------------- | ------------------------------------------------------------------------- |
| `container-page`  | largeur max 80 rem (1 280 px), marges 20 px (mobile) / 32 px (≥ 1 024 px) |
| `section-y`       | 64 px (mobile) / 96 px (≥ 768 px) entre le haut et le bas d'une section   |
| Grilles de cartes | `gap-6` (24 px)                                                           |
| Rayon             | 8 px (boutons, champs), 12 px (cartes), 16 px (cartouches)                |

Composant `<Section tone="light | muted | dark">` : alternance blanc / gris clair / noir.

## 5. Règles responsive (FA-018)

- Conception **mobile d'abord** (marché sénégalais, réseau 3G/4G) : les styles de base visent
  360 px de large, enrichis par paliers.
- Paliers Tailwind : `sm` 640 px, `md` 768 px, `lg` 1 024 px, `xl` 1 280 px.
- Navigation : menu compact sous `lg`, liens visibles au-delà.
- Grilles du catalogue : 1 colonne (mobile), 2 (`sm`), 3 (`lg`).
- Boutons de contact en pleine largeur sur mobile, côte à côte dès `sm`.
- Zones tactiles d'au moins 40 px de haut (`size="lg"` pour les actions principales).
- Images : `next/image` avec `sizes` adaptés, chargement différé hors écran,
  `priority` réservé à l'image de la bannière.
- Les tests Playwright tournent en mobile (Pixel 7) **et** desktop.

## 6. Composants de marque (FA-016)

| Composant                              | Rôle                                                          |
| -------------------------------------- | ------------------------------------------------------------- |
| `layout/logo.tsx`                      | Trois déclinaisons du logo                                    |
| `layout/section.tsx`                   | Section avec surtitre, titre, introduction                    |
| `layout/contact-buttons.tsx`           | WhatsApp (message prérempli) et appel, depuis un numéro E.164 |
| `vehicles/price.tsx`                   | Prix en devise d'origine, depuis un montant entier            |
| `vehicles/commercial-status-badge.tsx` | Statut commercial (section 4.2)                               |
| `vehicles/vehicle-card.tsx`            | Carte du catalogue (données publiques uniquement)             |
| `documents/commercial-document.tsx`    | Modèle de confirmation, reçu et facture (FA-019)              |

## 7. Documents commerciaux (FA-019)

Modèle commun A4, imprimable (`@media print` : seul le document est imprimé) :
logo, type de document, numéro séquentiel, date (fuseau Africa/Dakar), émetteur, client,
lignes, total, déjà réglé, reste à payer, moyen de paiement, mentions légales.
La numérotation continue est attribuée en base au Sprint 9 ; le régime de TVA et les mentions
de facture restent à définir avec un comptable (FA-207).
