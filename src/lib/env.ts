import { z } from "zod";

/**
 * Variables d'environnement publiques (FA-007, FA-009).
 *
 * Lues explicitement une par une : Next.js ne remplace dans le code client
 * que les accès littéraux `process.env.NEXT_PUBLIC_*`.
 * Les secrets serveur sont validés séparément, dans les modules serveur
 * qui en ont besoin (jamais ici, ce fichier pouvant être importé côté client).
 */
const publicEnvSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url(),
  NEXT_PUBLIC_APP_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

export function parsePublicEnv(source: Record<string, string | undefined>): PublicEnv {
  const result = publicEnvSchema.safeParse(source);
  if (!result.success) {
    const champs = result.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(
      `Variables d'environnement manquantes ou invalides : ${champs}. Voir .env.example.`,
    );
  }
  return result.data;
}

/**
 * Adresse du site : `NEXT_PUBLIC_SITE_URL` si elle est renseignée ; à défaut, sur Vercel,
 * l'adresse de production du projet (`*.vercel.app` ou domaine relié) que Vercel fournit
 * sans protocole. Permet un premier déploiement avant de connaître l'adresse finale.
 */
export function resolveSiteUrl(
  siteUrl: string | undefined,
  vercelProductionHost: string | undefined,
): string | undefined {
  if (siteUrl?.trim()) return siteUrl.trim();
  return vercelProductionHost?.trim() ? `https://${vercelProductionHost.trim()}` : undefined;
}

/** Adresse du site lue dans l'environnement (accès littéraux, voir plus haut). */
export function siteUrlFromEnv(): string | undefined {
  return resolveSiteUrl(
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL ??
      process.env.VERCEL_PROJECT_PRODUCTION_URL,
  );
}

let cached: PublicEnv | undefined;

export function publicEnv(): PublicEnv {
  cached ??= parsePublicEnv({
    NEXT_PUBLIC_SITE_URL: siteUrlFromEnv(),
    NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
  return cached;
}
