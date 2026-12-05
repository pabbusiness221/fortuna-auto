import type { NextConfig } from "next";

// Photos des véhicules : compartiment public `vehicle-images` du projet Supabase (FA-149).
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const vehicleImagesPattern = supabaseUrl
  ? [new URL(`${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/vehicle-images/**`)]
  : [];

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    // `forbidden()` (page 403 de l'administration, FA-050) est encore expérimental en Next 16.
    authInterrupts: true,
    // Photos (réduites dans le navigateur) et documents : 4 Mo, sous la limite Vercel de 4,5 Mo.
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  images: {
    remotePatterns: vehicleImagesPattern,
  },
  logging: {
    // En développement, Next journalise par défaut les arguments des Server Actions : mots de
    // passe, téléphones et données clients apparaîtraient en clair dans le terminal.
    serverFunctions: false,
  },
  partialPrefetching: true,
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
