import "server-only";

import { isRole, type Role } from "@/features/auth/permissions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type StaffAccount = {
  id: string;
  fullName: string | null;
  email: string | null;
  role: Role;
  isActive: boolean;
  lastSignInAt: string | null;
};

/**
 * Comptes du personnel pour la page Utilisateurs (FA-053). Appelant : page protégée par
 * requirePermission("administration", "full"). Les profils sont lus avec la session de
 * l'utilisateur (RLS) ; seules les adresses e-mail et dates de connexion, stockées par Supabase
 * Auth, viennent du client service_role.
 */
export async function listStaffAccounts(): Promise<{
  accounts: StaffAccount[];
  authAvailable: boolean;
}> {
  const supabase = await createSupabaseServerClient();
  const { data: profiles, error } = await supabase
    .from("profiles")
    .select("id, full_name, role, is_active")
    .neq("role", "customer")
    .order("created_at", { ascending: true })
    .returns<{ id: string; full_name: string | null; role: string; is_active: boolean }[]>();
  if (error) throw new Error("Lecture des profils impossible.");

  const authInfo = new Map<string, { email: string | null; lastSignInAt: string | null }>();
  let authAvailable = true;
  try {
    const admin = createSupabaseAdminClient();
    const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    for (const u of data.users) {
      authInfo.set(u.id, { email: u.email ?? null, lastSignInAt: u.last_sign_in_at ?? null });
    }
  } catch {
    authAvailable = false;
  }

  const accounts = (profiles ?? [])
    .filter((p) => isRole(p.role))
    .map((p) => ({
      id: p.id,
      fullName: p.full_name,
      role: p.role as Role,
      isActive: p.is_active,
      email: authInfo.get(p.id)?.email ?? null,
      lastSignInAt: authInfo.get(p.id)?.lastSignInAt ?? null,
    }));

  return { accounts, authAvailable };
}
