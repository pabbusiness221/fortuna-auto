import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";

import { businessDefaults } from "@/lib/business-defaults";

import "./globals.css";

// Typographie provisoire : le choix définitif est traité au Sprint 1 (FA-014).
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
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
  themeColor: "#101010",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${geistSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
