import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // `forbidden()` (page 403 de l'administration, FA-050) est encore expérimental en Next 16.
  experimental: {
    authInterrupts: true,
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
