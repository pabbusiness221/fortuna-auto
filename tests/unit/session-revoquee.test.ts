import { beforeEach, describe, expect, it, vi } from "vitest";

import { getCurrentUser } from "@/features/auth/session";

// FA-276 (audit BUG-017) : une session fermée (déconnexion, suppression) est refusée à la requête
// suivante. Le jeton seul (getClaims) resterait valable jusqu'à son expiration : la session est
// donc validée par le serveur d'authentification (getUser).

const auth = vi.hoisted(() => ({
  user: null as { id: string; email?: string } | null,
  error: null as { message: string; code?: string } | null,
  claimsCalls: 0,
  profile: { full_name: "Awa Diop", phone_e164: null, role: "sales", is_active: true } as Record<
    string,
    unknown
  > | null,
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: auth.user }, error: auth.error }),
      // Le jeton, lui, serait toujours accepté : il ne doit plus décider de l'accès.
      getClaims: async () => {
        auth.claimsCalls += 1;
        return { data: { claims: { sub: "u1", email: "awa@exemple.test" } }, error: null };
      },
    },
    from: () => {
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ data: auth.profile, error: null }),
      };
      return query;
    },
  }),
}));

beforeEach(() => {
  auth.user = { id: "u1", email: "awa@exemple.test" };
  auth.error = null;
  auth.claimsCalls = 0;
  auth.profile = { full_name: "Awa Diop", phone_e164: null, role: "sales", is_active: true };
});

describe("session validée par le serveur d'authentification (FA-276)", () => {
  it("session valable : utilisateur et rôle lus", async () => {
    expect(await getCurrentUser()).toEqual({
      id: "u1",
      email: "awa@exemple.test",
      fullName: "Awa Diop",
      phone: null,
      role: "sales",
    });
  });

  it("session fermée ou supprimée : refusée, même avec un jeton encore valable", async () => {
    auth.user = null;
    auth.error = {
      code: "session_not_found",
      message: "Session from session_id claim in JWT does not exist",
    };
    expect(await getCurrentUser()).toBeNull();
    expect(auth.claimsCalls).toBe(0);
  });

  it("sans session : null", async () => {
    auth.user = null;
    auth.error = { message: "Auth session missing!" };
    expect(await getCurrentUser()).toBeNull();
  });

  it("compte désactivé : toujours refusé", async () => {
    auth.profile = { ...auth.profile, is_active: false };
    expect(await getCurrentUser()).toBeNull();
  });
});
