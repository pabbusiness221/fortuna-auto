import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { safeRedirectPath } from "@/features/auth/redirect";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Point d'arrivée des liens envoyés par e-mail (FA-047, FA-053, FA-196) : récupération de mot de
 * passe, invitation d'un membre du personnel et lien de connexion de l'espace client. Le jeton
 * est vérifié côté serveur, ce qui ouvre la session, puis l'utilisateur est envoyé vers
 * `suivant` (chemin interne uniquement).
 */
const ALLOWED_TYPES: readonly EmailOtpType[] = [
  "recovery",
  "invite",
  "email_change",
  "email",
  "magiclink",
  "signup",
];
/** Connexion de l'espace client : l'adresse vient d'être prouvée, les dossiers sont rattachés. */
const CUSTOMER_LOGIN_TYPES: readonly EmailOtpType[] = ["email", "magiclink", "signup"];

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = safeRedirectPath(searchParams.get("suivant"), "/reinitialiser-mot-de-passe");

  if (tokenHash && type && ALLOWED_TYPES.includes(type)) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) {
      if (CUSTOMER_LOGIN_TYPES.includes(type)) {
        await supabase.rpc("claim_customer_records");
        return NextResponse.redirect(
          new URL(safeRedirectPath(searchParams.get("suivant"), "/compte"), request.nextUrl.origin),
        );
      }
      return NextResponse.redirect(new URL(next, request.nextUrl.origin));
    }
  }

  return NextResponse.redirect(
    new URL("/mot-de-passe-oublie?lien=invalide", request.nextUrl.origin),
  );
}
