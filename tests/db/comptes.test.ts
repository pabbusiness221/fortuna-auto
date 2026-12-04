import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PERMISSION_MATRIX } from "@/features/auth/permissions";

import { loadFixtures, type Fixtures } from "./fixtures";
import { as, createTestDb, failure } from "./harness";

// Sprint 3 : comptes administratifs et matrice (FA-049, FA-052, FA-053, FA-185).
let db: PGlite;
let f: Fixtures;

beforeAll(async () => {
  db = await createTestDb();
  f = await loadFixtures(db);
});

afterAll(async () => {
  await db.close();
});

const superAdmin = () => ({ role: "authenticated" as const, userId: f.users.superAdmin });

describe("matrice TypeScript ↔ base", () => {
  it("src/features/auth/permissions.ts reproduit exactement public.role_permissions", async () => {
    const { rows } = await db.query<{ role_code: string; permission_code: string; access: string }>(
      "select role_code, permission_code, access::text from public.role_permissions",
    );
    const fromDb: Record<string, Record<string, string>> = {};
    for (const r of rows) (fromDb[r.role_code] ??= {})[r.permission_code] = r.access;
    expect(fromDb).toEqual(PERMISSION_MATRIX);
  });
});

describe("comptes administratifs", () => {
  it("le super administrateur attribue un rôle ; le Gestionnaire ne le peut pas", async () => {
    const sql = "update public.profiles set role = 'manager' where id = $1";
    await as(db, superAdmin(), async (tx) => {
      expect(await failure(tx, sql, [f.users.sales])).toBeNull();
    });
    await as(db, { role: "authenticated", userId: f.users.manager }, async (tx) => {
      // La RLS ne laisse le Gestionnaire modifier que son propre profil...
      expect((await tx.query(sql, [f.users.sales])).affectedRows).toBe(0);
      // ... et le trigger lui interdit de changer son propre rôle.
      expect(
        await failure(tx, "update public.profiles set role = 'super_admin' where id = $1", [
          f.users.manager,
        ]),
      ).toMatch(/Seul un super administrateur/);
    });
  });

  it("chacun modifie son nom et son téléphone", async () => {
    await as(db, { role: "authenticated", userId: f.users.sales }, async (tx) => {
      const { affectedRows } = await tx.query(
        "update public.profiles set full_name = 'Moussa Ndiaye', phone_e164 = '+221771234567' where id = $1",
        [f.users.sales],
      );
      expect(affectedRows).toBe(1);
    });
  });

  it("un compte désactivé perd immédiatement tout accès aux données", async () => {
    await as(db, superAdmin(), async (tx) => {
      await tx.query("update public.profiles set is_active = false where id = $1", [
        f.users.manager,
      ]);
      await tx.exec("reset role");
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [f.users.manager]);
      await tx.exec("set local role authenticated");
      const vehicles = await tx.query("select vehicle_id from public.vehicle_private");
      const customers = await tx.query("select id from public.customers");
      expect(vehicles.rows).toEqual([]);
      expect(customers.rows).toEqual([]);
    });
  });

  it("garde toujours au moins un super administrateur actif, même en service_role", async () => {
    await as(db, superAdmin(), async (tx) => {
      expect(
        await failure(tx, "update public.profiles set role = 'manager' where id = $1", [
          f.users.superAdmin,
        ]),
      ).toMatch(/au moins un super administrateur actif/);
    });
    await as(db, { role: "service_role" }, async (tx) => {
      expect(
        await failure(tx, "update public.profiles set is_active = false where id = $1", [
          f.users.superAdmin,
        ]),
      ).toMatch(/au moins un super administrateur actif/);
      // Avec un second super administrateur actif, le premier peut être rétrogradé.
      await tx.query("update public.profiles set role = 'super_admin' where id = $1", [
        f.users.manager,
      ]);
      expect(
        await failure(tx, "update public.profiles set role = 'accountant' where id = $1", [
          f.users.superAdmin,
        ]),
      ).toBeNull();
    });
  });

  it("refuse de changer le rôle d'un compte désactivé", async () => {
    await as(db, superAdmin(), async (tx) => {
      await tx.query("update public.profiles set is_active = false where id = $1", [f.users.sales]);
      expect(
        await failure(tx, "update public.profiles set role = 'manager' where id = $1", [
          f.users.sales,
        ]),
      ).toMatch(/réactivez-le/);
    });
  });

  it("journalise les changements de rôle avec leur auteur", async () => {
    await as(db, superAdmin(), async (tx) => {
      await tx.query("update public.profiles set role = 'accountant' where id = $1", [
        f.users.sales,
      ]);
      const { rows } = await tx.query<{ actor_id: string; action: string }>(
        "select actor_id, action from public.activity_logs where table_name = 'profiles' and record_id = $1 order by id desc limit 1",
        [f.users.sales],
      );
      expect(rows).toEqual([{ actor_id: f.users.superAdmin, action: "UPDATE" }]);
    });
  });
});
