import { createHmac } from "node:crypto";

import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { clientKey } from "@/features/contact/anti-spam";

import { as, createTestDb, failure } from "./harness";

// FA-263 (audit BUG-007) : la base refuse les clés client que le serveur du site n'a pas signées.
let db: PGlite;

beforeAll(async () => {
  db = await createTestDb();
});

afterAll(async () => {
  await db.close();
});

beforeEach(async () => {
  await db.exec(
    "delete from private.form_submissions; delete from public.messages; delete from private.form_signing_key;",
  );
});

const SECRET = "secret-de-test-".padEnd(48, "x");
const OTHER_SECRET = "autre-secret-".padEnd(48, "y");
const anon = { role: "anon" as const };
const SUBMIT = "select public.submit_contact_message($1, $2, $3, $4, $5, $6)";
const contact = (key: string | null, phone = "+221770000001") => [
  "Awa Diop",
  phone,
  "awa@example.com",
  "Toyota Hilux",
  "Bonjour, ce véhicule est-il toujours disponible ?",
  key,
];

async function registerSecret(secret = SECRET) {
  await db.query("insert into private.form_signing_key (secret) values ($1)", [secret]);
}

describe("clé client signée des formulaires (FA-263)", () => {
  it("sans secret enregistré, accepte toute clé au bon format (mise en service sans coupure)", async () => {
    await as(db, anon, async (tx) => {
      expect(await failure(tx, SUBMIT, contact("a".repeat(64)))).toBeNull();
      expect(await failure(tx, SUBMIT, contact(clientKey("41.82.1.1", SECRET)))).toBeNull();
      expect(await failure(tx, SUBMIT, contact("abc"))).toMatch(/Requête invalide/);
    });
  });

  it("avec le secret, accepte la clé signée par le site", async () => {
    await registerSecret();
    await as(db, anon, async (tx) => {
      expect(await failure(tx, SUBMIT, contact(clientKey("41.82.1.1", SECRET)))).toBeNull();
    });
  });

  it("refuse une clé inventée, une signature d'un autre secret ou une signature déplacée", async () => {
    await registerSecret();
    const signed = clientKey("41.82.1.1", SECRET)!;
    const otherSigned = clientKey("41.82.1.2", SECRET)!;
    const forged = [
      "a".repeat(64),
      clientKey("41.82.1.1", OTHER_SECRET)!,
      signed.slice(0, 32) + otherSigned.slice(32),
      signed.slice(0, 63) + (signed.endsWith("0") ? "1" : "0"),
    ];
    await as(db, anon, async (tx) => {
      for (const key of forged) {
        expect(await failure(tx, SUBMIT, contact(key))).toMatch(/Requête invalide/);
      }
    });
    expect((await db.query("select 1 from public.messages")).rows).toHaveLength(0);
  });

  it("compte les envois par empreinte d'adresse IP, jamais avec la signature", async () => {
    await registerSecret();
    const key = clientKey("41.82.1.1", SECRET)!;
    await db.query(SUBMIT, contact(key));
    const { rows } = await db.query<{ client_key: string }>(
      "select client_key from private.form_submissions",
    );
    expect(rows).toEqual([{ client_key: key.slice(0, 32) }]);
  });

  it("garde le plafond par client avec les clés signées", async () => {
    await registerSecret();
    const key = clientKey("41.82.1.1", SECRET)!;
    await db.transaction(async (tx) => {
      for (let i = 0; i < 5; i++) {
        expect(await failure(tx, SUBMIT, contact(key, `+22177000010${i}`))).toBeNull();
      }
      expect(await failure(tx, SUBMIT, contact(key, "+221770000199"))).toMatch(/Trop de demandes/);
      // Une autre adresse IP n'est pas concernée.
      expect(
        await failure(tx, SUBMIT, contact(clientKey("41.82.1.9", SECRET), "+221770000198")),
      ).toBeNull();
    });
  });

  it("les cinq formulaires publics passent par la vérification de la clé", async () => {
    const { rows } = await db.query<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname like 'submit\\_%'
          and pg_get_functiondef(p.oid) like '%private.enforce_form_rate_limit(%'
        order by 1`,
    );
    expect(rows.map((r) => r.proname)).toEqual([
      "submit_brokerage_request",
      "submit_contact_message",
      "submit_part_reservation",
      "submit_parts_request",
      "submit_reservation",
    ]);
  });

  it("le secret reste illisible pour les visiteurs et les comptes connectés", async () => {
    await registerSecret();
    for (const role of ["anon", "authenticated"] as const) {
      const actor =
        role === "anon" ? anon : { role, userId: "00000000-0000-0000-0000-000000000001" as string };
      await as(db, actor, async (tx) => {
        expect(await failure(tx, "select * from private.form_signing_key")).toMatch(
          /permission denied/,
        );
        expect(await failure(tx, "select private.form_signing_key_fingerprint()")).toMatch(
          /permission denied/,
        );
      });
    }
  });

  it("la limitation de débit n'est appelable que par les formulaires (FA-270)", async () => {
    await registerSecret();
    const key = clientKey("41.82.1.30", SECRET);
    const { rows } = await db.query<{ role: string; allowed: boolean }>(
      `select r.rolname as role,
              has_function_privilege(r.oid, 'private.enforce_form_rate_limit(text, text, text)',
                                     'execute') as allowed
         from pg_roles r where r.rolname in ('anon', 'authenticated', 'service_role')
        order by 1`,
    );
    expect(rows).toEqual([
      { role: "anon", allowed: false },
      { role: "authenticated", allowed: false },
      { role: "service_role", allowed: false },
    ]);
    const direct = "select private.enforce_form_rate_limit('contact', $1, null)";
    for (const actor of [
      anon,
      { role: "authenticated" as const, userId: "00000000-0000-0000-0000-000000000001" },
    ]) {
      await as(db, actor, async (tx) => {
        expect(await failure(tx, direct, [key])).toMatch(/permission denied/);
      });
    }
    // Les formulaires l'appellent toujours, avec les droits de leur propriétaire : une clé signée
    // passe, une clé forgée est refusée par la vérification qu'elle contient.
    await as(db, anon, async (tx) => {
      expect(await failure(tx, SUBMIT, contact(key, "+221770000130"))).toBeNull();
    });
    await as(db, anon, async (tx) => {
      const forged = clientKey("41.82.1.30", OTHER_SECRET);
      expect(await failure(tx, SUBMIT, contact(forged, "+221770000131"))).toMatch(
        /Requête invalide/,
      );
    });
  });

  it("refuse un secret trop court et n'en garde qu'un", async () => {
    await db.transaction(async (tx) => {
      expect(
        await failure(tx, "insert into private.form_signing_key (secret) values ('court')"),
      ).toMatch(/check constraint/);
      await tx.query("insert into private.form_signing_key (secret) values ($1)", [SECRET]);
      expect(
        await failure(
          tx,
          "insert into private.form_signing_key (singleton, secret) values (false, $1)",
          [OTHER_SECRET],
        ),
      ).toMatch(/check constraint/);
      expect(
        await failure(tx, "insert into private.form_signing_key (secret) values ($1)", [
          OTHER_SECRET,
        ]),
      ).toMatch(/duplicate key/);
    });
  });

  it("l'empreinte du secret en base est celle calculée par le site", async () => {
    await registerSecret();
    const { rows } = await db.query<{ fp: string }>(
      "select private.form_signing_key_fingerprint() as fp",
    );
    const expected = createHmac("sha256", SECRET)
      .update("form-key-fingerprint")
      .digest("hex")
      .slice(0, 8);
    expect(rows[0]!.fp).toBe(expected);
  });
});
