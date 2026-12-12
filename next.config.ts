import type { NextConfig } from "next";

import { buildSecurityHeaders } from "./src/lib/security-headers";

// Photos des véhicules : compartiment public `vehicle-images` du projet Supabase (FA-149).
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const vehicleImagesPattern = supabaseUrl
  ? [new URL(`${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/vehicle-images/**`)]
  : [];

const nextConfig: NextConfig = {
  cacheComponents: true,
  // En-têtes de sécurité sur toutes les réponses (FA-164).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: buildSecurityHeaders({
          supabaseUrl,
          isDev: process.env.NODE_ENV === "development",
          turnstile: Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY),
        }),
      },
    ];
  },
  experimental: {
    // `forbidden()` (page 403 de l'administration, FA-050) est encore expérimental en Next 16.
    authInterrupts: true,
    // Photos (réduites dans le navigateur) et documents : 4 Mo, sous la limite Vercel de 4,5 Mo.
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  images: {
    remotePatterns: vehicleImagesPattern,
    // AVIF d'abord (le plus léger), WebP sinon ; l'original seulement pour un navigateur ancien (FA-224).
    formats: ["image/avif", "image/webp"],
    // 60 : photo de l'accueil (sous des voiles sombres) ; 75 : valeur par défaut des autres images.
    qualities: [60, 75],
    // Largeurs générées : mobiles (640 à 828 px avec la densité d'écran), tablettes et ordinateurs.
    // Les variantes 2048 et 3840 px sont retirées : aucune photo du site n'atteint cette taille.
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
  },
  logging: {
    // En développement, Next journalise par défaut les arguments des Server Actions : mots de
    // passe, téléphones et données clients apparaîtraient en clair dans le terminal.
    serverFunctions: false,
  },
  // Articles de la rubrique Guides (FA-214), lus sur disque par le serveur.
  outputFileTracingIncludes: {
    "/guides": ["./content/guides/**/*"],
    "/guides/**": ["./content/guides/**/*"],
    "/sitemap.xml": ["./content/guides/**/*"],
    // Images de partage (FA-216) : logo lu sur disque si l'image est générée à la demande.
    "/**/opengraph-image*": ["./public/logos/axis-auto-logo-complet.jpg"],
    "/**/twitter-image*": ["./public/logos/axis-auto-logo-complet.jpg"],
  },
  partialPrefetching: true,
  // Ne pas annoncer la technologie du serveur.
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
