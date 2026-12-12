import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { PGlite, type Transaction } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

/**
 * Banc de test de la base (FA-158, FA-194) : PostgreSQL embarqué (PGlite), sans Docker.
 * Applique la simulation Supabase, toutes les migrations dans l'ordre, puis le seed.
 */

const MIGRATIONS_DIR = "supabase/migrations";

export async function createTestDb(options: { seed?: boolean } = {}): Promise<PGlite> {
  // pgcrypto : HMAC de la clé signée des formulaires (FA-263), comme sur Supabase.
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(readFileSync("tests/db/supabase-stub.sql", "utf8"));

  const migrations = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of migrations) {
    try {
      await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
    } catch (error) {
      throw new Error(`Échec de la migration ${file} : ${(error as Error).message}`);
    }
  }

  if (options.seed ?? true) {
    await db.exec(readFileSync("supabase/seed.sql", "utf8"));
  }
  return db;
}

export type AppRole = "super_admin" | "manager" | "sales" | "accountant" | "customer";

/** Crée un compte Auth (le trigger crée le profil « client ») puis lui attribue un rôle. */
export async function createUser(db: PGlite, role: AppRole, email: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    "insert into auth.users (email) values ($1) returning id",
    [email],
  );
  const id = rows[0]!.id;
  if (role !== "customer") {
    await db.query("update public.profiles set role = $1 where id = $2", [role, id]);
  }
  return id;
}

type Actor =
  { role: "anon" } | { role: "authenticated"; userId: string } | { role: "service_role" };

/**
 * Exécute `fn` sous l'identité donnée, dans une transaction annulée à la fin :
 * chaque scénario part du même état et les écritures de test ne fuient pas.
 */
export async function as<T>(
  db: PGlite,
  actor: Actor,
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  let result: T | undefined;
  let failure: unknown;
  await db
    .transaction(async (tx) => {
      const sub = actor.role === "authenticated" ? actor.userId : "";
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [sub]);
      await tx.exec(`set local role ${actor.role}`);
      try {
        result = await fn(tx);
      } catch (error) {
        failure = error;
      }
      await tx.rollback();
    })
    .catch(() => undefined);
  if (failure) throw failure;
  return result as T;
}

/**
 * Exécute une requête censée échouer, dans un point de sauvegarde (la transaction reste
 * utilisable), et renvoie le message d'erreur PostgreSQL, ou null si la requête a réussi.
 */
export async function failure(
  tx: Transaction,
  sql: string,
  params: unknown[] = [],
): Promise<string | null> {
  await tx.exec("savepoint attendu");
  try {
    await tx.query(sql, params);
    await tx.exec("release savepoint attendu");
    return null;
  } catch (error) {
    await tx.exec("rollback to savepoint attendu");
    return (error as Error).message;
  }
}
