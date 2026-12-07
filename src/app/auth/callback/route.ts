import { NextResponse, type NextRequest } from "next/server";

import type { GoogleOutcome } from "@/features/auth/google";
import { isRole, isStaffRole } from "@/features/auth/permissions";
import { CUSTOMER_ACCESS_PATH, safeRedirectPath } from "@/features/auth/redirect";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Retour de Google (FA-245) : le code est échangé contre une session, puis les dossiers soumis
 * sans compte avec la même adresse sont rattachés. Un compte du personnel est refusé (il se
 * connecte par mot de passe) et un compte désactivé n'ouvre aucune session.
 */
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const next = safeRedirectPath(searchParams.get("suivant"), "/compte");

  const fail = (outcome: GoogleOutcome, page = CUSTOMER_ACCESS_PATH) => {
    const url = new URL(page, origin);
    url.searchParams.set("google", outcome);
    if (page === CUSTOMER_ACCESS_PATH && next !== "/compte") url.searchParams.set("suivant", next);
    return NextResponse.redirect(url);
  };

  const code = searchParams.get("code");
  if (!code) return fail(searchParams.get("error") === "access_denied" ? "annule" : "erreur");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    console.error("Retour Google :", error?.code ?? error?.message ?? "utilisateur absent");
    return fail("erreur");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", data.user.id)
    .maybeSingle<{ role: string; is_active: boolean }>();

  // Session fermée sur cet appareil seulement : les autres sessions du compte ne sont pas touchées.
  if (!profile || !isRole(profile.role)) {
    await supabase.auth.signOut({ scope: "local" });
    return fail("erreur");
  }
  if (!profile.is_active) {
    await supabase.auth.signOut({ scope: "local" });
    return fail("desactive");
  }
  if (isStaffRole(profile.role)) {
    await supabase.auth.signOut({ scope: "local" });
    return fail("personnel", "/connexion");
  }

  await supabase.rpc("claim_customer_records");
  return NextResponse.redirect(new URL(next, origin));
}
