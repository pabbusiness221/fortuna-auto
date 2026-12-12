import { beforeEach, describe, expect, it, vi } from "vitest";

import { summarizePartsStock, type PartStockRow } from "@/features/dashboard/parts-stock";
import { getPartsStock } from "@/features/dashboard/parts-stock-queries";

// FA-277 : stock des pièces détachées sur le tableau de bord.

const part = (
  stock_quantity: number,
  publication_status = "published",
  orderable_when_out_of_stock = true,
): PartStockRow => ({ stock_quantity, publication_status, orderable_when_out_of_stock });

describe("synthèse du stock des pièces (FA-277)", () => {
  it("compte les pièces, les unités et les ruptures, hors archives", () => {
    const stock = summarizePartsStock(
      [
        part(4),
        part(1, "draft"),
        part(0, "published", true),
        part(0, "unpublished", false),
        part(7, "archived"),
      ],
      [{ stock_deducted: 2 }, { stock_deducted: 1 }],
    );
    expect(stock).toEqual({
      references: 4,
      published: 2,
      units: 5,
      inStock: 2,
      outOfStock: 2,
      onOrder: 1,
      soldOut: 1,
      reservedUnits: 3,
    });
  });

  it("aucune pièce : tout à zéro", () => {
    expect(summarizePartsStock([], [])).toEqual({
      references: 0,
      published: 0,
      units: 0,
      inStock: 0,
      outOfStock: 0,
      onOrder: 0,
      soldOut: 0,
      reservedUnits: 0,
    });
  });

  it("valeur invalide : comptée zéro, jamais négative", () => {
    const stock = summarizePartsStock([part(-3), part(Number.NaN)], [{ stock_deducted: -1 }]);
    expect(stock.units).toBe(0);
    expect(stock.outOfStock).toBe(2);
    expect(stock.reservedUnits).toBe(0);
  });
});

/** Faux client Supabase : lignes par table, lues par pages comme l'API (1 000 au plus). */
const db = vi.hoisted(() => ({
  rows: {} as Record<string, unknown[]>,
  failing: null as string | null,
  calls: [] as string[],
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: (table: string) => {
      const filters: string[] = [];
      let range: [number, number] = [0, 999];
      const query = {
        select: () => query,
        neq: (c: string, v: unknown) => (filters.push(`${c}!=${v}`), query),
        eq: (c: string, v: unknown) => (filters.push(`${c}=${v}`), query),
        order: () => query,
        range: (a: number, b: number) => ((range = [a, b]), query),
        returns: () => query,
        then: (resolve: (r: unknown) => void) => {
          db.calls.push(`${table} ${filters.join(",")} ${range[0]}-${range[1]}`);
          if (db.failing === table) return resolve({ data: null, error: { message: "panne" } });
          resolve({ data: (db.rows[table] ?? []).slice(range[0], range[1] + 1), error: null });
        },
      };
      return query;
    },
  }),
}));

beforeEach(() => {
  db.rows = {};
  db.failing = null;
  db.calls = [];
});

describe("lecture du stock des pièces (FA-277)", () => {
  it("lit toutes les pages, au-delà de la limite de 1 000 lignes", async () => {
    db.rows.spare_parts = Array.from({ length: 2500 }, () => part(2));
    db.rows.part_reservations = [{ stock_deducted: 3 }];
    const stock = await getPartsStock();
    expect(stock?.references).toBe(2500);
    expect(stock?.units).toBe(5000);
    expect(stock?.reservedUnits).toBe(3);
    expect(db.calls).toEqual([
      "spare_parts publication_status!=archived 0-999",
      "spare_parts publication_status!=archived 1000-1999",
      "spare_parts publication_status!=archived 2000-2999",
      "part_reservations status=confirmed 0-999",
    ]);
  });

  it("base indisponible : null (le tableau de bord affiche un message)", async () => {
    db.failing = "part_reservations";
    expect(await getPartsStock()).toBeNull();
    db.failing = "spare_parts";
    expect(await getPartsStock()).toBeNull();
  });
});
