import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Saisie libre des marques et modèles depuis la fiche véhicule (FA-241) : le nom saisi est
 * enregistré dans le référentiel, sans doublon, et réutilisé ensuite.
 */

type Row = { id: string; name: string; slug: string; is_active: boolean; brand_id?: string };
const db: { brands: Row[]; vehicle_models: Row[] } = { brands: [], vehicle_models: [] };
const calls: { op: string; table: string; payload?: unknown }[] = [];
let failNextInsert: { code: string } | null = null;

function table(name: keyof typeof db) {
  const filters: [string, unknown][] = [];
  let op: "select" | "insert" | "update" = "select";
  let payload: Record<string, unknown> = {};
  const rows = () => db[name].filter((r) => filters.every(([k, v]) => r[k as keyof Row] === v));
  const builder = {
    select: () => builder,
    eq: (k: string, v: unknown) => (filters.push([k, v]), builder),
    limit: () => builder,
    insert: (p: Record<string, unknown>) => ((op = "insert"), (payload = p), builder),
    update: (p: Record<string, unknown>) => ((op = "update"), (payload = p), builder),
    returns: () => builder,
    then: (resolve: (v: unknown) => void) => {
      calls.push({ op, table: name, payload: op === "select" ? undefined : payload });
      if (op === "insert") {
        if (failNextInsert) {
          const error = failNextInsert;
          failNextInsert = null;
          return resolve({ data: null, error });
        }
        const row = { id: `id-${db[name].length + 1}`, is_active: true, ...payload } as Row;
        db[name].push(row);
        return resolve({ data: [{ id: row.id, name: row.name }], error: null });
      }
      if (op === "update") {
        rows().forEach((r) => Object.assign(r, payload));
        return resolve({ data: null, error: null });
      }
      return resolve({ data: rows(), error: null });
    },
  };
  return builder;
}

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@/features/auth/session", () => ({
  authorizeAction: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ from: (t: keyof typeof db) => table(t) }),
}));

const { saveBrandFromVehicleForm, saveModelFromVehicleForm } =
  await import("@/features/vehicles/reference-actions");

beforeEach(() => {
  db.brands = [{ id: "b-toyota", name: "Toyota", slug: "toyota", is_active: true }];
  db.vehicle_models = [];
  calls.length = 0;
  failNextInsert = null;
});

describe("saisie libre d'une marque (FA-241)", () => {
  it("enregistre une marque absente de la liste et la renvoie", async () => {
    const res = await saveBrandFromVehicleForm({ name: "  BYD " });
    expect(res).toMatchObject({ ok: true, data: { name: "BYD" } });
    expect(db.brands.map((b) => b.slug)).toContain("byd");
  });

  it("reprend une marque déjà connue, quelle que soit la casse, sans doublon", async () => {
    const res = await saveBrandFromVehicleForm({ name: "toyota" });
    expect(res).toMatchObject({ ok: true, data: { id: "b-toyota", name: "Toyota" } });
    expect(calls.some((c) => c.op === "insert")).toBe(false);
    expect(db.brands).toHaveLength(1);
  });

  it("réactive une marque désactivée au lieu d'en créer une autre", async () => {
    db.brands[0]!.is_active = false;
    const res = await saveBrandFromVehicleForm({ name: "Toyota" });
    expect(res.ok).toBe(true);
    expect(db.brands[0]!.is_active).toBe(true);
    expect(db.brands).toHaveLength(1);
  });

  it("refuse un nom vide", async () => {
    const res = await saveBrandFromVehicleForm({ name: "   " });
    expect(res.ok).toBe(false);
  });

  it("refusée par la base pour une autre raison, la saisie renvoie une erreur", async () => {
    failNextInsert = { code: "42501" };
    const res = await saveBrandFromVehicleForm({ name: "Chery" });
    expect(res).toEqual({ ok: false, error: "Enregistrement refusé." });
  });
});

describe("saisie libre d'un modèle (FA-241)", () => {
  it("enregistre le modèle sous la marque choisie", async () => {
    const res = await saveModelFromVehicleForm({
      brandId: "1b4e28ba-2fa1-41d2-883f-0016d3cca427",
      name: "Atto 3",
    });
    expect(res).toMatchObject({ ok: true, data: { name: "Atto 3" } });
    expect(db.vehicle_models[0]).toMatchObject({
      slug: "atto-3",
      brand_id: "1b4e28ba-2fa1-41d2-883f-0016d3cca427",
    });
  });

  it("le même nom sous une autre marque est un modèle distinct", async () => {
    db.vehicle_models = [
      { id: "m-1", name: "Atto 3", slug: "atto-3", is_active: true, brand_id: "autre" },
    ];
    const res = await saveModelFromVehicleForm({
      brandId: "1b4e28ba-2fa1-41d2-883f-0016d3cca427",
      name: "Atto 3",
    });
    expect(res.ok && res.data?.id).not.toBe("m-1");
    expect(db.vehicle_models).toHaveLength(2);
  });
});

describe("fiche véhicule : option de saisie libre (FA-241)", () => {
  it("propose « Autre marque » dans la liste des marques", async () => {
    const { VehicleForm } = await import("@/components/admin/vehicles/vehicle-form");
    const { EMPTY_VEHICLE_FORM } = await import("@/features/vehicles/form-values");
    const html = renderToStaticMarkup(
      createElement(VehicleForm, {
        defaultValues: EMPTY_VEHICLE_FORM,
        brands: [{ id: "b-1", name: "Toyota", slug: "toyota", is_active: true, models: [] }],
        categories: [],
      }),
    );
    expect(html).toContain("Toyota");
    expect(html).toContain("Autre marque (saisir le nom)…");
    // Le modèle « Autre » n'apparaît qu'une fois la marque choisie.
    expect(html).not.toContain("Autre modèle");
  });
});
