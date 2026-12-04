import type { MetadataRoute } from "next";

import { brandColors } from "@/lib/brand";
import { businessDefaults } from "@/lib/business-defaults";

// Manifest web (FA-017) : icône et couleurs utilisées à l'ajout sur l'écran d'accueil mobile.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: businessDefaults.name,
    short_name: businessDefaults.name,
    description: `${businessDefaults.name} – ${businessDefaults.slogan}`,
    lang: "fr",
    start_url: "/",
    display: "standalone",
    background_color: brandColors.black,
    theme_color: brandColors.black,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
