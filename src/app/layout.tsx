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
 * Archivo garde son style italique (logotype, classe `italic` de components/layout/logo.tsx)
 * et son axe wdth (utilitaire `font-display-wide` de globals.css) : les deux sont utilisés,
 * les retirer changerait le rendu du logo (vérifié pour FA-218).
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
