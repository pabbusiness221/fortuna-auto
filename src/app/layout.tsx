import type { Metadata, Viewport } from "next";
import { Archivo, Great_Vibes } from "next/font/google";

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
 * Typographies (FA-014, FA-280) – voir docs/charte-graphique.md.
 * - Archivo : tout le site. C'est la police du logotype ; l'axe de largeur (`wdth`) donne les
 *   titres élargis du logo et les textes en largeur normale avec un seul fichier, préchargé.
 * - Great Vibes : slogan des documents commerciaux seulement, en écho au slogan manuscrit du logo
 *   officiel. Non préchargée : le navigateur ne la télécharge que sur les pages qui l'affichent.
 * Seul le sous-ensemble latin est chargé.
 */
const sans = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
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
    <html lang="fr" className={`${sans.variable} ${script.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
