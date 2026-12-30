import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { netPaidMinor } from "@/features/payments/format";

import { loadFixtures, type Fixtures } from "./fixtures";
import { as, createTestDb, failure } from "./harness";

// FA-285 : le client lit le montant et la date de ses remboursements, rien d'autre.
let db: PGlite;
let f: Fixtures;
let payment: string;

const user = (userId: string) => ({ role: "authenticated", userId }) as const;
const READ = "select * from public.reservation_refunds($1)";

beforeAll(async () => {
  db = await createTestDb();
  f = await loadFixtures(db);
  payment = (
    await db.query<{ id: string }>(
      "insert into public.payments (reservation_id, amount_minor, currency_code, method, status, confirmed_by, confirmed_at) values ($1, 500000, 'XOF', 'wave', 'confirmed', $2, now()) returning id",
      [f.reservationA, f.users.accountant],
    )
  ).rows[0]!.id;
  for (const amount of [200000, 100000]) {
    await db.query(
      "insert into public.refunds (payment_id, amount_minor, currency_code, reason, method, validated_by) values ($1, $2, 'XOF', 'Motif interne', 'wave', $3)",
      [payment, amount, f.users.accountant],
    );
  }
});

afterAll(async () => {
  await db.close();
});

describe("remboursements dans l'espace client (FA-285)", () => {
  it("le client lit ses remboursements, sans motif ni auteur", async () => {
    await as(db, user(f.users.customerA), async (tx) => {
      const { rows, fields } = await tx.query<{ payment_id: string; amount_minor: number }>(READ, [
        f.reservationA,
      ]);
      expect(rows.map((r) => Number(r.amount_minor)).sort()).toEqual([100000, 200000]);
      expect(rows.every((r) => r.payment_id === payment)).toBe(true);
      expect(fields.map((c) => c.name)).toEqual(["payment_id", "amount_minor", "refunded_at"]);
      // La table elle-même lui reste fermée.
      expect((await tx.query("select id from public.refunds")).rows).toEqual([]);
    });
  });

  it("un autre client n'obtient rien, un visiteur ne peut pas appeler la fonction", async () => {
    await as(db, user(f.users.customerB), async (tx) => {
      expect((await tx.query(READ, [f.reservationA])).rows).toEqual([]);
    });
    await as(db, { role: "anon" }, async (tx) => {
      expect(await failure(tx, READ, [f.reservationA])).toMatch(/permission denied/);
    });
  });

  it("le personnel lit ceux de toutes les réservations", async () => {
    for (const id of [f.users.sales, f.users.accountant, f.users.manager]) {
      await as(db, user(id), async (tx) => {
        expect((await tx.query(READ, [f.reservationA])).rows).toHaveLength(2);
      });
    }
  });

  it("le client garde l'accès après la fusion de deux fiches", async () => {
    await as(db, user(f.users.superAdmin), async (tx) => {
      await tx.exec("reset role");
      await tx.query("update public.customers set profile_id = null where id = $1", [f.customerA]);
      await tx.query("select private.merge_customer_records($1, $2)", [f.customerA, f.customerB]);
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [f.users.customerB]);
      await tx.exec("set local role authenticated");
      expect((await tx.query(READ, [f.reservationA])).rows).toHaveLength(2);
    });
  });

  it("le site calcule le même encaissé net que la base", async () => {
    const { rows } = await db.query<{ net: string }>(
      "select private.payment_net_minor(p) as net from public.payments p where id = $1",
      [payment],
    );
    const net = netPaidMinor({
      amount_minor: 500000,
      converted_amount_minor: null,
      status: "confirmed",
      refunds: [{ amount_minor: 200000 }, { amount_minor: 100000 }],
    });
    expect(BigInt(rows[0]!.net)).toBe(net);
  });
});
