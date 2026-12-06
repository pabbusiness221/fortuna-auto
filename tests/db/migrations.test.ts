import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  COMMERCIAL_ORIGINS,
  COMMERCIAL_STATUSES,
  PUBLICATION_STATUSES,
} from "@/features/vehicles/status";

import { createTestDb } from "./harness";

// FA-041 : les migrations et le seed s'appliquent sur une base vierge ; RLS partout (FA-042).
let db: PGlite;

beforeAll(async () => {
  db = await createTestDb();
});

afterAll(async () => {
  await db.close();
});

describe("migrations", () => {
  it("crée toutes les tables de la section 13", async () => {
    const { rows } = await db.query<{ table_name: string }>(
      "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'",
    );
    const tables = rows.map((r) => r.table_name);
    for (const expected of [
      "profiles",
      "roles",
      "permissions",
      "customers",
      "customer_notes",
      "brands",
      "vehicle_models",
      "vehicle_categories",
      "vehicles",
      "vehicle_private",
      "vehicle_images",
      "vehicle_documents",
      "vehicle_history",
      "reservations",
      "reservation_history",
      "brokerage_requests",
      "brokerage_proposals",
      "imports",
      "import_expenses",
      "import_documents",
      "import_status_history",
      "expenses",
      "sales",
      "payments",
      "refunds",
      "commercial_documents",
      "currencies",
      "exchange_rates",
      "testimonials",
      "messages",
      "notifications",
      "activity_logs",
      "business_settings",
    ]) {
      expect(tables).toContain(expected);
    }
  });

  it("active la RLS sur toutes les tables du schéma public", async () => {
    const { rows } = await db.query<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(rows.map((r) => r.relname)).toEqual([]);
  });

  it("stocke les montants en entiers (aucune colonne flottante)", async () => {
    const { rows } = await db.query<{ column: string }>(
      `select table_name || '.' || column_name as column from information_schema.columns
       where table_schema = 'public'
         and (data_type in ('real', 'double precision', 'money')
              or (column_name like '%_minor' and data_type <> 'bigint'))`,
    );
    expect(rows).toEqual([]);
  });

  it("fixe le search_path de toutes les fonctions security definer", async () => {
    const { rows } = await db.query<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('public', 'private') and p.prosecdef
         and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`,
    );
    expect(rows).toEqual([]);
  });

  it("insère les devises et la ligne de paramètres", async () => {
    const currencies = await db.query<{ code: string; decimals: number }>(
      "select code, decimals from public.currencies order by code",
    );
    expect(currencies.rows).toEqual([
      { code: "AED", decimals: 2 },
      { code: "EUR", decimals: 2 },
      { code: "USD", decimals: 2 },
      { code: "XOF", decimals: 0 },
    ]);
    const settings = await db.query<{ phone_e164: string }>(
      "select phone_e164 from public.business_settings",
    );
    expect(settings.rows).toEqual([{ phone_e164: "+221781813043" }]);
  });

  it("charge le seed de démonstration", async () => {
    const { rows } = await db.query<{ n: number }>(
      "select count(*)::int as n from public.vehicles_public",
    );
    expect(rows[0]!.n).toBe(4);
  });
});

describe("données de l'entreprise pour le référencement (FA-209)", () => {
  it("expose les nouvelles colonnes, vides par défaut, dans la vue publique", async () => {
    const { rows } = await db.query<Record<string, unknown>>(
      `select city, latitude, longitude, opening_hours_spec, facebook_url, instagram_url,
              tiktok_url, youtube_url from public.business_settings_public`,
    );
    expect(Object.values(rows[0]!).every((v) => v === null)).toBe(true);
  });

  it("refuse une adresse non https, des coordonnées isolées ou des horaires mal formés", async () => {
    for (const set of [
      "facebook_url = 'http://facebook.com/x'",
      "latitude = 14.69",
      "latitude = 95, longitude = 10",
      `opening_hours_spec = '{"day": "Monday"}'`,
    ]) {
      await expect(db.query(`update public.business_settings set ${set}`), set).rejects.toThrow();
    }
    await db.query(
      `update public.business_settings set city = 'Ville', latitude = 14.6928, longitude = -17.4467,
         opening_hours_spec = '[]', youtube_url = 'https://www.youtube.com/@x'`,
    );
    await db.query(
      `update public.business_settings set city = null, latitude = null, longitude = null,
         opening_hours_spec = null, youtube_url = null`,
    );
  });
});

describe("cohérence TypeScript ↔ SQL", () => {
  it.each([
    ["commercial_status", COMMERCIAL_STATUSES],
    ["publication_status", PUBLICATION_STATUSES],
    ["commercial_origin", COMMERCIAL_ORIGINS],
  ] as const)("le type %s correspond à src/features/vehicles/status.ts", async (type, values) => {
    const { rows } = await db.query<{ label: string }>(
      `select e.enumlabel as label from pg_enum e join pg_type t on t.oid = e.enumtypid
       where t.typname = $1 order by e.enumsortorder`,
      [type],
    );
    expect(rows.map((r) => r.label)).toEqual([...values]);
  });
});
