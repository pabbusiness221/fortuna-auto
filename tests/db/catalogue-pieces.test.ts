import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { loadFixtures, type Fixtures } from "./fixtures";
import { as, createTestDb, failure } from "./harness";

// FA-255 : catalogue des pièces détachées (droits, vue publique, stock, demande rattachée).
let db: PGlite;
let f: Fixtures;

beforeAll(async () => {
  db = await createTestDb();
  f = await loadFixtures(db);
});

afterAll(async () => {
  await db.close();
});

beforeEach(async () => {
  await db.exec(
    "delete from private.form_submissions; delete from public.messages; delete from public.spare_part_images; delete from public.spare_parts;",
  );
});

const anon = { role: "anon" as const };
const staff = (userId: string) => ({ role: "authenticated" as const, userId });
const key = (n: number) => n.toString(16).padStart(64, "0");

async function createPart(
  values: Partial<Record<string, string | number | boolean | null>> = {},
): Promise<{ id: string; reference: string }> {
  const v = {
    name: "Plaquettes de frein avant",
    stock_quantity: 4,
    orderable_when_out_of_stock: true,
    publication_status: "published",
    price_minor: 25000,
    ...values,
  };
  const { rows } = await db.query<{ id: string; reference: string }>(
    `insert into public.spare_parts (name, stock_quantity, orderable_when_out_of_stock,
                                     publication_status, price_minor)
     values ($1, $2, $3, $4, $5) returning id, reference`,
    [v.name, v.stock_quantity, v.orderable_when_out_of_stock, v.publication_status, v.price_minor],
  );
  return rows[0]!;
}

describe("pièces : droits (FA-255)", () => {
  it("le Gestionnaire crée et modifie une pièce ; le Commercial la lit sans la modifier", async () => {
    await as(db, staff(f.users.manager), async (tx) => {
      expect(
        await failure(tx, "insert into public.spare_parts (name) values ('Filtre à huile')"),
      ).toBeNull();
    });
    const part = await createPart({ publication_status: "draft" });
    await as(db, staff(f.users.sales), async (tx) => {
      const { rows } = await tx.query("select id from public.spare_parts");
      expect(rows).toHaveLength(1);
      await tx.query("update public.spare_parts set stock_quantity = 99 where id = $1", [part.id]);
    });
    const { rows } = await db.query<{ stock_quantity: number }>(
      "select stock_quantity from public.spare_parts where id = $1",
      [part.id],
    );
    expect(rows[0]!.stock_quantity).toBe(4);
  });

  it("le visiteur et le client ne lisent jamais la table (ni le stock exact)", async () => {
    await createPart();
    await as(db, anon, async (tx) => {
      expect(await failure(tx, "select * from public.spare_parts")).toMatch(/permission denied/);
      expect(await failure(tx, "select * from public.spare_part_images")).toMatch(
        /permission denied/,
      );
    });
    await as(db, staff(f.users.customerA), async (tx) => {
      const { rows } = await tx.query("select id from public.spare_parts");
      expect(rows).toEqual([]);
    });
  });

  it("seul le Super administrateur supprime, et uniquement un brouillon", async () => {
    const draft = await createPart({ publication_status: "draft" });
    const published = await createPart({ name: "Filtre à air" });
    await as(db, staff(f.users.manager), async (tx) => {
      const { rows } = await tx.query("delete from public.spare_parts returning id");
      expect(rows).toEqual([]);
    });
    await as(db, staff(f.users.superAdmin), async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        "delete from public.spare_parts returning id",
      );
      expect(rows.map((r) => r.id)).toEqual([draft.id]);
    });
    expect(published.reference).toMatch(/^PCE-\d{4}-\d{5}$/);
  });

  it("une pièce archivée est figée et ne revient pas en brouillon", async () => {
    const part = await createPart();
    await as(db, staff(f.users.manager), async (tx) => {
      expect(
        await failure(
          tx,
          "update public.spare_parts set publication_status = 'draft' where id = $1",
          [part.id],
        ),
      ).toMatch(/Transition de publication interdite/);
    });
    await db.query("update public.spare_parts set publication_status = 'archived' where id = $1", [
      part.id,
    ]);
    await as(db, staff(f.users.manager), async (tx) => {
      expect(
        await failure(tx, "update public.spare_parts set name = 'Autre' where id = $1", [part.id]),
      ).toMatch(/archivée/);
    });
  });
});

describe("catalogue public des pièces (FA-255)", () => {
  it("n'expose que les pièces publiées, avec leur disponibilité et sans le stock", async () => {
    await createPart({ name: "En stock", stock_quantity: 3 });
    await createPart({ name: "Sur commande", stock_quantity: 0 });
    await createPart({ name: "Épuisée", stock_quantity: 0, orderable_when_out_of_stock: false });
    await createPart({ name: "Brouillon", publication_status: "draft" });
    await createPart({ name: "Dépubliée", publication_status: "published" }).then((p) =>
      db.query("update public.spare_parts set publication_status = 'unpublished' where id = $1", [
        p.id,
      ]),
    );

    await as(db, anon, async (tx) => {
      const { rows } = await tx.query<{ name: string; availability: string }>(
        "select name, availability from public.spare_parts_public",
      );
      expect(rows.sort((a, b) => a.name.localeCompare(b.name, "fr"))).toEqual([
        { name: "En stock", availability: "in_stock" },
        { name: "Épuisée", availability: "out_of_stock" },
        { name: "Sur commande", availability: "on_order" },
      ]);
      expect(await failure(tx, "select stock_quantity from public.spare_parts_public")).toMatch(
        /stock_quantity/,
      );
    });
  });

  it("la couverture est la première photo ; les photos d'un brouillon restent cachées", async () => {
    const part = await createPart();
    const draft = await createPart({ name: "Brouillon", publication_status: "draft" });
    await db.query(
      `insert into public.spare_part_images (spare_part_id, storage_path, position) values
         ($1, $3, 1), ($1, $4, 0), ($2, $5, 0)`,
      [part.id, draft.id, `${part.id}/b.webp`, `${part.id}/a.webp`, `${draft.id}/c.webp`],
    );
    await as(db, anon, async (tx) => {
      const { rows } = await tx.query<{ cover_image_path: string }>(
        "select cover_image_path from public.spare_parts_public",
      );
      expect(rows).toEqual([{ cover_image_path: `${part.id}/a.webp` }]);
      const images = await tx.query("select id from public.spare_part_images_public");
      expect(images.rows).toHaveLength(2);
    });
  });

  it("le nouvel ordre des photos s'applique en une fois", async () => {
    const part = await createPart();
    const { rows } = await db.query<{ id: string }>(
      `insert into public.spare_part_images (spare_part_id, storage_path, position) values
         ($1, $2, 0), ($1, $3, 1) returning id`,
      [part.id, `${part.id}/a.webp`, `${part.id}/b.webp`],
    );
    await as(db, staff(f.users.manager), async (tx) => {
      await tx.query("select public.reorder_spare_part_images($1, $2)", [
        part.id,
        [rows[1]!.id, rows[0]!.id],
      ]);
      const { rows: cover } = await tx.query<{ cover_image_path: string }>(
        "select cover_image_path from public.spare_parts_public",
      );
      expect(cover).toEqual([{ cover_image_path: `${part.id}/b.webp` }]);
    });
  });

  it("les catégories sont lisibles par tous, modifiables par l'équipe véhicules seulement", async () => {
    await as(db, anon, async (tx) => {
      const { rows } = await tx.query("select slug from public.part_categories");
      expect(rows.length).toBeGreaterThan(0);
      expect(
        await failure(tx, "insert into public.part_categories (name, slug) values ('X', 'x')"),
      ).toMatch(/permission denied/);
    });
    await as(db, staff(f.users.sales), async (tx) => {
      expect(
        await failure(tx, "insert into public.part_categories (name, slug) values ('Xy', 'xy')"),
      ).toMatch(/row-level security/);
    });
  });
});

describe("demande visant une pièce du catalogue (FA-255)", () => {
  const SUBMIT = "select public.submit_parts_request($1, $2, $3, $4, $5, $6, $7, $8)";
  const args = (partId: string | null) => [
    "Moussa Ndiaye",
    "+221770000011",
    null,
    "Toyota Hilux 2022",
    "Plaquettes de frein avant",
    null,
    key(1),
    partId,
  ];

  it("rattache la demande à la pièce publiée et cite sa référence", async () => {
    const part = await createPart();
    await as(db, anon, async (tx) => {
      expect(await failure(tx, SUBMIT, args(part.id))).toBeNull();
    });
    await db.query(SUBMIT, args(part.id));
    const { rows } = await db.query<{ spare_part_id: string; body: string }>(
      "select spare_part_id, body from public.messages",
    );
    expect(rows[0]!.spare_part_id).toBe(part.id);
    expect(rows[0]!.body).toContain(`Pièce du catalogue : ${part.reference}`);
  });

  it("refuse une pièce non publiée", async () => {
    const draft = await createPart({ publication_status: "draft" });
    await as(db, anon, async (tx) => {
      expect(await failure(tx, SUBMIT, args(draft.id))).toMatch(/plus au catalogue/);
    });
  });

  it("l'ancien appel sans pièce reste valide", async () => {
    await as(db, anon, async (tx) => {
      expect(
        await failure(tx, "select public.submit_parts_request($1, $2, $3, $4, $5, $6, $7)", [
          ...args(null).slice(0, 7),
        ]),
      ).toBeNull();
    });
  });
});
