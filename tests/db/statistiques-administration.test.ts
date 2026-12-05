import type { PGlite, Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { loadFixtures, type Fixtures } from "./fixtures";
import { as, createTestDb, failure } from "./harness";

// Sprint 10 : indicateurs du tableau de bord (FA-125 à FA-131), témoignages et journal
// d'activité (FA-134, FA-135).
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

const user = (userId: string) => ({ role: "authenticated" as const, userId });

type Figures = {
  stock: Record<string, number>;
  sales: { finalized: number; drafts: number };
  revenue: { currency: string; amount: string }[];
  monthly_revenue: { month: string; currency: string; amount: string; count: number }[];
  deposits: { currency: string; amount: string }[];
  pending_payments: { count: number; amounts: { currency: string; amount: string }[] };
  expenses: { currency: string; amount: string }[];
  reservations: { pending: number; confirmed: number; created: number };
  new_customers: number;
};

const FIGURES = "select public.dashboard_figures(current_date - 30, current_date) as f";

async function figures(tx: Transaction): Promise<Figures> {
  const { rows } = await tx.query<{ f: Figures }>(FIGURES);
  return rows[0]!.f;
}

async function switchTo(tx: Transaction, userId: string): Promise<void> {
  await tx.exec("reset role");
  await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
  await tx.exec("set local role authenticated");
}

/** Vente de 30 000 000 XOF payée puis finalisée par le Comptable ; dépense de 150 000 XOF. */
async function finalizedSale(tx: Transaction): Promise<void> {
  const { rows } = await tx.query<{ id: string }>(
    "select public.create_sale($1, $2, 30000000, 'XOF', null, null) as id",
    [f.customerA, hilux],
  );
  const saleId = rows[0]!.id;
  const pay = await tx.query<{ id: string }>(
    `insert into public.payments (sale_id, amount_minor, currency_code, method, external_reference)
     values ($1, 30000000, 'XOF', 'bank_transfer', 'VIR-1') returning id`,
    [saleId],
  );
  await tx.query("update public.payments set status = 'confirmed' where id = $1", [
    pay.rows[0]!.id,
  ]);
  await tx.query("select public.finalize_sale($1)", [saleId]);
  await tx.query(
    "insert into public.expenses (category, amount_minor, currency_code, incurred_on) values ('Loyer', 150000, 'XOF', current_date)",
  );
}

describe("indicateurs du tableau de bord (FA-125 à FA-131, section 5)", () => {
  it("compte le stock, les ventes, le chiffre d'affaires et les dépenses par devise", async () => {
    await as(db, user(f.users.accountant), async (tx) => {
      const before = await figures(tx);
      await finalizedSale(tx);
      const after = await figures(tx);

      expect(after.sales.finalized).toBe(before.sales.finalized + 1);
      expect(after.stock.sold).toBe(before.stock.sold + 1);
      expect(after.revenue).toEqual([{ currency: "XOF", amount: "30000000" }]);
      expect(after.monthly_revenue).toHaveLength(1);
      expect(after.monthly_revenue[0]).toMatchObject({ currency: "XOF", count: 1 });
      expect(after.expenses).toEqual([{ currency: "XOF", amount: "150000" }]);
      // Les devises ne sont jamais additionnées : une entrée par devise.
      expect(new Set(after.revenue.map((r) => r.currency)).size).toBe(after.revenue.length);
    });
  });

  it("filtre par période : une période passée ne compte pas les ventes du jour", async () => {
    await as(db, user(f.users.accountant), async (tx) => {
      await finalizedSale(tx);
      const { rows } = await tx.query<{ f: Figures }>(
        "select public.dashboard_figures(current_date - 400, current_date - 300) as f",
      );
      expect(rows[0]!.f.revenue).toEqual([]);
      expect(rows[0]!.f.expenses).toEqual([]);
      expect(rows[0]!.f.sales.finalized).toBe(0);
    });
  });

  it("applique la RLS du rôle connecté : le Commercial ne voit pas les dépenses", async () => {
    await as(db, user(f.users.accountant), async (tx) => {
      await finalizedSale(tx);
      await switchTo(tx, f.users.sales);
      const seen = await figures(tx);
      expect(seen.expenses).toEqual([]);
      expect(seen.stock.total).toBeGreaterThan(0);
    });
  });

  it("refuse un client, l'anonyme et une période invalide", async () => {
    await as(db, user(f.users.customerA), async (tx) => {
      expect(await failure(tx, FIGURES)).toMatch(/personnel/);
    });
    await as(db, { role: "anon" }, async (tx) => {
      expect(await failure(tx, FIGURES)).toMatch(/permission denied/);
    });
    await as(db, user(f.users.manager), async (tx) => {
      expect(
        await failure(tx, "select public.dashboard_figures(current_date, current_date - 1)"),
      ).toMatch(/Période invalide/);
      expect(
        await failure(tx, "select public.dashboard_figures(current_date - 4000, current_date)"),
      ).toMatch(/dix ans/);
    });
  });
});

describe("témoignages (section 4.1, gestion depuis l'administration)", () => {
  const INSERT =
    "insert into public.testimonials (author_name, author_city, body, rating, is_published) values ('Awa D.', 'Dakar', 'Service sérieux.', 5, true) returning id";

  it("le Gestionnaire publie puis archive ; le public ne voit que les publiés non archivés", async () => {
    await as(db, user(f.users.manager), async (tx) => {
      const id = (await tx.query<{ id: string }>(INSERT)).rows[0]!.id;
      const visible = async () =>
        (
          await tx.query<{ n: number }>(
            "select count(*)::int as n from public.testimonials_public where id = $1",
            [id],
          )
        ).rows[0]!.n;
      expect(await visible()).toBe(1);

      expect(
        await failure(tx, "update public.testimonials set archived_at = now() where id = $1", [id]),
      ).toMatch(/testimonials_archived_unpublished/);
      await tx.query(
        "update public.testimonials set is_published = false, archived_at = now() where id = $1",
        [id],
      );
      expect(await visible()).toBe(0);
      expect(await failure(tx, "delete from public.testimonials where id = $1", [id])).toMatch(
        /permission denied/,
      );
    });
  });

  it("refuse la gestion au Commercial et journalise chaque modification", async () => {
    await as(db, user(f.users.sales), async (tx) => {
      expect(await failure(tx, INSERT)).toMatch(/row-level security/);
    });
    await as(db, user(f.users.manager), async (tx) => {
      const id = (await tx.query<{ id: string }>(INSERT)).rows[0]!.id;
      await switchTo(tx, f.users.superAdmin);
      const { rows } = await tx.query<{ action: string; actor_role: string }>(
        "select action, actor_role from public.activity_logs where table_name = 'testimonials' and record_id = $1",
        [id],
      );
      expect(rows).toEqual([{ action: "INSERT", actor_role: "manager" }]);
    });
  });
});

describe("journal d'activité (FA-135)", () => {
  it("est lisible par le seul Super administrateur et reste immuable", async () => {
    await as(db, user(f.users.accountant), async (tx) => {
      const { rows } = await tx.query<{ n: number }>(
        "select count(*)::int as n from public.activity_logs",
      );
      expect(rows[0]!.n).toBe(0);
    });
    await as(db, user(f.users.superAdmin), async (tx) => {
      const { rows } = await tx.query<{ n: number }>(
        "select count(*)::int as n from public.activity_logs",
      );
      expect(rows[0]!.n).toBeGreaterThan(0);
      expect(await failure(tx, "delete from public.activity_logs")).toMatch(/permission denied/);
    });
  });
});
