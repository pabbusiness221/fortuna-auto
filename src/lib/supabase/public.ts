import "server-only";

import { createClient } from "@supabase/supabase-js";

import { publicEnv } from "@/lib/env";

/**
 * Client Supabase du site public (FA-067, FA-178) : clé publique, AUCUNE session ni cookie.
 * Il agit toujours en rôle anonyme : il ne lit que les vues publiques et n'appelle que les
 * fonctions SQL ouvertes aux visiteurs. Sans cookie, ses lectures peuvent être mises en cache
 * (`"use cache"`) et partagées entre tous les visiteurs.
 */
export function createSupabasePublicClient() {
  const env = publicEnv();
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
