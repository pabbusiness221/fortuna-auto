import { isValidElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { AdminNewCountsActivator } from "@/components/admin/notifications/admin-new-counts";

// FA-274 (audit BUG-018) : les compteurs de nouveautés ne sont lus que pour le personnel. Le menu
// active leur lecture ; pour un client (page « Accès refusé »), il ne l'active pas.
const session = vi.hoisted(() => ({ role: "customer" as string | null }));
vi.mock("@/features/auth/session", () => ({
  getCurrentUser: async () =>
    session.role
      ? { id: "u1", email: "personne@exemple.test", fullName: "Personne", role: session.role }
      : null,
}));
vi.mock("@/features/auth/actions", () => ({ signOut: async () => {} }));

function contains(node: ReactNode, type: unknown): boolean {
  if (Array.isArray(node)) return node.some((child) => contains(child, type));
  if (!isValidElement(node)) return false;
  if (node.type === type) return true;
  return contains((node.props as { children?: ReactNode }).children, type);
}

describe("compteurs de nouveautés réservés au personnel (FA-274)", () => {
  it.each(["super_admin", "manager", "sales", "accountant"])(
    "%s : lecture activée",
    async (role) => {
      session.role = role;
      expect(contains(await AdminSidebar(), AdminNewCountsActivator)).toBe(true);
    },
  );

  it.each([["customer"], [null]])("%s : aucune lecture", async (role) => {
    session.role = role;
    expect(contains(await AdminSidebar(), AdminNewCountsActivator)).toBe(false);
  });
});
