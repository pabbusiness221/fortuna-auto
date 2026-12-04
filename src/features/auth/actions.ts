"use server";

import { redirect } from "next/navigation";

import { isRole, isStaffRole } from "@/features/auth/permissions";
import { homePathFor, safeRedirectPath } from "@/features/auth/redirect";
import { getCurrentUser, type ActionResult } from "@/features/auth/session";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  type ForgotPasswordInput,
  type LoginInput,
  type ResetPasswordInput,
} from "@/schemas/auth";

/**
 * Actions d'authentification (FA-045, FA-046, FA-047). Messages volontairement génériques :
 * on ne révèle jamais si une adresse e-mail possède un compte.
 */

const GENERIC_LOGIN_ERROR = "Adresse e-mail ou mot de passe incorrect.";
const RATE_LIMITED = "Trop de tentatives. Patientez quelques minutes avant de réessayer.";

function isRateLimited(error: { status?: number; code?: string } | null): boolean {
  return (
    error?.status === 429 ||
    error?.code === "over_request_rate_limit" ||
    error?.code === "over_email_send_rate_limit"
  );
}

/** FA-045 : connexion par e-mail et mot de passe. */
export async function signIn(input: LoginInput): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: GENERIC_LOGIN_ERROR };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error || !data.user) {
    return { ok: false, error: isRateLimited(error) ? RATE_LIMITED : GENERIC_LOGIN_ERROR };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", data.user.id)
    .maybeSingle<{ role: string; is_active: boolean }>();

  if (!profile?.is_active || !isRole(profile.role)) {
    await supabase.auth.signOut({ scope: "local" });
    return {
      ok: false,
      error: "Ce compte est désactivé. Contactez l'administrateur de FORTUNA AUTO.",
    };
  }

  redirect(safeRedirectPath(parsed.data.next, homePathFor(isStaffRole(profile.role))));
}

/** FA-046 : déconnexion de l'appareil courant. */
export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/connexion?deconnecte=1");
}

/**
 * FA-047 : demande de réinitialisation. Le lien reçu par e-mail passe par /auth/confirm
 * (vérification du jeton côté serveur), puis ouvre /reinitialiser-mot-de-passe.
 */
export async function requestPasswordReset(input: ForgotPasswordInput): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Adresse e-mail invalide." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${publicEnv().NEXT_PUBLIC_SITE_URL}/auth/confirm?suivant=/reinitialiser-mot-de-passe`,
  });
  if (isRateLimited(error)) return { ok: false, error: RATE_LIMITED };

  return {
    ok: true,
    message:
      "Si un compte existe pour cette adresse, un lien de réinitialisation vient d'être envoyé. Pensez à vérifier les courriers indésirables.",
  };
}

/** FA-047 : choix du nouveau mot de passe (session ouverte par le lien de récupération). */
export async function updatePassword(input: ResetPasswordInput): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Mot de passe invalide." };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "Lien expiré ou déjà utilisé : refaites une demande." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return {
      ok: false,
      error:
        error.code === "same_password"
          ? "Choisissez un mot de passe différent de l'ancien."
          : error.code === "weak_password"
            ? "Mot de passe trop faible."
            : "Impossible de modifier le mot de passe. Réessayez.",
    };
  }

  redirect(homePathFor(isStaffRole(user.role)));
}
