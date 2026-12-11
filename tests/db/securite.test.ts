import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { loadFixtures, type Fixtures } from "./fixtures";
import { as, createTestDb, failure } from "./harness";

// FA-158, FA-194, FA-185 : sécurité des données selon la matrice de la section 10.
let db: PGlite;
let f: Fixtures;

beforeAll(async () => {
  db = await createTestDb();
  f = await loadFixtures(db);
});

afterAll(async () => {
  await db.close();
});

const user = (id: string) => ({ role: "authenticated" as const, userId: id });

describe("FA-194 : le rôle anonyme ne lit aucune donnée privée", () => {
  const PUBLIC_REFERENCE_TABLES = [
    "brands",
    "currencies",
    "origin_countries",
    "part_categories",
    "vehicle_categories",
    "vehicle_models",
  ];

  it("ne peut lire aucune table hors référentiels publics", async () => {
    const { rows } = await db.query<{ table_name: string }>(
      `select table_name from information_schema.tables
       where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`,
    );
    const readable = await as(db, { role: "anon" }, async (tx) => {
      const allowed: string[] = [];
      for (const { table_name } of rows) {
        if ((await failure(tx, `select * from public.${table_name} limit 1`)) === null) {
          allowed.push(table_name);
        }
      }
      return allowed;
    });
    expect(readable).toEqual(PUBLIC_REFERENCE_TABLES);
  });

  it("ne peut écrire dans aucune table ni vue", async () => {
    await as(db, { role: "anon" }, async (tx) => {
      expect(await failure(tx, "insert into public.brands (name, slug) values ('X', 'x')")).toMatch(
        /permission denied/,
      );
      expect(await failure(tx, "update public.testimonials_public set body = 'piraté'")).toMatch(
        /permission denied/,
      );
      expect(
        await failure(
          tx,
          "update public.business_settings_public set phone_e164 = '+221700000000'",
        ),
      ).toMatch(/permission denied/);
    });
  });

  it("n'expose dans vehicles_public aucune colonne privée", async () => {
    const { rows } = await db.query<{ column_name: string }>(
      `select column_name from information_schema.columns
       where table_schema = 'public' and table_name = 'vehicles_public'`,
    );
    const columns = rows.map((r) => r.column_name);
    for (const forbidden of [
      "commercial_origin",
      "supplier_name",
      "purchase_price_minor",
      "purchase_currency_code",
      "internal_notes",
      "publication_status",
      "created_by",
      "updated_by",
    ]) {
      expect(columns).not.toContain(forbidden);
    }
  });

  it("ne voit que les véhicules publiés, photos et témoignages publiés", async () => {
    await as(db, { role: "anon" }, async (tx) => {
      const vehicles = await tx.query<{ n: number }>(
        "select count(*)::int n from public.vehicles_public",
      );
      expect(vehicles.rows[0]!.n).toBe(4);
      const draft = await tx.query("select 1 from public.vehicles_public where id = $1", [
        f.vehicleDraft,
      ]);
      expect(draft.rows).toHaveLength(0);
      const images = await tx.query<{ n: number }>(
        "select count(*)::int n from public.vehicle_images_public",
      );
      expect(images.rows[0]!.n).toBe(4);
      const testimonials = await tx.query<{ author_name: string }>(
        "select author_name from public.testimonials_public",
      );
      expect(testimonials.rows).toEqual([{ author_name: "Client de démonstration" }]);
    });
  });

  it("n'expose pas les comptes de paiement dans les paramètres publics", async () => {
    const { rows } = await db.query<{ column_name: string }>(
      `select column_name from information_schema.columns
       where table_schema = 'public' and table_name = 'business_settings_public'`,
    );
    const columns = rows.map((r) => r.column_name);
    expect(columns).toContain("phone_e164");
    expect(columns).toContain("phone_secondary_e164");
    expect(columns).not.toContain("wave_account");
    expect(columns).not.toContain("orange_money_account");
  });
});

describe("matrice de permissions (section 10)", () => {
  it("prix d'achat : invisibles pour le Commercial et le client, lisibles par le Gestionnaire", async () => {
    const count = (id: string) =>
      as(
        db,
        user(id),
        async (tx) => (await tx.query("select * from public.vehicle_private")).rows.length,
      );
    expect(await count(f.users.sales)).toBe(0);
    expect(await count(f.users.customerA)).toBe(0);
    expect(await count(f.users.manager)).toBe(6);
    expect(await count(f.users.accountant)).toBe(6);
  });

  it("le Gestionnaire modifie l'origine commerciale mais pas le prix d'achat", async () => {
    await as(db, user(f.users.manager), async (tx) => {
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
  });

  it("le Commercial ne modifie pas un véhicule", async () => {
    await as(db, user(f.users.sales), async (tx) => {
      const r = await tx.query("update public.vehicles set color = 'Rose' where id = $1", [
        f.vehicleXof,
      ]);
      expect(r.affectedRows).toBe(0);
    });
  });

  it("un client ne voit que ses propres dossiers", async () => {
    await as(db, user(f.users.customerA), async (tx) => {
      const reservations = await tx.query<{ id: string }>("select id from public.reservations");
      expect(reservations.rows.map((r) => r.id)).toEqual([f.reservationA]);
      const customers = await tx.query<{ id: string }>("select id from public.customers");
      expect(customers.rows.map((r) => r.id)).toEqual([f.customerA]);
      expect((await tx.query("select * from public.vehicles")).rows).toHaveLength(0);
      expect((await tx.query("select * from public.customer_notes")).rows).toHaveLength(0);
    });
  });

  it("un client ne voit pas les coûts internes de son dossier d'importation", async () => {
    const { rows } = await db.query<{ id: string }>(
      "insert into public.imports (customer_id, requested_brand) values ($1, 'Toyota') returning id",
      [f.customerA],
    );
    await db.query(
      "update public.import_financials set purchase_price_minor = 1000, purchase_currency_code = 'EUR' where import_id = $1",
      [rows[0]!.id],
    );
    await as(db, user(f.users.customerA), async (tx) => {
      expect((await tx.query("select id from public.imports")).rows).toHaveLength(1);
      expect((await tx.query("select * from public.import_financials")).rows).toHaveLength(0);
      expect((await tx.query("select * from public.import_expenses")).rows).toHaveLength(0);
    });
    await as(db, user(f.users.customerB), async (tx) => {
      expect((await tx.query("select id from public.imports")).rows).toHaveLength(0);
    });
  });

  it("un client ne peut pas s'attribuer un rôle", async () => {
    await as(db, user(f.users.customerA), async (tx) => {
      expect(
        await failure(tx, "update public.profiles set role = 'super_admin' where id = $1", [
          f.users.customerA,
        ]),
      ).toMatch(/super administrateur/);
      expect(
        await failure(tx, "update public.profiles set full_name = 'Awa Test' where id = $1", [
          f.users.customerA,
        ]),
      ).toBeNull();
    });
  });

  it("les vues publiques restent en lecture seule pour les connectés", async () => {
    await as(db, user(f.users.superAdmin), async (tx) => {
      expect(await failure(tx, "update public.testimonials_public set body = 'piraté'")).toMatch(
        /permission denied/,
      );
      expect(
        await failure(
          tx,
          "update public.business_settings_public set phone_e164 = '+221700000000'",
        ),
      ).toMatch(/permission denied/);
    });
    const { rows } = await db.query<{ writable: string[] }>(
      `select array_agg(v order by v) as writable
       from unnest(array['vehicles_public', 'vehicle_images_public', 'vehicle_documents_public',
                         'testimonials_public', 'business_settings_public',
                         'vehicles_admin_list']) v
       where has_table_privilege('authenticated', 'public.' || v, 'INSERT,UPDATE,DELETE')`,
    );
    expect(rows[0]!.writable).toBeNull();
  });

  it("les tâches serveur (service_role) lisent et modifient les profils (FA-053)", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      expect(
        await failure(tx, "update public.profiles set full_name = full_name where id = $1", [
          f.users.manager,
        ]),
      ).toBeNull();
      expect(await failure(tx, "select count(*) from public.vehicle_private")).toBeNull();
    });
  });

  it("seul le Super administrateur lit le journal ; personne ne le modifie", async () => {
    const read = (id: string) =>
      as(
        db,
        user(id),
        async (tx) => (await tx.query("select id from public.activity_logs")).rows.length,
      );
    expect(await read(f.users.superAdmin)).toBeGreaterThan(0);
    expect(await read(f.users.manager)).toBe(0);
    expect(await read(f.users.accountant)).toBe(0);
    await as(db, user(f.users.superAdmin), async (tx) => {
      expect(await failure(tx, "delete from public.activity_logs")).toMatch(/permission denied/);
    });
    // Même en contexte de confiance, le trigger interdit la suppression.
    await as(db, { role: "service_role" }, async (tx) => {
      expect(await failure(tx, "delete from public.activity_logs")).toMatch(/immuable/);
    });
  });
});

describe("paiements : enregistrement et confirmation séparés (FA-192)", () => {
  const recordPayment =
    "insert into public.payments (reservation_id, amount_minor, currency_code, method, external_reference) values ($1, 500000, 'XOF', 'wave', 'WAVE-TEST') returning id";

  it("le Commercial enregistre en attente mais ne confirme pas", async () => {
    await as(db, user(f.users.sales), async (tx) => {
      const { rows } = await tx.query<{ id: string }>(recordPayment, [f.reservationA]);
      const updated = await tx.query(
        "update public.payments set status = 'confirmed' where id = $1",
        [rows[0]!.id],
      );
      expect(updated.affectedRows).toBe(0);
      expect(
        await failure(
          tx,
          "insert into public.payments (reservation_id, amount_minor, currency_code, method, status, confirmed_by, confirmed_at) values ($1, 1, 'XOF', 'cash', 'confirmed', $2, now())",
          [f.reservationA, f.users.sales],
        ),
      ).not.toBeNull();
    });
  });

  it("le Comptable confirme ; le paiement confirmé devient immuable", async () => {
    await as(db, user(f.users.accountant), async (tx) => {
      const { rows } = await tx.query<{ id: string }>(recordPayment, [f.reservationA]);
      const id = rows[0]!.id;
      await tx.query("update public.payments set status = 'confirmed' where id = $1", [id]);
      const confirmed = await tx.query<{ confirmed_by: string }>(
        "select confirmed_by from public.payments where id = $1",
        [id],
      );
      expect(confirmed.rows[0]!.confirmed_by).toBe(f.users.accountant);
      expect(
        await failure(tx, "update public.payments set amount_minor = 1 where id = $1", [id]),
      ).toMatch(/modification interdite/);
      // Aucune politique de suppression : la RLS ne laisse rien supprimer.
      expect((await tx.query("delete from public.payments where id = $1", [id])).affectedRows).toBe(
        0,
      );
    });
    // En contexte de confiance (clé de service), le trigger refuse aussi.
    await as(db, { role: "service_role" }, async (tx) => {
      await tx.query(recordPayment, [f.reservationA]);
      expect(await failure(tx, "delete from public.payments")).toMatch(/ne se supprime pas/);
    });
  });

  it("le remboursement est réservé au Comptable, plafonné et dans la devise du paiement", async () => {
    const { rows } = await db.query<{ id: string }>(
      "insert into public.payments (reservation_id, amount_minor, currency_code, method, status, confirmed_by, confirmed_at) values ($1, 500000, 'XOF', 'wave', 'confirmed', $2, now()) returning id",
      [f.reservationA, f.users.accountant],
    );
    const payment = rows[0]!.id;
    const refund =
      "insert into public.refunds (payment_id, amount_minor, currency_code, reason, method) values ($1, $2, $3, 'Annulation', 'wave')";

    await as(db, user(f.users.sales), async (tx) => {
      expect(await failure(tx, refund, [payment, 100, "XOF"])).not.toBeNull();
    });
    await as(db, user(f.users.accountant), async (tx) => {
      expect(await failure(tx, refund, [payment, 100, "EUR"])).toMatch(/devise du paiement/);
      expect(await failure(tx, refund, [payment, 300000, "XOF"])).toBeNull();
      expect(await failure(tx, refund, [payment, 300000, "XOF"])).toMatch(
        /supérieur au montant restant/,
      );
      expect((await tx.query("delete from public.refunds")).affectedRows).toBe(0);
    });
    await as(db, { role: "service_role" }, async (tx) => {
      await tx.query(refund, [payment, 1000, "XOF"]);
      expect(await failure(tx, "delete from public.refunds")).toMatch(/définitif/);
    });
  });
});
