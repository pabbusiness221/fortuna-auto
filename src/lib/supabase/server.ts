import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { io } from "next/cache";

import { publicEnv } from "@/lib/env";

/**
 * Client Supabase pour les Server Components, Server Actions et Route Handlers
 * (FA-008). Agit au nom de l'utilisateur connecté (cookies de session) avec la
 * clé publique : la RLS s'applique. La clé service_role n'est PAS utilisée ici.
 */
export async function createSupabaseServerClient() {
  // Le client lit l'heure courante (expiration de la session) : chaque lecture est propre à la
  // requête et à l'utilisateur, jamais préchargée ni mise en cache (partialPrefetching).
  await io();
  const env = publicEnv();
  const cookieStore = await cookies();

  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Appel depuis un Server Component : l'écriture de cookies y est
          // interdite. Le rafraîchissement de session est assuré par src/proxy.ts (FA-052).
        }
      },
    },
  });
}
