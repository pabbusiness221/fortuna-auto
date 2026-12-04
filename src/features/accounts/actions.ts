"use server";

import { revalidatePath } from "next/cache";

import { authorizeAction, getCurrentUser, type ActionResult } from "@/features/auth/session";
import { publicEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  changeRoleSchema,
  inviteStaffSchema,
  profileSchema,
  setActiveSchema,
  type InviteStaffInput,
  type ProfileInput,
} from "@/schemas/auth";

/**
 * Profils et comptes administratifs (FA-048, FA-053).
 *
 * Double contrôle : la permission est vérifiée ici (serveur), puis la base l'applique à nouveau
 * (politique RLS « modification du sien ou super admin » et trigger guard_profile_privileges,
 * qui protège aussi le dernier super administrateur actif). Les modifications de rôle et
 * d'activation passent par le client de l'utilisateur, jamais par service_role, pour que ces
 * contrôles en base s'appliquent et que le journal d'activité enregistre leur auteur.
 */

const BAN_FOREVER = "876000h"; // ~100 ans : blocage de connexion d'un compte désactivé.

/** FA-048 : chaque utilisateur modifie son propre nom et son téléphone. */
export async function updateOwnProfile(input: ProfileInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Session expirée : reconnectez-vous." };

  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Données invalides." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName, phone_e164: parsed.data.phone })
    .eq("id", user.id);
  if (error) return { ok: false, error: "Enregistrement impossible. Réessayez." };

  revalidatePath("/admin", "layout");
  return { ok: true, message: "Profil enregistré." };
}

/** FA-053 : le super administrateur invite un membre du personnel (compte individuel). */
export async function inviteStaff(input: InviteStaffInput): Promise<ActionResult> {
  const auth = await authorizeAction("administration", "full");
  if (!auth.ok) return auth;

  const parsed = inviteStaffSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Données invalides." };
  }
  const { email, fullName, role } = parsed.data;

  let admin;
  try {
    admin = createSupabaseAdminClient();
  } catch {
    return { ok: false, error: "Invitation indisponible : clé serveur Supabase non configurée." };
  }

  // Le lien d'invitation passe par /auth/confirm puis demande de choisir un mot de passe.
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
    redirectTo: `${publicEnv().NEXT_PUBLIC_SITE_URL}/auth/confirm?suivant=/reinitialiser-mot-de-passe`,
  });
  if (error || !data.user) {
    return {
      ok: false,
      error:
        error?.code === "email_exists" || error?.code === "user_already_exists"
          ? "Un compte existe déjà pour cette adresse : modifiez son rôle dans la liste."
          : "L'invitation n'a pas pu être envoyée. Réessayez.",
    };
  }

  // Le trigger handle_new_user a créé le profil « client » : attribution du rôle par le super
  // administrateur lui-même (RLS + trigger + journal).
  const supabase = await createSupabaseServerClient();
  const { error: roleError } = await supabase
    .from("profiles")
    .update({ role })
    .eq("id", data.user.id);
  if (roleError) {
    return {
      ok: false,
      error:
        "Invitation envoyée, mais le rôle n'a pas pu être attribué : modifiez-le dans la liste.",
    };
  }

  revalidatePath("/admin/utilisateurs");
  return { ok: true, message: `Invitation envoyée à ${email}.` };
}

/** FA-053 : changement de rôle d'un membre du personnel. */
export async function changeRole(input: { userId: string; role: string }): Promise<ActionResult> {
  const auth = await authorizeAction("administration", "full");
  if (!auth.ok) return auth;

  const parsed = changeRoleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Rôle invalide." };
  if (parsed.data.userId === auth.user.id) {
    return { ok: false, error: "Vous ne pouvez pas modifier votre propre rôle." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({ role: parsed.data.role })
    .eq("id", parsed.data.userId)
    .select("id");
  if (error || !data?.length) {
    return { ok: false, error: dbErrorMessage(error?.message) };
  }

  revalidatePath("/admin/utilisateurs");
  return { ok: true, message: "Rôle modifié." };
}

/** FA-053 / FA-052 : désactivation (archivage) ou réactivation d'un compte. Jamais de suppression. */
export async function setAccountActive(input: {
  userId: string;
  active: boolean;
}): Promise<ActionResult> {
  const auth = await authorizeAction("administration", "full");
  if (!auth.ok) return auth;

  const parsed = setActiveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Requête invalide." };
  const { userId, active } = parsed.data;
  if (userId === auth.user.id) {
    return { ok: false, error: "Vous ne pouvez pas désactiver votre propre compte." };
  }

  // 1. Profil : coupe immédiatement tout accès aux données (private.app_role() devient null).
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({ is_active: active })
    .eq("id", userId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: dbErrorMessage(error?.message) };

  // 2. Supabase Auth : empêche aussi toute nouvelle connexion et le renouvellement de session.
  let banWarning = "";
  try {
    const admin = createSupabaseAdminClient();
    const { error: banError } = await admin.auth.admin.updateUserById(userId, {
      ban_duration: active ? "none" : BAN_FOREVER,
    });
    if (banError) banWarning = " (blocage de connexion non appliqué : réessayez)";
  } catch {
    banWarning = " (clé serveur absente : blocage de connexion non appliqué)";
  }

  revalidatePath("/admin/utilisateurs");
  return { ok: true, message: `${active ? "Compte réactivé" : "Compte désactivé"}${banWarning}.` };
}

function dbErrorMessage(message?: string): string {
  if (message?.includes("super administrateur actif")) {
    return "Impossible : il doit rester au moins un super administrateur actif.";
  }
  return "Modification refusée.";
}
