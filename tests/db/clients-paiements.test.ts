import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { loadFixtures, type Fixtures } from "./fixtures";
import { as, createTestDb, failure } from "./harness";

// Sprint 6 : fiches clients et fusion (FA-107 à FA-114, FA-191), paiements manuels (FA-038,
// FA-121, FA-192) et file d'attente des e-mails (FA-136 à FA-138).
let db: PGlite;
let f: Fixtures;

beforeAll(async () => {
  db = await createTestDb();
  f = await loadFixtures(db);
});

afterAll(async () => {
  await db.close();
});

const staff = (id: string) => ({ role: "authenticated" as const, userId: id });

/** Fiche sans compte client, créée en contexte de confiance. */
async function newCustomer(first: string, phone: string, email: string | null = null) {
  const { rows } = await db.query<{ id: string }>(
    `insert into public.customers (first_name, last_name, phone_e164, email)
     values ($1, 'Doublon', $2, $3) returning id`,
    [first, phone, email],
  );
  return rows[0]!.id;
}

describe("fusion des fiches clients (FA-191)", () => {
  it("le Commercial fusionne un doublon : la fiche absorbée est conservée et figée", async () => {
    const duplicate = await newCustomer("Awa", "+221770000001", "awa@example.com");
    await as(db, staff(f.users.sales), async (tx) => {
      await tx.query("select public.merge_customers($1, $2)", [duplicate, f.customerA]);

      const { rows } = await tx.query<{ merged_into_id: string; merged_by: string }>(
        "select merged_into_id, merged_by from public.customers where id = $1",
        [duplicate],
      );
      expect(rows[0]).toEqual({ merged_into_id: f.customerA, merged_by: f.users.sales });
      // Coordonnée absente de la fiche principale : reprise.
      const target = await tx.query<{ email: string }>(
        "select email from public.customers where id = $1",
        [f.customerA],
      );
      expect(target.rows[0]!.email).toBe("awa@example.com");

      expect(
        await failure(tx, "update public.customers set city = 'Thiès' where id = $1", [duplicate]),
      ).toMatch(/fusionnée : modification interdite/);
      expect(
        await failure(
          tx,
          "insert into public.customer_notes (customer_id, body) values ($1, 'Note')",
          [duplicate],
        ),
      ).toMatch(/a été fusionnée/);
    });
  });

  it("rattache à la fiche cible les fiches déjà absorbées par la source", async () => {
    const first = await newCustomer("Fatou", "+221770000010");
    const second = await newCustomer("Fatou", "+221770000010");
    const third = await newCustomer("Fatou", "+221770000010");
    await as(db, staff(f.users.superAdmin), async (tx) => {
      await tx.query("select public.merge_customers($1, $2)", [first, second]);
      await tx.query("select public.merge_customers($1, $2)", [second, third]);
      const { rows } = await tx.query<{ id: string; merged_into_id: string }>(
        "select id, merged_into_id from public.customers where id in ($1, $2)",
        [first, second],
      );
      expect(rows.every((r) => r.merged_into_id === third)).toBe(true);
    });
  });

  it("refuse les fusions non autorisées ou incohérentes", async () => {
    const duplicate = await newCustomer("Bamba", "+221770000002");
    const merge = "select public.merge_customers($1, $2)";
    for (const user of [f.users.manager, f.users.accountant, f.users.customerA]) {
      await as(db, staff(user), async (tx) => {
        expect(await failure(tx, merge, [duplicate, f.customerB])).toMatch(/Seuls le Commercial/);
      });
    }
    await as(db, staff(f.users.sales), async (tx) => {
      expect(await failure(tx, merge, [f.customerA, f.customerA])).toMatch(
        /deux fiches différentes/,
      );
      expect(await failure(tx, merge, [f.customerA, f.customerB])).toMatch(/compte client/);
      // La fusion ne se fait pas en modifiant la fiche directement.
      expect(
        await failure(
          tx,
          "update public.customers set merged_into_id = $1, merged_at = now() where id = $2",
          [f.customerB, duplicate],
        ),
      ).toMatch(/merge_customers/);
    });
    await as(db, { role: "anon" }, async (tx) => {
      expect(await failure(tx, merge, [duplicate, f.customerB])).toMatch(/permission denied/);
    });
  });
});

describe("paiements manuels (FA-192, section 14.2)", () => {
  const record = `insert into public.payments (reservation_id, amount_minor, currency_code, method, external_reference)
                  values ($1, 500000, 'XOF', 'wave', $2) returning id`;

  it("enregistré par le Commercial, confirmé par le Comptable seulement avec une preuve", async () => {
    await as(db, staff(f.users.sales), async (tx) => {
      const { rows } = await tx.query<{ id: string }>(record, [f.reservationA, null]);
      const id = rows[0]!.id;
      // La RLS ne lui ouvre pas la modification : aucune ligne touchée.
      await tx.query("update public.payments set status = 'confirmed' where id = $1", [id]);
      const { rows: after } = await tx.query<{ status: string }>(
        "select status from public.payments where id = $1",
        [id],
      );
      expect(after[0]!.status).toBe("pending");
    });

    // Sans justificatif ni référence de transaction : refusé.
    const noProof = (await db.query<{ id: string }>(record, [f.reservationA, null])).rows[0]!.id;
    await as(db, staff(f.users.accountant), async (tx) => {
      expect(
        await failure(tx, "update public.payments set status = 'confirmed' where id = $1", [
          noProof,
        ]),
      ).toMatch(/sans justificatif/);
    });

    const withRef = (await db.query<{ id: string }>(record, [f.reservationA, "WAVE-123"])).rows[0]!
      .id;
    await as(db, staff(f.users.accountant), async (tx) => {
      await tx.query("update public.payments set status = 'confirmed' where id = $1", [withRef]);
      const { rows } = await tx.query<{ status: string; confirmed_by: string }>(
        "select status, confirmed_by from public.payments where id = $1",
        [withRef],
      );
      expect(rows[0]).toEqual({ status: "confirmed", confirmed_by: f.users.accountant });
    });
  });
});

describe("justificatifs de paiement (Storage)", () => {
  it("lisibles par le personnel seulement une fois rattachés à un paiement", async () => {
    await db.query(
      `insert into storage.objects (bucket_id, name) values
         ('payment-proofs', 'p1/recu.pdf'), ('payment-proofs', 'orphelin/recu.pdf')`,
    );
    await db.query(
      `insert into public.payments (reservation_id, amount_minor, currency_code, method, proof_path)
       values ($1, 100000, 'XOF', 'cash', 'p1/recu.pdf')`,
      [f.reservationB],
    );
    const names =
      "select name from storage.objects where bucket_id = 'payment-proofs' order by name";
    await as(db, staff(f.users.accountant), async (tx) => {
      expect((await tx.query<{ name: string }>(names)).rows.map((r) => r.name)).toEqual([
        "p1/recu.pdf",
      ]);
    });
    await as(db, { role: "anon" }, async (tx) => {
      expect((await tx.query(names)).rows).toEqual([]);
    });
  });

  it("seul le personnel habilité dépose un justificatif", async () => {
    const insert =
      "insert into storage.objects (bucket_id, name, owner) values ('payment-proofs', $1, $2)";
    await as(db, staff(f.users.manager), async (tx) => {
      expect(await failure(tx, insert, ["x/a.pdf", f.users.manager])).toMatch(/row-level security/);
    });
    await as(db, staff(f.users.sales), async (tx) => {
      expect(await failure(tx, insert, ["x/b.pdf", f.users.sales])).toBeNull();
    });
  });
});

describe("file d'attente des e-mails (FA-136 à FA-138)", () => {
  const outbox = (template: string) =>
    db.query<{ recipient: string | null; payload: Record<string, unknown> }>(
      "select recipient, payload from private.email_outbox where template = $1 order by created_at",
      [template],
    );

  it("une réservation inscrit une notification interne (et client si e-mail connu)", async () => {
    const { rows } = await outbox("reservation_received");
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows[0]!.recipient).toBeNull();
    expect(rows[0]!.payload).toMatchObject({
      currency: "XOF",
      decimals: 0,
      amount_minor: "500000",
    });
  });

  it("un message du formulaire de contact notifie l'équipe", async () => {
    await db.query(
      "select public.submit_contact_message('Moussa Fall', '+221770000099', null, null, 'Je cherche un SUV.', $1)",
      ["a".repeat(64)],
    );
    const { rows } = await outbox("contact_received");
    expect(rows.at(-1)).toMatchObject({ recipient: null, payload: { name: "Moussa Fall" } });
  });

  it("paiement confirmé et remboursement : le client est prévenu s'il a une adresse", async () => {
    await db.query("update public.customers set email = 'bamba@example.com' where id = $1", [
      f.customerB,
    ]);
    const { rows } = await db.query<{ id: string }>(
      `insert into public.payments (reservation_id, amount_minor, currency_code, method, external_reference)
       values ($1, 200000, 'XOF', 'orange_money', 'OM-1') returning id`,
      [f.reservationB],
    );
    await db.query(
      "update public.payments set status = 'confirmed', confirmed_by = $2 where id = $1",
      [rows[0]!.id, f.users.accountant],
    );
    await db.query(
      "insert into public.refunds (payment_id, amount_minor, currency_code, reason, method) values ($1, 50000, 'XOF', 'Annulation', 'cash')",
      [rows[0]!.id],
    );
    expect((await outbox("payment_confirmed")).rows.at(-1)?.recipient).toBe("bamba@example.com");
    const refunds = (await outbox("refund_recorded")).rows.map((r) => r.recipient);
    expect(refunds).toEqual([null, "bamba@example.com"]);
  });

  it("seule la tâche serveur (service_role) relève et clôt les envois", async () => {
    await as(db, staff(f.users.superAdmin), async (tx) => {
      expect(await failure(tx, "select * from public.claim_email_batch(5)")).toMatch(
        /permission denied/,
      );
      expect(await failure(tx, "select * from private.email_outbox")).toMatch(/permission denied/);
    });
    await as(db, { role: "anon" }, async (tx) => {
      expect(await failure(tx, "select * from public.claim_email_batch(5)")).toMatch(
        /permission denied/,
      );
    });

    await as(db, { role: "service_role" }, async (tx) => {
      const batch = await tx.query<{ id: string; attempts: number }>(
        "select id, attempts from public.claim_email_batch(2)",
      );
      expect(batch.rows).toHaveLength(2);
      expect(batch.rows.every((r) => r.attempts === 1)).toBe(true);
      // Déjà pris : un second relevé ne les reprend pas.
      const again = await tx.query<{ id: string }>("select id from public.claim_email_batch(100)");
      expect(again.rows.map((r) => r.id)).not.toContain(batch.rows[0]!.id);

      await tx.query("select public.complete_email($1, true)", [batch.rows[0]!.id]);
      await tx.query("select public.complete_email($1, false, 'Erreur 500')", [batch.rows[1]!.id]);
    });
  });

  it("un échec est réessayé plus tard, puis abandonné après 5 tentatives", async () => {
    const { rows } = await db.query<{ id: string }>(
      "insert into private.email_outbox (template, payload) values ('contact_received', '{}') returning id",
    );
    const id = rows[0]!.id;
    await db.query("select public.complete_email($1, false, 'Erreur')", [id]);
    const state = await db.query<{ status: string; due: boolean }>(
      "select status, next_attempt_at > now() as due from private.email_outbox where id = $1",
      [id],
    );
    expect(state.rows[0]).toEqual({ status: "failed", due: false });

    await db.query(
      "update private.email_outbox set attempts = 5, next_attempt_at = now() - interval '1 hour' where id = $1",
      [id],
    );
    await db.query(
      "update private.email_outbox set status = 'sent', sent_at = now() where id <> $1",
      [id],
    );
    const claimed = await db.query<{ id: string }>("select id from public.claim_email_batch(100)");
    expect(claimed.rows.map((r) => r.id)).not.toContain(id);
  });
});
