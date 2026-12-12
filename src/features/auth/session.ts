import "server-only";

import { forbidden, redirect } from "next/navigation";
import { cache } from "react";

import {
  can,
  isRole,
  isStaffRole,
  type AccessLevel,
  type Permission,
  type Role,
  type StaffRole,
} from "@/features/auth/permissions";
import { loginPath } from "@/features/auth/redirect";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Couche d'accès à la session (FA-050, FA-051, FA-052), point unique de lecture de
 * l'utilisateur courant côté serveur. Le proxy ne fait qu'une redirection optimiste : chaque
 * page, Server Action ou Route Handler protégé DOIT appeler l'une de ces fonctions.
 *
 * Le résultat est mémorisé pour la durée d'une requête (React `cache`), jamais au-delà : un
 * compte désactivé ou un rôle retiré prend effet à la requête suivante.
 *
 * FA-276 (audit BUG-017) : la session est validée par le serveur d'authentification
 * (`getUser`), pas seulement par la signature du jeton (`getClaims`). Une session fermée
 * (déconnexion, suppression) est ainsi refusée à la requête suivante, et non à l'expiration du
 * jeton (1 h au plus), même si ses cookies ont été copiés ailleurs. Coût : un appel au serveur
 * d'authentification par requête connectée ; aucun pour un visiteur sans session.
 */

export type CurrentUser = {
  id: string;
  email: string | null;
  fullName: string | null;
  phone: string | null;
  role: Role;
};

export type StaffUser = CurrentUser & { role: StaffRole };

type ProfileRow = {
  full_name: string | null;
  phone_e164: string | null;
  role: string;
  is_active: boolean;
};

/** Utilisateur connecté et actif, ou `null` (anonyme, session invalide, compte désactivé). */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  const userId = data?.user?.id;
  if (error || !userId) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, phone_e164, role, is_active")
    .eq("id", userId)
    .maybeSingle<ProfileRow>();

  if (!profile || !profile.is_active || !isRole(profile.role)) return null;

  return {
    id: userId,
    email: data.user.email ?? null,
    fullName: profile.full_name,
    phone: profile.phone_e164,
    role: profile.role,
  };
});

/** Exige une session : sinon, redirection vers la connexion avec retour à `from`. */
export async function requireUser(from: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(loginPath(from));
  return user;
}

/**
 * Exige un compte client (espace client, EPIC 18) : un membre du personnel est renvoyé vers
 * l'administration.
 */
export async function requireCustomer(from: string): Promise<CurrentUser> {
  const user = await requireUser(from);
  if (isStaffRole(user.role)) redirect("/admin/dashboard");
  return user;
}

/** Exige un compte du personnel (FA-050) : un client connecté reçoit une erreur 403. */
export async function requireStaff(from: string): Promise<StaffUser> {
  const user = await requireUser(from);
  if (!isStaffRole(user.role)) forbidden();
  return user as StaffUser;
}

/** Exige une permission de la matrice (FA-051) au niveau demandé, sinon 403. */
export async function requirePermission(
  from: string,
  permission: Permission,
  level: Exclude<AccessLevel, "none"> = "read",
): Promise<StaffUser> {
  const user = await requireStaff(from);
  if (!can(user.role, permission, level)) forbidden();
  return user;
}

/** Résultat standard des Server Actions protégées : jamais de redirection silencieuse. */
export type ActionResult<T = undefined> =
  { ok: true; data?: T; message?: string } | { ok: false; error: string };

/**
 * Variante pour les Server Actions (FA-051) : une action est un point d'entrée public (requête
 * POST), elle revérifie donc la session et la permission elle-même.
 */
export async function authorizeAction(
  permission: Permission,
  level: Exclude<AccessLevel, "none"> = "read",
): Promise<{ ok: true; user: StaffUser } | { ok: false; error: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Session expirée : reconnectez-vous." };
  if (!isStaffRole(user.role) || !can(user.role, permission, level)) {
    return { ok: false, error: "Vous n'avez pas l'autorisation d'effectuer cette action." };
  }
  return { ok: true, user: user as StaffUser };
}
