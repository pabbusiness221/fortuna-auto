import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { loadFixtures, type Fixtures } from "./fixtures";
import { as, createTestDb, failure } from "./harness";

// Sprint 11 : audit de sécurité (FA-164), rôles et RLS (FA-157, FA-158), concurrence (FA-159),
// API publique (FA-194). Ces tests figent la surface exposée : toute nouvelle table, vue ou
// fonction accessible aux visiteurs doit être ajoutée ici, donc revue explicitement.
let db: PGlite;
let f: Fixtures;

beforeAll(async () => {
  db = await createTestDb();
  f = await loadFixtures(db);
});

afterAll(async () => {
  await db.close();
});

describe("surface de l'API publique (FA-194)", () => {
  it("le rôle anonyme ne lit que les référentiels et les vues publiques", async () => {
    const { rows } = await db.query<{ table_name: string; privileges: string }>(
      `select table_name, string_agg(distinct privilege_type, ',' order by privilege_type) as privileges
       from information_schema.role_table_grants
       where grantee = 'anon' and table_schema in ('public', 'private')
       group by table_name order by table_name`,
    );
    expect(rows).toEqual(
      [
        "brands",
        "business_settings_public",
        "currencies",
        "origin_countries",
        "part_categories",
        "spare_part_images_public",
        "spare_parts_public",
        "testimonials_public",
        "vehicle_categories",
        "vehicle_documents_public",
        "vehicle_images_public",
        "vehicle_models",
        "vehicles_public",
      ].map((table_name) => ({ table_name, privileges: "SELECT" })),
    );
  });

  // Seul le schéma `public` est publié par l'API REST de Supabase : les fonctions `private.*`
  // (utilisées par les règles RLS, donc exécutables) ne sont pas appelables par HTTP.
  it("le rôle anonyme n'appelle que les fonctions des formulaires publics", async () => {
    const { rows } = await db.query<{ name: string; definer: boolean; config: string[] | null }>(
      `select p.proname as name, p.prosecdef as definer, p.proconfig as config
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
       order by p.proname`,
    );
    expect(rows.map((r) => r.name)).toEqual([
      "reservation_quote",
      "submit_brokerage_request",
      "submit_contact_message",
      "submit_part_reservation",
      "submit_parts_request",
      "submit_reservation",
    ]);
    for (const row of rows) {
      expect(row.definer).toBe(true);
      expect(row.config).toContain('search_path=""');
    }
  });

  it("aucune table interne n'est accessible aux rôles de l'API", async () => {
    const { rows } = await db.query<{ table_name: string }>(
      `select distinct table_name from information_schema.role_table_grants
       where table_schema = 'private' and grantee in ('anon', 'authenticated')`,
    );
    expect(rows).toEqual([]);
  });
});

describe("RLS et fonctions privilégiées (FA-157, FA-158, FA-164)", () => {
  it("toute table accessible par l'API a la sécurité au niveau des lignes activée", async () => {
    const { rows } = await db.query<{ table_name: string }>(
      `select n.nspname || '.' || c.relname as table_name
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname in ('public', 'private') and c.relkind = 'r' and not c.relrowsecurity
         and (has_table_privilege('anon', c.oid, 'select, insert, update, delete')
           or has_table_privilege('authenticated', c.oid, 'select, insert, update, delete'))
       order by 1`,
    );
    expect(rows).toEqual([]);
  });

  it("toute fonction SECURITY DEFINER fixe un search_path vide", async () => {
    const { rows } = await db.query<{ name: string }>(
      `select n.nspname || '.' || p.proname as name
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('public', 'private') and p.prosecdef
         and not coalesce(p.proconfig @> array['search_path=""'], false)
       order by 1`,
    );
    expect(rows).toEqual([]);
  });

  it("les vues publiques ne contournent jamais la RLS par erreur (security_barrier)", async () => {
    const { rows } = await db.query<{ view: string; options: string[] | null }>(
      `select c.relname as view, c.reloptions as options
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'v' and has_table_privilege('anon', c.oid, 'select')
       order by c.relname`,
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.options ?? [], row.view).toContain("security_barrier=true");
    }
  });

  it("seules les exceptions documentées autorisent une suppression définitive", async () => {
    // « Archiver, jamais supprimer » : les dossiers (clients, réservations, paiements, ventes,
    // importations, courtage, journal) n'ont aucune règle DELETE. Exceptions voulues :
    // référentiels non encore utilisés, véhicules et pièces en brouillon, médias, dépenses d'importation
    // saisies par erreur (Super administrateur) et fichiers orphelins après un envoi échoué.
    const { rows } = await db.query<{ table_name: string }>(
      `select distinct schemaname || '.' || tablename as table_name from pg_policies
       where cmd in ('DELETE', 'ALL') order by 1`,
    );
    expect(rows.map((r) => r.table_name)).toEqual([
      "public.brands",
      "public.currencies",
      "public.deposit_tiers",
      "public.import_expenses",
      "public.import_rules",
      "public.origin_countries",
      "public.part_categories",
      "public.role_permissions",
      "public.spare_part_images",
      "public.spare_parts",
      "public.vehicle_categories",
      "public.vehicle_documents",
      "public.vehicle_images",
      "public.vehicle_models",
      "public.vehicles",
      "storage.objects",
    ]);
  });

  it("le journal d'activité n'est modifiable par personne via l'API", async () => {
    await as(db, { role: "authenticated", userId: f.users.superAdmin }, async (tx) => {
      expect(await failure(tx, "update public.activity_logs set table_name = 'x'")).toMatch(
        /permission denied/,
      );
      expect(await failure(tx, "delete from public.activity_logs")).toMatch(/permission denied/);
    });
  });
});

describe("réservations et ventes concurrentes (FA-159)", () => {
  // Deux validations simultanées passent chacune le contrôle applicatif « véhicule disponible » ;
  // l'index unique partiel est l'arbitre final : la seconde écriture échoue quel que soit l'ordre.
  it("deux réservations confirmées pour un même véhicule sont impossibles", async () => {
    await db.transaction(async (tx) => {
      const insert = `insert into public.reservations
        (customer_id, vehicle_id, deposit_amount_minor, currency_code, terms_accepted_at, status, confirmed_at, expires_at)
        values ($1, $2, 500000, 'XOF', now(), 'confirmed', now(), now() + interval '3 days')`;
      expect(await failure(tx, insert, [f.customerA, f.vehicleXof])).toBeNull();
      expect(await failure(tx, insert, [f.customerB, f.vehicleXof])).toMatch(
        /reservations_one_confirmed_per_vehicle_idx|duplicate key/,
      );
      await tx.rollback();
    });
  });

  it("un véhicule ne peut être vendu deux fois, ni avoir deux brouillons de vente", async () => {
    const { rows } = await db.query<{ indexname: string; indexdef: string }>(
      `select indexname, indexdef from pg_indexes
       where schemaname = 'public' and indexname in
         ('sales_one_finalized_per_vehicle_idx', 'sales_one_draft_per_vehicle_idx')
       order by indexname`,
    );
    expect(rows.map((r) => r.indexname)).toEqual([
      "sales_one_draft_per_vehicle_idx",
      "sales_one_finalized_per_vehicle_idx",
    ]);
    for (const row of rows) expect(row.indexdef).toMatch(/UNIQUE INDEX .*\(vehicle_id\) WHERE/);
  });
});
