import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { loadFixtures, type Fixtures } from "./fixtures";
import { createTestDb, failure } from "./harness";

// FA-256 : réservation en ligne des pièces détachées, sans acompte, stock déduit à la
// confirmation et rendu à l'annulation ou à l'expiration.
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
  await db.exec(`
    delete from private.form_submissions;
    delete from private.email_outbox;
    delete from public.part_reservations;
    delete from public.spare_part_images;
    delete from public.spare_parts;
  `);
});

type Actor = { role: "anon" } | { role: "authenticated"; userId: string };
type Tx = Parameters<Parameters<PGlite["transaction"]>[0]>[0];

/** Comme `as` du banc de test, mais la transaction est validée (effets vérifiés ensuite). */
async function as(_db: PGlite, actor: Actor, fn: (tx: Tx) => Promise<void>): Promise<void> {
  await db.transaction(async (tx) => {
    const sub = actor.role === "authenticated" ? actor.userId : "";
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [sub]);
    await tx.exec(`set local role ${actor.role}`);
    await fn(tx);
  });
}

const anon = { role: "anon" as const };
const staff = (userId: string) => ({ role: "authenticated" as const, userId });
let keyCounter = 0;
const key = () => (++keyCounter).toString(16).padStart(64, "0");

async function createPart(
  values: { stock?: number; orderable?: boolean; status?: string; price?: number | null } = {},
): Promise<{ id: string; reference: string }> {
  const { rows } = await db.query<{ id: string; reference: string }>(
    `insert into public.spare_parts (name, stock_quantity, orderable_when_out_of_stock,
                                     publication_status, price_minor)
     values ('Plaquettes de frein avant', $1, $2, $3, $4) returning id, reference`,
    [
      values.stock ?? 5,
      values.orderable ?? true,
      values.status ?? "published",
      values.price === undefined ? 25000 : values.price,
    ],
  );
  return rows[0]!;
}

const SUBMIT =
  "select public.submit_part_reservation($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) as reference";

function submitArgs(
  partId: string,
  over: Partial<{
    quantity: number;
    fulfilment: string;
    address: string | null;
    city: string | null;
    email: string | null;
    terms: boolean;
  }> = {},
) {
  return [
    partId,
    over.quantity ?? 2,
    over.fulfilment ?? "pickup",
    over.address ?? null,
    over.city ?? null,
    "Awa",
    "Diop",
    "+221770000099",
    over.email === undefined ? "awa@example.test" : over.email,
    null,
    over.terms ?? true,
    key(),
  ];
}

async function reserve(partId: string, over: Parameters<typeof submitArgs>[1] = {}) {
  const { rows } = await db.query<{ reference: string }>(SUBMIT, submitArgs(partId, over));
  const { rows: found } = await db.query<{ id: string }>(
    "select id from public.part_reservations where reference = $1",
    [rows[0]!.reference],
  );
  return { reference: rows[0]!.reference, id: found[0]!.id };
}

const stockOf = async (partId: string) =>
  (
    await db.query<{ stock_quantity: number }>(
      "select stock_quantity from public.spare_parts where id = $1",
      [partId],
    )
  ).rows[0]!.stock_quantity;

const CONFIRM = "select public.confirm_part_reservation($1, $2, $3, now() + interval '3 days')";
const CHANGE = "select public.change_part_reservation_status($1, $2, $3)";

describe("demande de réservation depuis le site (FA-256)", () => {
  it("le visiteur réserve une pièce publiée ; le stock n'est pas encore déduit", async () => {
    const part = await createPart({ stock: 5 });
    await as(db, anon, async (tx) => {
      const { rows } = await tx.query<{ reference: string }>(SUBMIT, submitArgs(part.id));
      expect(rows[0]!.reference).toMatch(/^RPD-\d{4}-\d{5}$/);
    });
    const { rows } = await db.query<{
      status: string;
      quantity: number;
      unit_price_minor: number;
      stock_deducted: number;
    }>("select status, quantity, unit_price_minor, stock_deducted from public.part_reservations");
    expect(rows).toEqual([
      { status: "pending", quantity: 2, unit_price_minor: 25000, stock_deducted: 0 },
    ]);
    expect(await stockOf(part.id)).toBe(5);
  });

  it("une pièce sur commande se réserve ; une pièce épuisée, un brouillon non", async () => {
    const onOrder = await createPart({ stock: 0, orderable: true });
    const soldOut = await createPart({ stock: 0, orderable: false });
    const draft = await createPart({ status: "draft" });
    await as(db, anon, async (tx) => {
      expect(await failure(tx, SUBMIT, submitArgs(onOrder.id))).toBeNull();
      expect(await failure(tx, SUBMIT, submitArgs(soldOut.id))).toMatch(/épuisée/);
      expect(await failure(tx, SUBMIT, submitArgs(draft.id))).toMatch(/plus au catalogue/);
    });
  });

  it("vérifie la livraison, la quantité et les conditions", async () => {
    const part = await createPart();
    await as(db, anon, async (tx) => {
      expect(await failure(tx, SUBMIT, submitArgs(part.id, { fulfilment: "delivery" }))).toMatch(
        /adresse de livraison/,
      );
      expect(
        await failure(
          tx,
          SUBMIT,
          submitArgs(part.id, { fulfilment: "delivery", address: "Rue 10, Médina", city: "" }),
        ),
      ).toMatch(/ville de livraison/);
      expect(await failure(tx, SUBMIT, submitArgs(part.id, { quantity: 11 }))).toMatch(
        /Quantité invalide/,
      );
      expect(await failure(tx, SUBMIT, submitArgs(part.id, { terms: false }))).toMatch(
        /conditions/,
      );
      expect(
        await failure(
          tx,
          SUBMIT,
          submitArgs(part.id, { fulfilment: "delivery", address: "Rue 10, Médina", city: "Dakar" }),
        ),
      ).toBeNull();
    });
    const { rows } = await db.query<{ delivery_address: string; delivery_city: string }>(
      "select delivery_address, delivery_city from public.part_reservations",
    );
    expect(rows).toEqual([{ delivery_address: "Rue 10, Médina", delivery_city: "Dakar" }]);
  });

  it("le retrait n'enregistre pas d'adresse, même saisie", async () => {
    const part = await createPart();
    await reserve(part.id, { address: "Rue 10, Médina", city: "Dakar" });
    const { rows } = await db.query("select delivery_address from public.part_reservations");
    expect(rows).toEqual([{ delivery_address: null }]);
  });

  it("prévient l'équipe et le client par e-mail", async () => {
    const part = await createPart();
    await reserve(part.id);
    const { rows } = await db.query<{ template: string; recipient: string | null }>(
      "select template, recipient from private.email_outbox order by recipient nulls first",
    );
    expect(rows).toEqual([
      { template: "part_reservation_received", recipient: null },
      { template: "part_reservation_received", recipient: "awa@example.test" },
    ]);
  });
});

describe("confirmation et stock (FA-256)", () => {
  it("la confirmation déduit le stock et fixe le prix, les frais et la date limite", async () => {
    const part = await createPart({ stock: 5 });
    const r = await reserve(part.id, {
      fulfilment: "delivery",
      address: "Rue 10, Médina",
      city: "Dakar",
    });
    await as(db, staff(f.users.sales), async (tx) => {
      expect(await failure(tx, CONFIRM, [r.id, 24000, 2000])).toBeNull();
    });
    const { rows } = await db.query<{
      status: string;
      unit_price_minor: number;
      delivery_fee_minor: number;
      stock_deducted: number;
    }>(
      "select status, unit_price_minor, delivery_fee_minor, stock_deducted from public.part_reservations",
    );
    expect(rows).toEqual([
      { status: "confirmed", unit_price_minor: 24000, delivery_fee_minor: 2000, stock_deducted: 2 },
    ]);
    expect(await stockOf(part.id)).toBe(3);
  });

  it("refuse si le stock est insuffisant, et exige les frais pour une livraison", async () => {
    const part = await createPart({ stock: 1, orderable: true });
    const pickup = await reserve(part.id, { quantity: 2 });
    const delivery = await reserve(part.id, {
      quantity: 1,
      fulfilment: "delivery",
      address: "Rue 10, Médina",
      city: "Dakar",
    });
    await as(db, staff(f.users.manager), async (tx) => {
      expect(await failure(tx, CONFIRM, [pickup.id, 25000, null])).toMatch(/Stock insuffisant/);
      expect(await failure(tx, CONFIRM, [delivery.id, 25000, null])).toMatch(/frais de livraison/);
      expect(await failure(tx, CONFIRM, [delivery.id, null, 0])).toMatch(/prix unitaire/);
    });
    expect(await stockOf(part.id)).toBe(1);
  });

  it("la date limite doit être dans le futur", async () => {
    const part = await createPart();
    const r = await reserve(part.id);
    await as(db, staff(f.users.manager), async (tx) => {
      expect(
        await failure(
          tx,
          "select public.confirm_part_reservation($1, 25000, null, now() - interval '1 hour')",
          [r.id],
        ),
      ).toMatch(/futur/);
    });
  });

  it("l'annulation d'une réservation confirmée rend le stock ; motif obligatoire", async () => {
    const part = await createPart({ stock: 5 });
    const r = await reserve(part.id);
    await as(db, staff(f.users.sales), async (tx) => {
      await tx.query(CONFIRM, [r.id, 25000, null]);
      expect(await failure(tx, CHANGE, [r.id, "cancelled", " "])).toMatch(/motif/);
      expect(await failure(tx, CHANGE, [r.id, "cancelled", "Client injoignable"])).toBeNull();
    });
    expect(await stockOf(part.id)).toBe(5);
    const { rows } = await db.query<{ template: string }>(
      "select template from private.email_outbox where recipient is not null order by created_at",
    );
    expect(rows.map((r) => r.template)).toEqual([
      "part_reservation_received",
      "part_reservation_confirmed",
      "part_reservation_cancelled",
    ]);
  });

  it("annuler une demande en attente ne touche pas au stock", async () => {
    const part = await createPart({ stock: 5 });
    const r = await reserve(part.id);
    await as(db, staff(f.users.sales), async (tx) => {
      await tx.query(CHANGE, [r.id, "cancelled", "Doublon"]);
    });
    expect(await stockOf(part.id)).toBe(5);
  });

  it("la remise clôt la réservation sans rendre le stock", async () => {
    const part = await createPart({ stock: 5 });
    const r = await reserve(part.id);
    await as(db, staff(f.users.sales), async (tx) => {
      expect(await failure(tx, CHANGE, [r.id, "fulfilled", null])).toMatch(/confirmée/);
      await tx.query(CONFIRM, [r.id, 25000, null]);
      expect(await failure(tx, CHANGE, [r.id, "fulfilled", null])).toBeNull();
      expect(await failure(tx, CHANGE, [r.id, "cancelled", "Erreur"])).toMatch(/close/);
    });
    expect(await stockOf(part.id)).toBe(3);
  });

  it("l'expiration rend le stock des réservations confirmées échues", async () => {
    const part = await createPart({ stock: 5 });
    const due = await reserve(part.id);
    const later = await reserve(part.id, { quantity: 1 });
    await as(db, staff(f.users.manager), async (tx) => {
      await tx.query(CONFIRM, [due.id, 25000, null]);
      await tx.query(CONFIRM, [later.id, 25000, null]);
    });
    expect(await stockOf(part.id)).toBe(2);
    await db.query(
      "update public.part_reservations set expires_at = now() - interval '1 minute' where id = $1",
      [due.id],
    );
    const { rows } = await db.query<{ n: number }>("select public.expire_part_reservations() as n");
    expect(rows[0]!.n).toBe(1);
    expect(await stockOf(part.id)).toBe(4);
    const { rows: statuses } = await db.query<{ id: string; status: string }>(
      "select id, status from public.part_reservations",
    );
    expect(Object.fromEntries(statuses.map((s) => [s.id, s.status]))).toEqual({
      [due.id]: "expired",
      [later.id]: "confirmed",
    });
  });
});

describe("droits des réservations de pièces (FA-256)", () => {
  it("le visiteur ne lit rien ; le comptable lit sans pouvoir confirmer", async () => {
    const part = await createPart();
    const r = await reserve(part.id);
    await as(db, anon, async (tx) => {
      expect(await failure(tx, "select * from public.part_reservations")).toMatch(
        /permission denied/,
      );
      expect(await failure(tx, CONFIRM, [r.id, 25000, null])).toMatch(/permission denied/);
    });
    await as(db, staff(f.users.accountant), async (tx) => {
      const { rows } = await tx.query("select id from public.part_reservations");
      expect(rows).toHaveLength(1);
      expect(await failure(tx, CONFIRM, [r.id, 25000, null])).toMatch(/non autorisée/);
    });
  });

  it("aucune écriture directe, même pour le Super administrateur", async () => {
    const part = await createPart();
    const r = await reserve(part.id);
    await as(db, staff(f.users.superAdmin), async (tx) => {
      expect(
        await failure(
          tx,
          "update public.part_reservations set status = 'fulfilled' where id = $1",
          [r.id],
        ),
      ).toMatch(/permission denied/);
      expect(await failure(tx, "delete from public.part_reservations")).toMatch(
        /permission denied/,
      );
    });
  });

  it("un client connecté ne voit que ses propres réservations", async () => {
    const part = await createPart();
    await reserve(part.id);
    await as(db, staff(f.users.customerA), async (tx) => {
      const { rows } = await tx.query("select id from public.part_reservations");
      expect(rows).toEqual([]);
    });
  });
});

describe("réservations de pièces dans l'espace client (FA-258)", () => {
  it("le client connecté retrouve sa réservation avec la pièce, telle que réservée", async () => {
    const part = await createPart();
    await as(db, staff(f.users.customerA), async (tx) => {
      await tx.query(SUBMIT, submitArgs(part.id));
    });
    // La fiche est renommée puis archivée : la réservation garde le nom d'origine.
    await db.query(
      "update public.spare_parts set name = 'Autre nom', publication_status = 'archived' where id = $1",
      [part.id],
    );
    await as(db, staff(f.users.customerA), async (tx) => {
      const { rows } = await tx.query<{ part_label: string; part_reference: string }>(
        "select part_label, part_reference from public.part_reservations",
      );
      expect(rows).toEqual([
        { part_label: "Plaquettes de frein avant", part_reference: part.reference },
      ]);
      // La table des pièces reste réservée au personnel.
      const parts = await tx.query("select id from public.spare_parts");
      expect(parts.rows).toEqual([]);
    });
  });

  it("le visiteur aussi : le nom de la pièce est copié à la création", async () => {
    const part = await createPart();
    const { id } = await reserve(part.id);
    const { rows } = await db.query<{ part_label: string }>(
      "select part_label from public.part_reservations where id = $1",
      [id],
    );
    expect(rows[0]!.part_label).toBe("Plaquettes de frein avant");
  });
});
