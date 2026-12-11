import "server-only";

import { can, type Role } from "@/features/auth/permissions";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import {
  ADMIN_NEW_KINDS,
  type AdminNewCounts,
  type AdminNewKind,
} from "@/features/notifications/admin-kinds";

/**
 * Nouvelles demandes à traiter (FA-242), pour les badges du menu et la cloche de
 * l'administration. Chaque compteur n'est calculé que pour un rôle qui peut lire la liste
 * concernée ; la base applique en plus ses propres règles d'accès (RLS).
 */
export async function getAdminNewCounts(role: Role): Promise<AdminNewCounts> {
  const supabase = await createSupabaseServerClient();

  const queries: Record<
    AdminNewKind,
    () => PromiseLike<{ count: number | null; error: { message: string } | null }>
  > = {
    messages: () =>
      supabase
        .from("messages")
        .select("id", { count: "exact", head: true })
        .eq("channel", "web_form")
        .eq("direction", "inbound")
        .is("handled_at", null),
    brokerage: () =>
      supabase
        .from("brokerage_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "new"),
    reservations: () =>
      supabase
        .from("reservations")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
    part_reservations: () =>
      supabase
        .from("part_reservations")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
    imports: () =>
      supabase
        .from("imports")
        .select("id", { count: "exact", head: true })
        .eq("status", "request_received"),
  };

  const entries = await Promise.all(
    ADMIN_NEW_KINDS.map(async ({ kind, permission }) => {
      if (!can(role, permission, "read")) return [kind, null] as const;
      const { count, error } = await queries[kind]();
      if (error) throw new Error(error.message);
      return [kind, count ?? 0] as const;
    }),
  );
  return Object.fromEntries(entries) as AdminNewCounts;
}
