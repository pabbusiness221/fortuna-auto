import { NextResponse, type NextRequest } from "next/server";

import { CUSTOMER_ACCESS_PATH, safeRedirectPath } from "@/features/auth/redirect";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Départ de la connexion Google de l'espace client (FA-245). Supabase prépare l'adresse de
 * Google et garde le vérificateur PKCE dans un cookie de ce site : le retour doit donc arriver
 * sur la même adresse (`/auth/callback` de l'origine courante, à autoriser dans Supabase).
 */
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const next = safeRedirectPath(searchParams.get("suivant"), "/compte");
  const callback = new URL("/auth/callback", origin);
  callback.searchParams.set("suivant", next);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: callback.toString(),
      skipBrowserRedirect: true,
      // Permet de choisir le compte Google quand plusieurs sont ouverts sur l'appareil.
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) {
    console.error("Connexion Google :", error?.code ?? error?.message ?? "adresse absente");
    const failure = new URL(CUSTOMER_ACCESS_PATH, origin);
    failure.searchParams.set("google", "indisponible");
    return NextResponse.redirect(failure);
  }
  return NextResponse.redirect(data.url);
}
