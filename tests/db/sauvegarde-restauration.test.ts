import { readFileSync } from "node:fs";

import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { loadFixtures } from "./fixtures";
import { as, createTestDb, failure } from "./harness";

// FA-193 : test de restauration. On sauvegarde la base de test complète (migrations, seed,
// jeu d'essai), on la restaure dans une instance neuve, puis on exécute la requête de
// vérification de la procédure (supabase/verification-restauration.sql) sur les deux bases.
const VERIFICATION = readFileSync("supabase/verification-restauration.sql", "utf8");

type Check = { controle: string; valeur: string };
let original: PGlite;
let restored: PGlite;

beforeAll(async () => {
  original = await createTestDb();
  await loadFixtures(original);
  const dump = await original.dumpDataDir("none");
  restored = new PGlite({ loadDataDir: dump, extensions: { pgcrypto } });
  await restored.waitReady;
});

afterAll(async () => {
  await Promise.all([original.close(), restored.close()]);
});

const verify = async (db: PGlite) => (await db.query<Check>(VERIFICATION)).rows;

describe("restauration d'une sauvegarde (FA-193)", () => {
  it("restitue exactement les données et la configuration de sécurité", async () => {
    const before = await verify(original);
    expect(before.length).toBeGreaterThan(10);
    expect(await verify(restored)).toEqual(before);
  });

  it("la requête de vérification détecte une sauvegarde incomplète", async () => {
    const before = await verify(original);
    await restored.exec("begin");
    try {
      await restored.exec("set local session_replication_role = replica");
      await restored.exec("delete from public.reservations");
      const after = await verify(restored);
      expect(after).not.toEqual(before);
      expect(after.find((c) => c.controle === "donnees.reservations")?.valeur).toBe("0");
    } finally {
      await restored.exec("rollback");
    }
  });

  it("les contrôles de sécurité de la procédure valent ce qui est attendu", async () => {
    const checks = Object.fromEntries((await verify(original)).map((c) => [c.controle, c.valeur]));
    expect(checks["securite.tables_sans_rls"]).toBe("0");
    expect(checks["securite.fonctions_anonymes"]).toBe(
      "reservation_quote,submit_brokerage_request,submit_contact_message,submit_part_reservation,submit_parts_request,submit_reservation",
    );
    expect(checks["securite.lectures_anonymes"]).not.toMatch(/customers|payments|vehicle_private/);
  });

  it("la base restaurée applique toujours la sécurité au niveau des lignes", async () => {
    await as(restored, { role: "anon" }, async (tx) => {
      expect(await failure(tx, "select * from public.customers limit 1")).toMatch(
        /permission denied/,
      );
    });
  });
});
