import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { loadFixtures, type Fixtures } from "./fixtures";
import { as, createTestDb, failure } from "./harness";

// Règles métier portées par la base (sections 4.2, 4.5, 4.7, 13, 14).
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

describe("états du véhicule (section 4.2)", () => {
  it("refuse les transitions de publication non prévues", async () => {
    await as(db, manager(), async (tx) => {
      expect(
        await failure(
          tx,
          "update public.vehicles set publication_status = 'unpublished' where id = $1",
          [f.vehicleDraft],
        ),
      ).toMatch(/Transition de publication interdite/);
      expect(
        await failure(
          tx,
          "update public.vehicles set publication_status = 'published' where id = $1",
          [f.vehicleDraft],
        ),
      ).toBeNull();
    });
  });

  it("refuse disponible → vendu sans réservation, accepte réservé → vendu", async () => {
    await as(db, manager(), async (tx) => {
      const sql = "update public.vehicles set commercial_status = $1 where id = $2";
      expect(await failure(tx, sql, ["sold", f.vehicleXof])).toMatch(/statut commercial interdite/);
      expect(await failure(tx, sql, ["reserved", f.vehicleXof])).toBeNull();
      expect(await failure(tx, sql, ["sold", f.vehicleXof])).toBeNull();
    });
  });

  it("fige un véhicule archivé", async () => {
    await as(db, manager(), async (tx) => {
      await tx.query("update public.vehicles set publication_status = 'archived' where id = $1", [
        f.vehicleXof,
      ]);
      expect(
        await failure(tx, "update public.vehicles set color = 'Bleu' where id = $1", [
          f.vehicleXof,
        ]),
      ).toMatch(/archivé/);
    });
  });

  it("historise les changements d'état et les modifications", async () => {
    await as(db, manager(), async (tx) => {
      await tx.query(
        "update public.vehicles set publication_status = 'unpublished', color = 'Argent' where id = $1",
        [f.vehicleXof],
      );
      const { rows } = await tx.query<{
        event: string;
        old_value: string | null;
        new_value: string | null;
        changed_fields: string[] | null;
        changed_by: string;
      }>(
        "select event, old_value, new_value, changed_fields, changed_by from public.vehicle_history where vehicle_id = $1 and event <> 'created' order by id",
        [f.vehicleXof],
      );
      expect(rows).toEqual([
        {
          event: "publication",
          old_value: "published",
          new_value: "unpublished",
          changed_fields: null,
          changed_by: f.users.manager,
        },
        {
          event: "updated",
          old_value: null,
          new_value: null,
          changed_fields: ["color"],
          changed_by: f.users.manager,
        },
      ]);
    });
  });

  it("crée la fiche privée avec le véhicule et une référence unique", async () => {
    await as(db, manager(), async (tx) => {
      const { rows } = await tx.query<{ id: string; reference: string }>(
        `insert into public.vehicles (brand_id, model_id, year, condition, fuel, transmission, price_minor, currency_code)
         select brand_id, model_id, 2024, 'new', 'petrol', 'automatic', 15000000, 'XOF'
         from public.vehicles where id = $1 returning id, reference`,
        [f.vehicleXof],
      );
      expect(rows[0]!.reference).toMatch(/^VEH-\d{4}-\d{5}$/);
      const priv = await tx.query(
        "select commercial_origin from public.vehicle_private where vehicle_id = $1",
        [rows[0]!.id],
      );
      expect(priv.rows).toEqual([{ commercial_origin: "own_stock" }]);
    });
  });

  it("refuse un modèle qui n'appartient pas à la marque et une devise hors XOF/EUR", async () => {
    await as(db, manager(), async (tx) => {
      expect(
        await failure(
          tx,
          `insert into public.vehicles (brand_id, model_id, year, condition, fuel, transmission, price_minor, currency_code)
           select (select id from public.brands where slug = 'kia'), model_id, 2024, 'new', 'petrol', 'automatic', 1, 'XOF'
           from public.vehicles where id = $1`,
          [f.vehicleXof],
        ),
      ).toMatch(/foreign key/);
      expect(
        await failure(
          tx,
          `insert into public.vehicles (brand_id, model_id, year, condition, fuel, transmission, price_minor, currency_code)
           select brand_id, model_id, 2024, 'new', 'petrol', 'automatic', 1, 'USD' from public.vehicles where id = $1`,
          [f.vehicleXof],
        ),
      ).toMatch(/check constraint/);
    });
  });

  it("interdit la suppression d'un véhicule ayant une réservation", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      expect(
        await failure(tx, "delete from public.vehicles where id = $1", [f.vehicleXof]),
      ).toMatch(/foreign key/);
    });
  });
});

describe("réservations (section 4.5)", () => {
  const confirm =
    "update public.reservations set status = $1, confirmed_at = now(), expires_at = now() + interval '7 days' where id = $2";

  it("autorise au plus une réservation confirmée par véhicule", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        `insert into public.reservations (customer_id, vehicle_id, deposit_amount_minor, currency_code, terms_accepted_at)
         values ($1, $2, 500000, 'XOF', now()) returning id`,
        [f.customerB, f.vehicleXof],
      );
      for (const id of [f.reservationA, rows[0]!.id]) {
        await tx.query("update public.reservations set status = 'awaiting_payment' where id = $1", [
          id,
        ]);
      }
      expect(await failure(tx, confirm, ["confirmed", f.reservationA])).toBeNull();
      expect(await failure(tx, confirm, ["confirmed", rows[0]!.id])).toMatch(
        /reservations_one_confirmed_per_vehicle_idx/,
      );
    });
  });

  it("refuse les transitions non prévues et historise les statuts", async () => {
    await as(db, { role: "authenticated", userId: f.users.sales }, async (tx) => {
      expect(await failure(tx, confirm, ["confirmed", f.reservationA])).toMatch(
        /Transition de réservation interdite/,
      );
      await tx.query("select set_config('fortuna.status_comment', 'Pièces vérifiées', true)");
      await tx.query("update public.reservations set status = 'under_review' where id = $1", [
        f.reservationA,
      ]);
      const { rows } = await tx.query<{
        old_status: string | null;
        new_status: string;
        comment: string | null;
      }>(
        "select old_status, new_status, comment from public.reservation_history where reservation_id = $1 order by id",
        [f.reservationA],
      );
      expect(rows).toEqual([
        { old_status: null, new_status: "pending", comment: null },
        { old_status: "pending", new_status: "under_review", comment: "Pièces vérifiées" },
      ]);
    });
  });

  it("exige un acompte dans la devise du véhicule", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      expect(
        await failure(
          tx,
          `insert into public.reservations (customer_id, vehicle_id, deposit_amount_minor, currency_code, terms_accepted_at)
           values ($1, $2, 100000, 'XOF', now())`,
          [f.customerA, f.vehicleEur],
        ),
      ).toMatch(/devise du véhicule \(EUR\)/);
    });
  });
});

describe("paiements et ventes (sections 8, 9, 13)", () => {
  it("lie un paiement à exactement une réservation ou une vente", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      expect(
        await failure(
          tx,
          "insert into public.payments (amount_minor, currency_code, method) values (1, 'XOF', 'cash')",
        ),
      ).toMatch(/check constraint/);
    });
  });

  it("exige un taux figé pour un paiement dans une autre devise", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      const sql =
        "insert into public.payments (reservation_id, amount_minor, currency_code, method) values ($1, 76225, 'EUR', 'bank_transfer')";
      expect(await failure(tx, sql, [f.reservationA])).toMatch(/taux de change figé obligatoire/);
    });
  });

  it("refuse une vente dont la réservation concerne un autre client", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      expect(
        await failure(
          tx,
          "insert into public.sales (customer_id, vehicle_id, reservation_id, sale_price_minor, currency_code) values ($1, $2, $3, 32500000, 'XOF')",
          [f.customerB, f.vehicleXof, f.reservationA],
        ),
      ).toMatch(/ne correspond pas/);
    });
  });
});

describe("importations, taux, téléphones, journal", () => {
  it("fait progresser un dossier d'importation sans retour en arrière", async () => {
    await as(db, manager(), async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        "insert into public.imports (requested_brand) values ('Lexus') returning id",
      );
      const id = rows[0]!.id;
      expect(
        await failure(tx, "update public.imports set status = 'vehicle_purchase' where id = $1", [
          id,
        ]),
      ).toBeNull();
      expect(
        await failure(tx, "update public.imports set status = 'vehicle_search' where id = $1", [
          id,
        ]),
      ).toMatch(/étape antérieure/);
      const history = await tx.query<{ new_status: string }>(
        "select new_status from public.import_status_history where import_id = $1 order by id",
        [id],
      );
      expect(history.rows.map((r) => r.new_status)).toEqual([
        "request_received",
        "vehicle_purchase",
      ]);
    });
  });

  it("rend les taux de change immuables", async () => {
    await as(db, { role: "authenticated", userId: f.users.accountant }, async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        "insert into public.exchange_rates (base_currency, quote_currency, rate, rate_date, source) values ('EUR', 'XOF', 655.957, current_date, 'Parité fixe BCEAO') returning id",
      );
      const update = "update public.exchange_rates set rate = 1 where id = $1";
      // Aucune politique de modification : la RLS ne laisse rien modifier...
      expect((await tx.query(update, [rows[0]!.id])).affectedRows).toBe(0);
      // ... et le trigger refuse même en contexte de confiance.
      await tx.exec("reset role");
      expect(await failure(tx, update, [rows[0]!.id])).toMatch(/immuable/);
    });
  });

  it("refuse un téléphone qui n'est pas au format E.164", async () => {
    await as(db, { role: "authenticated", userId: f.users.sales }, async (tx) => {
      const sql =
        "insert into public.customers (first_name, last_name, phone_e164) values ('A', 'B', $1)";
      expect(await failure(tx, sql, ["781813043"])).toMatch(/phone_e164/);
      expect(await failure(tx, sql, ["+221781813043"])).toBeNull();
    });
  });

  it("journalise les opérations sensibles avec l'auteur et son rôle", async () => {
    await as(db, { role: "authenticated", userId: f.users.sales }, async (tx) => {
      await tx.query("update public.customers set city = 'Thiès' where id = $1", [f.customerA]);
      const { rows } = await tx.query<{
        actor_id: string;
        actor_role: string;
        db_role: string;
        action: string;
      }>(
        "select actor_id, actor_role, db_role, action from public.activity_logs where table_name = 'customers' and record_id = $1 order by id desc limit 1",
        [f.customerA],
      );
      expect(rows).toEqual([]); // le Commercial ne lit pas le journal
    });
    await as(db, { role: "authenticated", userId: f.users.sales }, async (tx) => {
      await tx.query("update public.customers set city = 'Saint-Louis' where id = $1", [
        f.customerA,
      ]);
      await tx.exec("reset role");
      const { rows } = await tx.query<{
        actor_id: string;
        actor_role: string;
        db_role: string;
        action: string;
      }>(
        "select actor_id, actor_role, db_role, action from public.activity_logs where table_name = 'customers' and record_id = $1 order by id desc limit 1",
        [f.customerA],
      );
      expect(rows).toEqual([
        {
          actor_id: f.users.sales,
          actor_role: "sales",
          db_role: "authenticated",
          action: "UPDATE",
        },
      ]);
    });
  });
});
