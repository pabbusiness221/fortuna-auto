import type { Metadata, Viewport } from "next";
import { Archivo, Great_Vibes, Manrope } from "next/font/google";

import { brandColors } from "@/lib/brand";
import { businessDefaults } from "@/lib/business-defaults";
import {
  BASE_OPEN_GRAPH,
  isIndexable,
  SITE_DESCRIPTION,
  SITE_TITLE,
  siteRobots,
} from "@/features/seo/metadata";
import { siteUrlFromEnv } from "@/lib/env";

import "./globals.css";

/*
 * Typographies (FA-014) – voir docs/charte-graphique.md.
 * - Archivo (axe de largeur) : titres et logotype, version étendue proche du lettrage du logo.
 * - Manrope : textes courants, lisible sur mobile.
 * - Great Vibes : réservée au slogan, en écho au lettrage manuscrit du logo.
 *
 * Inventaire (FA-225) : tout ce qui est chargé sert, rien n'est retiré.
 * - Archivo normal (fichier variable wght + wdth) : titres en `font-display` (largeur 100 %)
 *   et `font-display-wide` (largeur 125 %, globals.css), graisses 600 à 900.
 * - Archivo italique : logotype de l'en-tête et du pied de page (components/layout/logo.tsx),
 *   graisse 900, largeur 125 %. next/font ne sait pas réduire les plages d'axes d'une police
 *   variable : le fichier complet reste nécessaire pour garder ce rendu.
 * - Manrope (variable wght) : textes courants.
 * - Great Vibes 400 : slogan seulement (accueil, charte, documents commerciaux).
 * Préchargement : Archivo (titre du héros, logotype) et Manrope (menu, textes) s'affichent dès
 * le premier écran sur toutes les pages. Great Vibes n'est pas préchargée : le navigateur ne la
 * télécharge que sur les pages qui affichent le slogan.
 */
const display = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
  style: ["normal", "italic"],
});

const sans = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
});

const script = Great_Vibes({
  variable: "--font-great-vibes",
  subsets: ["latin"],
  weight: "400",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrlFromEnv() ?? "http://localhost:3000"),
  title: {
    default: SITE_TITLE,
    template: `%s | ${businessDefaults.name}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: businessDefaults.name,
  // Aperçu des liens partagés (FA-145) ; chaque page précise titre, description et adresse.
  openGraph: {
    ...BASE_OPEN_GRAPH,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    // Image de partage : src/app/opengraph-image.tsx (FA-216), variantes par page.
  },
  twitter: { card: "summary_large_image" },
  // Hors production, aucune page n'est indexée (le robots.txt refuse aussi l'exploration).
  robots: siteRobots(isIndexable()),
  // Search Console (FA-152) : jeton de validation fourni par le propriétaire du domaine.
  verification: process.env.GOOGLE_SITE_VERIFICATION
    ? { google: process.env.GOOGLE_SITE_VERIFICATION }
    : undefined,
};

export const viewport: Viewport = {
  themeColor: brandColors.black,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      className={`${display.variable} ${sans.variable} ${script.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
