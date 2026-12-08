import type { PGlite, Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { loadFixtures, type Fixtures } from "./fixtures";
import { as, createTestDb, failure } from "./harness";

// Sprint 9 : ventes (FA-115 à FA-120, FA-123), multidevise (FA-124), dépenses (FA-181),
// documents commerciaux numérotés (FA-122, FA-206, FA-207).
let db: PGlite;
let f: Fixtures;
let hilux: string;

beforeAll(async () => {
  db = await createTestDb();
  f = await loadFixtures(db);
  hilux = (
    await db.query<{ id: string }>(
      "select id from public.vehicles where version = 'Double cabine 2.8 D-4D'",
    )
  ).rows[0]!.id;
});

afterAll(async () => {
  await db.close();
});

const LEGAL =
  "update public.business_settings set legal_name = 'Fortuna Auto SARL', ninea = '0012345', rccm = 'SN-DKR-2026-B-1', address = 'Dakar', phone_secondary_e164 = '+221775134272', reservation_validity_hours = 72";
const TAX = "update public.business_settings set invoice_tax_mention = 'TVA non applicable'";

async function switchTo(tx: Transaction, actor: "postgres" | { userId: string }): Promise<void> {
  await tx.exec("reset role");
  if (actor === "postgres") return;
  await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [actor.userId]);
  await tx.exec("set local role authenticated");
}

const user = (userId: string) => ({ role: "authenticated" as const, userId });

async function createSale(
  tx: Transaction,
  vehicleId: string,
  price = 30000000,
  extra: { reservation?: string; customer?: string; currency?: string } = {},
): Promise<string> {
  const { rows } = await tx.query<{ id: string }>(
    "select public.create_sale($1, $2, $3, $4, null, $5) as id",
    [
      extra.customer ?? f.customerA,
      vehicleId,
      price,
      extra.currency ?? "XOF",
      extra.reservation ?? null,
    ],
  );
  return rows[0]!.id;
}

/** Paiement enregistré puis confirmé par le Comptable (l'acteur courant est rétabli après). */
async function pay(
  tx: Transaction,
  target: { sale?: string; reservation?: string },
  amount: number,
  currency = "XOF",
  rateId: string | null = null,
): Promise<string> {
  await switchTo(tx, { userId: f.users.accountant });
  const { rows } = await tx.query<{ id: string }>(
    `insert into public.payments (sale_id, reservation_id, amount_minor, currency_code, exchange_rate_id, method, external_reference)
     values ($1, $2, $3, $4, $5, 'wave', 'WAVE-T') returning id`,
    [target.sale ?? null, target.reservation ?? null, amount, currency, rateId],
  );
  await tx.query("update public.payments set status = 'confirmed' where id = $1", [rows[0]!.id]);
  return rows[0]!.id;
}

async function vehicleStatus(tx: Transaction, id: string): Promise<string> {
  const { rows } = await tx.query<{ commercial_status: string }>(
    "select commercial_status from public.vehicles where id = $1",
    [id],
  );
  return rows[0]!.commercial_status;
}

async function overview(tx: Transaction, id: string) {
  const { rows } = await tx.query<{
    status: string;
    paid_minor: string;
    deposit_paid_minor: string;
    customer_name: string;
  }>(
    "select status, paid_minor, deposit_paid_minor, customer_name from public.sales_overview where id = $1",
    [id],
  );
  return rows[0];
}

/** Réservation A confirmée (acompte de 500 000 XOF encaissé), véhicule réservé. */
async function confirmReservationA(tx: Transaction): Promise<void> {
  await switchTo(tx, "postgres");
  await tx.exec(LEGAL);
  await tx.query("update public.reservations set status = 'awaiting_payment' where id = $1", [
    f.reservationA,
  ]);
  await pay(tx, { reservation: f.reservationA }, 500000);
  await switchTo(tx, { userId: f.users.superAdmin });
  await tx.query("select public.change_reservation_status($1, 'confirmed')", [f.reservationA]);
}

describe("ventes : création et droits (FA-115, FA-116, FA-117)", () => {
  it("laisse le Commercial créer une vente, pas la modifier ni la finaliser", async () => {
    await as(db, user(f.users.sales), async (tx) => {
      const id = await createSale(tx, hilux);
      expect((await overview(tx, id))!.status).toBe("draft");
      expect(await failure(tx, "select public.finalize_sale($1)", [id])).toMatch(
        /Comptable et le Super administrateur/,
      );
      expect(
        await failure(tx, "select public.update_sale($1, 1, 'XOF', current_date)", [id]),
      ).toMatch(/non autorisée/);
      expect(
        await failure(tx, "update public.sales set sale_price_minor = 1 where id = $1", [id]),
      ).toMatch(/permission denied/);
    });
  });

  it("refuse la création au Gestionnaire et l'insertion directe", async () => {
    await as(db, user(f.users.manager), async (tx) => {
      expect(
        await failure(tx, "select public.create_sale($1, $2, 1000, 'XOF')", [f.customerA, hilux]),
      ).toMatch(/non autorisée/);
    });
    await as(db, user(f.users.accountant), async (tx) => {
      expect(
        await failure(
          tx,
          "insert into public.sales (customer_id, vehicle_id, sale_price_minor, currency_code) values ($1, $2, 1000, 'XOF')",
          [f.customerA, hilux],
        ),
      ).toMatch(/permission denied/);
    });
  });

  it("une seule vente ouverte par véhicule ; véhicule réservé : la réservation est exigée", async () => {
    await as(db, user(f.users.accountant), async (tx) => {
      await createSale(tx, hilux);
      expect(
        await failure(tx, "select public.create_sale($1, $2, 1000, 'XOF')", [f.customerB, hilux]),
      ).toMatch(/duplicate key|unique/);
      await confirmReservationA(tx);
      await switchTo(tx, { userId: f.users.accountant });
      expect(
        await failure(tx, "select public.create_sale($1, $2, 1000, 'XOF')", [
          f.customerA,
          f.vehicleXof,
        ]),
      ).toMatch(/rattachez la vente à sa réservation confirmée/);
      expect(
        await failure(tx, "select public.create_sale($1, $2, 1000, 'EUR', null, $3)", [
          f.customerA,
          f.vehicleXof,
          f.reservationA,
        ]),
      ).toMatch(/devise de la réservation/);
    });
  });

  it("refuse une date future et un prix nul", async () => {
    await as(db, user(f.users.accountant), async (tx) => {
      expect(
        await failure(tx, "select public.create_sale($1, $2, 1000, 'XOF', current_date + 5)", [
          f.customerA,
          hilux,
        ]),
      ).toMatch(/futur/);
      expect(
        await failure(tx, "select public.create_sale($1, $2, 0, 'XOF')", [f.customerA, hilux]),
      ).toMatch(/Prix de vente invalide/);
    });
  });
});

describe("ventes : acompte, reste à payer, finalisation (FA-118 à FA-120, section 8)", () => {
  it("compte l'acompte de la réservation et finalise : véhicule vendu, réservation terminée", async () => {
    await as(db, user(f.users.accountant), async (tx) => {
      await confirmReservationA(tx);
      await switchTo(tx, { userId: f.users.sales });
      const id = await createSale(tx, f.vehicleXof, 2000000, { reservation: f.reservationA });

      await switchTo(tx, { userId: f.users.accountant });
      let o = (await overview(tx, id))!;
      expect(Number(o.deposit_paid_minor)).toBe(500000);
      expect(Number(o.paid_minor)).toBe(500000);
      expect(await failure(tx, "select public.finalize_sale($1)", [id])).toMatch(
        /non intégralement encaissé/,
      );

      await pay(tx, { sale: id }, 1000000);
      await pay(tx, { sale: id }, 500000);
      o = (await overview(tx, id))!;
      expect(Number(o.paid_minor)).toBe(2000000);

      await tx.query("select public.finalize_sale($1)", [id]);
      expect((await overview(tx, id))!.status).toBe("finalized");
      expect(await vehicleStatus(tx, f.vehicleXof)).toBe("sold");
      const { rows } = await tx.query<{ status: string }>(
        "select status from public.reservations where id = $1",
        [f.reservationA],
      );
      expect(rows[0]!.status).toBe("completed");
      expect(await failure(tx, "select public.cancel_sale($1, 'Erreur')", [id])).toMatch(
        /déjà finalisée/,
      );
    });
  });

  it("finalise sans réservation (disponible → vendu) et déduit les remboursements", async () => {
    await as(db, user(f.users.accountant), async (tx) => {
      const id = await createSale(tx, hilux, 1000000);
      const paymentId = await pay(tx, { sale: id }, 1000000);
      await tx.query(
        "insert into public.refunds (payment_id, amount_minor, currency_code, reason, method) values ($1, 100000, 'XOF', 'Geste commercial', 'cash')",
        [paymentId],
      );
      expect(Number((await overview(tx, id))!.paid_minor)).toBe(900000);
      expect(await failure(tx, "select public.finalize_sale($1)", [id])).toMatch(
        /non intégralement/,
      );

      // Paramètre : finalisation possible avec un solde restant.
      await switchTo(tx, "postgres");
      await tx.exec("update public.business_settings set sale_requires_full_payment = false");
      await switchTo(tx, { userId: f.users.accountant });
      await tx.query("select public.finalize_sale($1)", [id]);
      expect(await vehicleStatus(tx, hilux)).toBe("sold");
      expect(
        await failure(tx, "select public.create_sale($1, $2, 1000, 'XOF')", [f.customerB, hilux]),
      ).toMatch(/déjà vendu/);
    });
  });

  it("annule une vente en brouillon avec motif ; plus aucun paiement ensuite", async () => {
    await as(db, user(f.users.accountant), async (tx) => {
      const id = await createSale(tx, hilux);
      expect(await failure(tx, "select public.cancel_sale($1, '  ')", [id])).toMatch(/motif/);
      await tx.query("select public.cancel_sale($1, 'Client désisté')", [id]);
      expect((await overview(tx, id))!.status).toBe("cancelled");
      expect(
        await failure(
          tx,
          "insert into public.payments (sale_id, amount_minor, currency_code, method) values ($1, 1000, 'XOF', 'cash')",
          [id],
        ),
      ).toMatch(/Vente annulée/);
      // Le véhicule redevient vendable.
      await createSale(tx, hilux);
    });
  });

  it("verrouille la devise d'une vente qui a des paiements", async () => {
    await as(db, user(f.users.accountant), async (tx) => {
      const id = await createSale(tx, hilux);
      await tx.query(
        "insert into public.payments (sale_id, amount_minor, currency_code, method) values ($1, 1000, 'XOF', 'cash')",
        [id],
      );
      expect(
        await failure(tx, "select public.update_sale($1, 50000, 'EUR', current_date)", [id]),
      ).toMatch(/Devise verrouillée/);
      await tx.query("select public.update_sale($1, 25000000, 'XOF', current_date)", [id]);
    });
  });

  it("le client ne lit que ses achats dans la vue de suivi", async () => {
    await as(db, user(f.users.accountant), async (tx) => {
      const id = await createSale(tx, hilux);
      await switchTo(tx, { userId: f.users.customerA });
      expect((await overview(tx, id))!.customer_name).toBe("Awa Test");
      await switchTo(tx, { userId: f.users.customerB });
      expect(await overview(tx, id)).toBeUndefined();
    });
  });
});

describe("multidevise : conversion au taux figé (FA-124)", () => {
  it("convertit un paiement en EUR pour une vente en XOF avec le taux enregistré", async () => {
    await as(db, user(f.users.accountant), async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        "insert into public.exchange_rates (base_currency, quote_currency, rate, rate_date, source) values ('EUR', 'XOF', 655.957, current_date, 'BCEAO') returning id",
      );
      const rate = rows[0]!.id;
      const id = await createSale(tx, hilux, 1311914);
      // 2 000,00 EUR = 1 311 914 XOF.
      const paymentId = await pay(tx, { sale: id }, 200000, "EUR", rate);
      const p = await tx.query<{ converted_amount_minor: string }>(
        "select converted_amount_minor from public.payments where id = $1",
        [paymentId],
      );
      expect(Number(p.rows[0]!.converted_amount_minor)).toBe(1311914);
      expect(Number((await overview(tx, id))!.paid_minor)).toBe(1311914);

      // Remboursement de 50 % dans la devise du paiement : contre-valeur au même taux.
      await tx.query(
        "insert into public.refunds (payment_id, amount_minor, currency_code, reason, method) values ($1, 100000, 'EUR', 'Retour', 'bank_transfer')",
        [paymentId],
      );
      expect(Number((await overview(tx, id))!.paid_minor)).toBe(655957);
    });
  });

  it("ignore un montant converti fourni par l'appelant", async () => {
    await as(db, user(f.users.accountant), async (tx) => {
      const id = await createSale(tx, hilux);
      const { rows } = await tx.query<{ converted_amount_minor: string | null }>(
        "insert into public.payments (sale_id, amount_minor, currency_code, method, converted_amount_minor) values ($1, 1000, 'XOF', 'cash', 999999) returning converted_amount_minor",
        [id],
      );
      expect(rows[0]!.converted_amount_minor).toBeNull();
    });
  });
});

describe("dépenses (FA-181, section 14.2)", () => {
  const insert =
    "insert into public.expenses (category, amount_minor, currency_code, exchange_rate_id, converted_currency_code, incurred_on, vehicle_id) values ($1, $2, $3, $4, $5, current_date, $6) returning id, converted_amount_minor";

  it("convertit au taux figé, interdit la modification et la suppression, annule avec motif", async () => {
    await as(db, user(f.users.accountant), async (tx) => {
      const rate = (
        await tx.query<{ id: string }>(
          "insert into public.exchange_rates (base_currency, quote_currency, rate, rate_date, source) values ('USD', 'XOF', 600, current_date, 'Banque') returning id",
        )
      ).rows[0]!.id;
      const { rows } = await tx.query<{ id: string; converted_amount_minor: string }>(insert, [
        "Préparation",
        15000,
        "USD",
        rate,
        "XOF",
        hilux,
      ]);
      const id = rows[0]!.id;
      expect(Number(rows[0]!.converted_amount_minor)).toBe(90000);

      expect(
        await failure(tx, "update public.expenses set amount_minor = 1 where id = $1", [id]),
      ).toMatch(/permission denied/);
      expect(await failure(tx, "delete from public.expenses where id = $1", [id])).toMatch(
        /permission denied/,
      );
      await tx.query("select public.cancel_expense($1, 'Saisie en double')", [id]);
      expect(await failure(tx, "select public.cancel_expense($1, 'Encore')", [id])).toMatch(
        /déjà annulée/,
      );
    });
  });

  it("réserve la saisie au Comptable et au Super administrateur ; lecture Gestionnaire", async () => {
    await as(db, user(f.users.manager), async (tx) => {
      expect(await failure(tx, insert, ["Loyer", 100000, "XOF", null, null, null])).toMatch(
        /row-level security/,
      );
      await tx.query("select id from public.expenses");
    });
    await as(db, user(f.users.sales), async (tx) => {
      const { rows } = await tx.query("select id from public.expenses");
      expect(rows).toEqual([]);
    });
    await as(db, user(f.users.accountant), async (tx) => {
      expect(
        await failure(
          tx,
          "insert into public.expenses (category, amount_minor, currency_code, incurred_on) values ('Loyer', 1, 'XOF', current_date + 3)",
        ),
      ).toMatch(/futur/);
    });
  });
});

describe("documents commerciaux numérotés (FA-122, FA-206, FA-207)", () => {
  const issue = "select public.issue_commercial_document($1, $2) as id";

  async function doc(tx: Transaction, id: string) {
    const { rows } = await tx.query<{
      number: string;
      sequence_number: number;
      total_minor: string;
      snapshot: Record<string, unknown>;
    }>(
      "select number, sequence_number, total_minor, snapshot from public.commercial_documents where id = $1",
      [id],
    );
    return rows[0]!;
  }

  it("exige les mentions légales, numérote sans trou et renvoie le document existant", async () => {
    await as(db, user(f.users.accountant), async (tx) => {
      const sale = await createSale(tx, hilux);
      const p1 = await pay(tx, { sale }, 1000);
      const p2 = await pay(tx, { sale }, 2000);
      expect(await failure(tx, issue, ["payment_receipt", p1])).toMatch(
        /Mentions légales à compléter.*raison sociale, NINEA, RCCM, adresse/,
      );

      await switchTo(tx, "postgres");
      await tx.exec(LEGAL);
      await switchTo(tx, { userId: f.users.accountant });
      const d1 = (await tx.query<{ id: string }>(issue, ["payment_receipt", p1])).rows[0]!.id;
      const d2 = (await tx.query<{ id: string }>(issue, ["payment_receipt", p2])).rows[0]!.id;
      const year = new Date().getFullYear();
      expect((await doc(tx, d1)).number).toBe(`REC-${year}-00001`);
      expect((await doc(tx, d2)).number).toBe(`REC-${year}-00002`);
      expect((await tx.query<{ id: string }>(issue, ["payment_receipt", p1])).rows[0]!.id).toBe(d1);

      const snapshot = (await doc(tx, d1)).snapshot as {
        company: { ninea: string; phone_secondary_e164: string | null };
        customer: { name: string };
      };
      expect(snapshot.company.ninea).toBe("0012345");
      // FA-249 : le second numéro est figé avec les autres coordonnées.
      expect(snapshot.company.phone_secondary_e164).toBe("+221775134272");
      expect(snapshot.customer.name).toBe("Awa Test");

      expect(
        await failure(tx, "update public.commercial_documents set total_minor = 1 where id = $1", [
          d1,
        ]),
      ).toMatch(/permission denied/);
    });
  });

  it("refuse un reçu pour un paiement en attente et une facture sans mention fiscale", async () => {
    await as(db, user(f.users.accountant), async (tx) => {
      await switchTo(tx, "postgres");
      await tx.exec(LEGAL);
      await tx.exec("update public.business_settings set sale_requires_full_payment = false");
      await switchTo(tx, { userId: f.users.accountant });
      const sale = await createSale(tx, hilux);
      const { rows } = await tx.query<{ id: string }>(
        "insert into public.payments (sale_id, amount_minor, currency_code, method) values ($1, 1000, 'XOF', 'cash') returning id",
        [sale],
      );
      expect(await failure(tx, issue, ["payment_receipt", rows[0]!.id])).toMatch(
        /paiement confirmé/,
      );
      expect(await failure(tx, issue, ["sales_invoice", sale])).toMatch(/vente finalisée/);
      await tx.query(
        "update public.payments set status = 'rejected', rejected_reason = 'Erreur' where id = $1",
        [rows[0]!.id],
      );
      await tx.query("select public.finalize_sale($1)", [sale]);
      expect(await failure(tx, issue, ["sales_invoice", sale])).toMatch(/Mention fiscale/);

      await switchTo(tx, "postgres");
      await tx.exec(TAX);
      await switchTo(tx, { userId: f.users.accountant });
      const id = (await tx.query<{ id: string }>(issue, ["sales_invoice", sale])).rows[0]!.id;
      const d = await doc(tx, id);
      expect(d.number).toMatch(/^FAC-\d{4}-00001$/);
      expect(Number(d.total_minor)).toBe(30000000);
      expect((d.snapshot as { tax_mention: string }).tax_mention).toBe("TVA non applicable");
    });
  });

  it("limite les reçus au Comptable ; le Commercial émet la confirmation de réservation", async () => {
    await as(db, user(f.users.accountant), async (tx) => {
      await confirmReservationA(tx);
      const { rows } = await tx.query<{ id: string }>(
        "select id from public.payments where reservation_id = $1",
        [f.reservationA],
      );
      await switchTo(tx, { userId: f.users.sales });
      expect(await failure(tx, issue, ["payment_receipt", rows[0]!.id])).toMatch(/Comptable/);
      const id = (
        await tx.query<{ id: string }>(issue, ["reservation_confirmation", f.reservationA])
      ).rows[0]!.id;
      expect((await doc(tx, id)).number).toMatch(/^CNF-\d{4}-00001$/);

      // Le client lit le document de sa réservation ; l'autre client ne le voit pas.
      await switchTo(tx, { userId: f.users.customerA });
      expect(
        (await tx.query("select id from public.commercial_documents where id = $1", [id])).rows,
      ).toHaveLength(1);
      await switchTo(tx, { userId: f.users.customerB });
      expect(
        (await tx.query("select id from public.commercial_documents where id = $1", [id])).rows,
      ).toHaveLength(0);
    });
  });
});
