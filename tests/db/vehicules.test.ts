import type { PGlite, Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  COMMERCIAL_STATUSES,
  COMMERCIAL_TRANSITIONS,
  PUBLICATION_STATUSES,
  PUBLICATION_TRANSITIONS,
} from "@/features/vehicles/status";
import { VEHICLE_DOCUMENT_TYPES } from "@/features/vehicles/documents";
import { PURCHASE_CURRENCIES } from "@/utils/money";

import { loadFixtures, type Fixtures } from "./fixtures";
import { as, createTestDb, failure } from "./harness";

// Sprint 4 (EPIC 06) : administration des véhicules.
let db: PGlite;
let f: Fixtures;

beforeAll(async () => {
  db = await createTestDb();
  f = await loadFixtures(db);
});

afterAll(async () => {
  await db.close();
});

const manager = () => ({ role: "authenticated" as const, userId: f.users.manager });
const sales = () => ({ role: "authenticated" as const, userId: f.users.sales });
const accountant = () => ({ role: "authenticated" as const, userId: f.users.accountant });

/** Crée un véhicule dans l'état demandé (contexte de confiance). */
async function vehicleIn(
  tx: Transaction,
  state: { publication?: string; commercial?: string } = {},
): Promise<string> {
  const { rows } = await tx.query<{ id: string }>(
    `insert into public.vehicles (brand_id, model_id, year, condition, fuel, transmission, price_minor, currency_code, commercial_status)
     select brand_id, model_id, 2024, 'new', 'petrol', 'automatic', 1000000, 'XOF', $2::public.commercial_status
     from public.vehicles where id = $1 returning id`,
    [f.vehicleXof, state.commercial ?? "available"],
  );
  const id = rows[0]!.id;
  const path: Record<string, string[]> = {
    draft: [],
    published: ["published"],
    unpublished: ["published", "unpublished"],
    archived: ["archived"],
  };
  for (const step of path[state.publication ?? "draft"]!) {
    await tx.query("update public.vehicles set publication_status = $1 where id = $2", [step, id]);
  }
  return id;
}

describe("transitions d'état : l'interface et la base sont identiques (section 4.2)", () => {
  it.each(PUBLICATION_STATUSES)("publication depuis « %s »", async (from) => {
    await as(db, { role: "service_role" }, async (tx) => {
      for (const to of PUBLICATION_STATUSES.filter((s) => s !== from)) {
        const id = await vehicleIn(tx, { publication: from });
        // En contexte de confiance, un archivé reste modifiable : on teste en Gestionnaire.
        await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [f.users.manager]);
        await tx.exec("set local role authenticated");
        const error = await failure(
          tx,
          "update public.vehicles set publication_status = $1 where id = $2",
          [to, id],
        );
        await tx.exec("reset role");
        expect({ from, to, allowed: error === null }).toEqual({
          from,
          to,
          allowed: PUBLICATION_TRANSITIONS[from].includes(to),
        });
      }
    });
  });

  it.each(COMMERCIAL_STATUSES)("statut commercial depuis « %s »", async (from) => {
    await as(db, { role: "service_role" }, async (tx) => {
      for (const to of COMMERCIAL_STATUSES.filter((s) => s !== from)) {
        const id = await vehicleIn(tx, { commercial: from });
        const error = await failure(
          tx,
          "update public.vehicles set commercial_status = $1 where id = $2",
          [to, id],
        );
        expect({ from, to, allowed: error === null }).toEqual({
          from,
          to,
          allowed: COMMERCIAL_TRANSITIONS[from].includes(to),
        });
      }
    });
  });
});

describe("référentiels TypeScript ↔ base", () => {
  it("les devises d'achat correspondent à la table currencies", async () => {
    const { rows } = await db.query<{ code: string; decimals: number }>(
      "select code, decimals from public.currencies order by code",
    );
    expect(Object.fromEntries(rows.map((r) => [r.code, r.decimals]))).toEqual(
      Object.fromEntries(Object.values(PURCHASE_CURRENCIES).map((c) => [c.code, c.decimals])),
    );
  });

  it("les types de documents correspondent à la contrainte", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      const insert =
        "insert into public.vehicle_documents (vehicle_id, title, document_type, storage_path) values ($1, 'T', $2, $3)";
      for (const type of VEHICLE_DOCUMENT_TYPES) {
        expect(
          await failure(tx, insert, [f.vehicleXof, type, `${f.vehicleXof}/${type}.pdf`]),
        ).toBeNull();
      }
      expect(
        await failure(tx, insert, [f.vehicleXof, "passeport", `${f.vehicleXof}/x.pdf`]),
      ).toMatch(/check constraint/);
    });
  });
});

describe("photos (FA-057, FA-058)", () => {
  async function addImages(tx: Transaction, vehicleId: string, n: number): Promise<string[]> {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      const { rows } = await tx.query<{ id: string }>(
        "insert into public.vehicle_images (vehicle_id, storage_path, position) values ($1, $2, $3) returning id",
        [vehicleId, `${vehicleId}/${i}-${Math.random()}.webp`, i],
      );
      ids.push(rows[0]!.id);
    }
    return ids;
  }

  it("change la couverture de façon atomique (une seule par véhicule)", async () => {
    await as(db, manager(), async (tx) => {
      const id = await vehicleIn(tx);
      const [a, b] = await addImages(tx, id, 2);
      await tx.query("select public.set_vehicle_cover($1)", [a]);
      await tx.query("select public.set_vehicle_cover($1)", [b]);
      const { rows } = await tx.query<{ id: string }>(
        "select id from public.vehicle_images where vehicle_id = $1 and is_cover",
        [id],
      );
      expect(rows).toEqual([{ id: b }]);
    });
  });

  it("réordonne les photos et refuse une liste incomplète", async () => {
    await as(db, manager(), async (tx) => {
      const id = await vehicleIn(tx);
      const [a, b, c] = await addImages(tx, id, 3);
      await tx.query("select public.reorder_vehicle_images($1, $2)", [id, [c, a, b]]);
      const { rows } = await tx.query<{ id: string }>(
        "select id from public.vehicle_images where vehicle_id = $1 order by position",
        [id],
      );
      expect(rows.map((r) => r.id)).toEqual([c, a, b]);
      expect(
        await failure(tx, "select public.reorder_vehicle_images($1, $2)", [id, [a, b]]),
      ).toMatch(/ne correspond pas/);
    });
  });

  it("le Commercial ne modifie pas les photos ; l'anonyme n'appelle pas les fonctions", async () => {
    await as(db, sales(), async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        "select id from public.vehicle_images where vehicle_id = $1",
        [f.vehicleXof],
      );
      expect(await failure(tx, "select public.set_vehicle_cover($1)", [rows[0]!.id])).toMatch(
        /Modification refusée/,
      );
      expect(
        await failure(
          tx,
          "insert into public.vehicle_images (vehicle_id, storage_path) values ($1, 'x/y.webp')",
          [f.vehicleXof],
        ),
      ).toMatch(/row-level security/);
    });
    await as(db, { role: "anon" }, async (tx) => {
      expect(await failure(tx, "select public.set_vehicle_cover(gen_random_uuid())")).toMatch(
        /permission denied/,
      );
    });
  });

  it("fige les photos et documents d'un véhicule archivé", async () => {
    await as(db, manager(), async (tx) => {
      const id = await vehicleIn(tx, { publication: "archived" });
      expect(
        await failure(
          tx,
          "insert into public.vehicle_images (vehicle_id, storage_path) values ($1, $2)",
          [id, `${id}/a.webp`],
        ),
      ).toMatch(/archivé/);
      expect(
        await failure(
          tx,
          "insert into public.vehicle_documents (vehicle_id, title, document_type, storage_path) values ($1, 'CG', 'registration', $2)",
          [id, `${id}/cg.pdf`],
        ),
      ).toMatch(/archivé/);
    });
  });
});

describe("documents et masquage des coûts (FA-059, FA-185)", () => {
  it("cache la facture d'achat au Commercial, la montre au Comptable, interdit sa publication", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      await tx.query(
        `insert into public.vehicle_documents (vehicle_id, title, document_type, storage_path) values
         ($1, 'Facture fournisseur', 'purchase_invoice', 'fx/facture.pdf'),
         ($1, 'Carte grise', 'registration', 'fx/cg.pdf')`,
        [f.vehicleXof],
      );
      expect(
        await failure(
          tx,
          "update public.vehicle_documents set is_public = true where document_type = 'purchase_invoice'",
        ),
      ).toMatch(/invoice_private/);

      const titles = async (userId: string) => {
        await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
        await tx.exec("set local role authenticated");
        const { rows } = await tx.query<{ title: string }>(
          "select title from public.vehicle_documents where vehicle_id = $1 order by title",
          [f.vehicleXof],
        );
        await tx.exec("reset role");
        return rows.map((r) => r.title);
      };
      expect(await titles(f.users.sales)).toEqual(["Carte grise"]);
      expect(await titles(f.users.accountant)).toEqual(["Carte grise", "Facture fournisseur"]);
    });
  });

  it("le Gestionnaire change l'origine commerciale mais pas le prix d'achat", async () => {
    await as(db, manager(), async (tx) => {
      expect(
        await failure(
          tx,
          "update public.vehicle_private set commercial_origin = 'brokerage' where vehicle_id = $1",
          [f.vehicleXof],
        ),
      ).toBeNull();
      expect(
        await failure(
          tx,
          "update public.vehicle_private set purchase_price_minor = 1 where vehicle_id = $1",
          [f.vehicleXof],
        ),
      ).toMatch(/Gestionnaire/);
    });
    await as(db, accountant(), async (tx) => {
      const { affectedRows } = await tx.query(
        "update public.vehicle_private set purchase_price_minor = 25000000, purchase_currency_code = 'XOF' where vehicle_id = $1",
        [f.vehicleXof],
      );
      expect(affectedRows).toBe(1);
    });
  });
});

describe("stockage des fichiers (Supabase Storage)", () => {
  const insertObject = "insert into storage.objects (bucket_id, name) values ($1, $2)";

  it("crée un compartiment public pour les photos et privé pour les documents", async () => {
    const { rows } = await db.query<{ id: string; public: boolean }>(
      "select id, public from storage.buckets where id like 'vehicle-%' order by id",
    );
    expect(rows).toEqual([
      { id: "vehicle-documents", public: false },
      { id: "vehicle-images", public: true },
    ]);
  });

  it("autorise l'envoi par le Gestionnaire, dans le dossier d'un véhicule existant uniquement", async () => {
    await as(db, manager(), async (tx) => {
      expect(
        await failure(tx, insertObject, ["vehicle-images", `${f.vehicleXof}/a.webp`]),
      ).toBeNull();
      expect(await failure(tx, insertObject, ["vehicle-images", "autre/a.webp"])).toMatch(
        /row-level security/,
      );
      expect(
        await failure(tx, insertObject, ["vehicle-images", `${crypto.randomUUID()}/a.webp`]),
      ).toMatch(/row-level security/);
    });
  });

  it("refuse l'envoi au Commercial et à l'anonyme", async () => {
    for (const actor of [sales(), { role: "anon" as const }]) {
      await as(db, actor, async (tx) => {
        expect(
          await failure(tx, insertObject, ["vehicle-images", `${f.vehicleXof}/b.webp`]),
        ).toMatch(/row-level security/);
      });
    }
  });

  it("ne laisse lire le fichier d'une facture d'achat qu'aux rôles autorisés", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      const path = `${f.vehicleXof}/facture.pdf`;
      await tx.query(insertObject, ["vehicle-documents", path]);
      await tx.query(
        "insert into public.vehicle_documents (vehicle_id, title, document_type, storage_path) values ($1, 'Facture', 'purchase_invoice', $2)",
        [f.vehicleXof, path],
      );
      const visible = async (userId: string) => {
        await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
        await tx.exec("set local role authenticated");
        const { rows } = await tx.query("select name from storage.objects where name = $1", [path]);
        await tx.exec("reset role");
        return rows.length;
      };
      expect(await visible(f.users.sales)).toBe(0);
      expect(await visible(f.users.accountant)).toBe(1);
      expect(await visible(f.users.customerA)).toBe(0);
    });
  });
});

describe("liste de l'administration", () => {
  it("est lisible du personnel, avec recherche, et interdite à l'anonyme", async () => {
    await as(db, sales(), async (tx) => {
      const { rows } = await tx.query<{ n: number }>(
        "select count(*)::int as n from public.vehicles_admin_list where search_text like '%mercedes%'",
      );
      expect(rows[0]!.n).toBeGreaterThan(0);
    });
    await as(db, { role: "authenticated", userId: f.users.customerA }, async (tx) => {
      const { rows } = await tx.query("select id from public.vehicles_admin_list");
      expect(rows).toEqual([]);
    });
    await as(db, { role: "anon" }, async (tx) => {
      expect(await failure(tx, "select id from public.vehicles_admin_list")).toMatch(
        /permission denied/,
      );
    });
  });
});
