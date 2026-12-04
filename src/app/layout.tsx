import type { Metadata, Viewport } from "next";
import { Archivo, Great_Vibes, Manrope } from "next/font/google";

import { brandColors } from "@/lib/brand";
import { businessDefaults } from "@/lib/business-defaults";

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

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: {
    default: `${businessDefaults.name} – ${businessDefaults.slogan}`,
    template: `%s | ${businessDefaults.name}`,
  },
  description:
    "FORTUNA AUTO : vente, courtage et importation de véhicules neufs et d'occasion au Sénégal.",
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
