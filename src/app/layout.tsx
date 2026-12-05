import type { Metadata, Viewport } from "next";
import { Archivo, Great_Vibes, Manrope } from "next/font/google";

import { brandColors } from "@/lib/brand";
import { businessDefaults } from "@/lib/business-defaults";
import { siteUrlFromEnv } from "@/lib/env";

import "./globals.css";

/*
 * Typographies (FA-014) – voir docs/charte-graphique.md.
 * - Archivo (axe de largeur) : titres et logotype, version étendue proche du lettrage du logo.
 * - Manrope : textes courants, lisible sur mobile.
 * - Great Vibes : réservée au slogan, en écho au lettrage manuscrit du logo.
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

const SITE_DESCRIPTION =
  "FORTUNA AUTO : vente, courtage et importation de véhicules neufs et d'occasion au Sénégal.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrlFromEnv() ?? "http://localhost:3000"),
  title: {
    default: `${businessDefaults.name} – ${businessDefaults.slogan}`,
    template: `%s | ${businessDefaults.name}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: businessDefaults.name,
  // Aperçu des liens partagés (FA-145) ; chaque page précise titre, description et adresse.
  openGraph: {
    type: "website",
    locale: "fr_SN",
    siteName: businessDefaults.name,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/logos/fortuna-auto-logo-complet.jpg",
        width: 1080,
        height: 718,
        alt: `Logo ${businessDefaults.name}`,
      },
    ],
  },
  twitter: { card: "summary_large_image" },
  // Hors production, aucune page n'est indexée (le robots.txt refuse aussi l'exploration).
  robots:
    process.env.NEXT_PUBLIC_APP_ENV === "production"
      ? { index: true, follow: true }
      : { index: false, follow: false },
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
