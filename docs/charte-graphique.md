# Charte graphique AXIS AUTO (Sprint 1 – EPIC 02)

Référence visuelle : page interne `/charte` (désactivée en production), sources dans
`src/app/globals.css`, `src/lib/brand.ts` et `src/components/`.

## 1. Logo (FA-011, FA-012, FA-017)

| Déclinaison         | Fichier / composant                                                                                                                   | Usage                                         | Statut                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ---------------------- |
| Logo complet        | `public/logos/axis-auto-logo-complet.jpg` (original transmis, non modifié) ; dérivé web `.webp` ; `axis-auto-logo-email.png` (600 px) | Bannière, connexion admin, documents, e-mails | Officiel (capture JPG) |
| Logotype horizontal | `<Logo variant="wordmark" />`                                                                                                         | En-tête, pied de page                         | **Provisoire**         |
| Icône de marque     | `public/logos/axis-auto-icone.svg`, `<Logo variant="icon" />`                                                                         | Favicon, application mobile, avatar           | **Provisoire**         |
| Favicon et icônes   | `src/app/icon.svg`, `src/app/apple-icon.png`, `public/icons/icon-192.png`, `icon-512.png`, `src/app/manifest.ts`                      | Navigateurs, écran d'accueil mobile           | **Provisoire**         |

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

## 2. Couleurs (FA-013, FA-280)

Palette du logo : noir, or en aplat, blanc et gris acier. Le dégradé doré, le halo et les fonds
chauds de FA-235 sont abandonnés.

| Token Tailwind     | Code    | Usage                                                                       |
| ------------------ | ------- | --------------------------------------------------------------------------- |
| `brand-black`      | #111111 | Texte, boutons principaux, carte des importations, pied de page             |
| `brand-gold`       | #C99A32 | Or du logo : WhatsApp, routes, filets — **jamais en texte sur fond clair**  |
| `brand-champagne`  | #D8B66A | Statut « Disponible »                                                       |
| `brand-white`      | #FFFFFF | Fonds, texte sur fond sombre                                                |
| `brand-gray-light` | #F0F2F3 | Sections secondaires, filtres                                               |
| `brand-gray-dark`  | #292929 | Texte secondaire, surfaces secondaires                                      |
| `brand-gold-deep`  | #7D5F1C | _Ajout d'accessibilité_ : petits textes et icônes dorés sur fond clair (AA) |

- L'or est un **accent** : il ne couvre jamais une grande surface (pas de fond doré de section).
- Contrastes vérifiés automatiquement (WCAG AA, 4,5:1) par `tests/unit/brand.test.ts`.
- Les variables shadcn/ui (`--primary`, `--ring`…) sont alignées sur cette palette ; la classe
  `.dark` sur un conteneur bascule ses composants en version sombre (boutons dorés).

## 3. Typographies (FA-014, FA-280)

| Rôle                            | Police                 | Classe                   |
| ------------------------------- | ---------------------- | ------------------------ |
| Titres, prix                    | Archivo élargi (120 %) | `font-display`           |
| Texte courant                   | Archivo                | `font-sans` (par défaut) |
| Slogan des documents uniquement | Great Vibes            | `font-script`            |

Archivo est la police du logotype. Son axe de largeur (`wdth`) donne les titres larges du logo et
les textes courants avec un seul fichier, préchargé. L'administration et les documents gardent des
titres en largeur normale et des boutons compacts (`--display-width` et `--button-radius`).
Polices servies par `next/font` (auto-hébergées, aucune requête vers Google côté visiteur) ; Great
Vibes, en écho au slogan manuscrit du logo officiel, n'est pas préchargée.
Le logo est conservé tel quel (FA-235) : le logotype horizontal reste un SVG (FA-227, contours
d'Archivo italique déjà dessinés, or #C99A32), sans police à télécharger.
Tailles minimales sur mobile : 16 px pour le texte courant, 12 px pour les mentions.

## 4. Espacements (FA-015)

| Utilitaire        | Valeur                                                                    |
| ----------------- | ------------------------------------------------------------------------- |
| `container-page`  | largeur max 80 rem (1 280 px), marges 20 px (mobile) / 32 px (≥ 1 024 px) |
| `section-y`       | 64 px (mobile) / 96 px (≥ 768 px) entre le haut et le bas d'une section   |
| Grilles de cartes | `gap-6` (24 px)                                                           |
| Rayon             | plaque arrondie (boutons du site), 6 px (champs, encarts), 5 px (photos)  |

Composant `<Section tone="light | muted | dark">` : le blanc domine, le gris acier sépare, le noir
est réservé à un seul grand moment par page et au pied de page. `split` place le titre à gauche et le
contenu à droite.

### Ce qui n'appartient qu'à AXIS AUTO (FA-280)

- **La plaque** : le numéro de téléphone du logo (pilule noire, liseré, filet et icône dorés) sert de
  bouton d'appel partout. WhatsApp est en or, les autres actions en noir.
- **La carte vue de Dakar** : projection centrée sur Dakar, qui rend droites les routes depuis
  l'Europe, l'Asie, l'Amérique et les Émirats. Dessin produit par `node scripts/carte-dakar.mjs`. Les
  routes se tracent une fois, sauf si le visiteur a demandé à réduire les animations.
- **Premier écran sur téléphone** : la voiture en largeur, le titre blanc posé sur la route qui se
  fond dans le noir, puis WhatsApp et les deux numéros, sans défiler (`hero-photo` dans
  `globals.css`). Le bouton WhatsApp flottant s'efface tant qu'un autre bouton WhatsApp est à
  l'écran.
- **À éviter** : surtitres en capitales, cartes identiques à cadre et ombre, dégradés, apparition de
  chaque section au défilement, chiffres décoratifs hors d'une vraie suite d'étapes.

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
| `layout/section.tsx`                   | Section avec titre et introduction, en une ou deux colonnes   |
| `site/import-map.tsx`                  | Carte des importations vue de Dakar                           |
| `site/steps.tsx`                       | Étapes numérotées d'un vrai déroulé                           |
| `vehicles/vehicle-feature.tsx`         | Véhicule en grand, quand le catalogue en compte un ou deux    |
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
