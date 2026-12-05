import type { PGlite, Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { loadFixtures, type Fixtures } from "./fixtures";
import { as, createTestDb, failure } from "./harness";

// Sprint 7 : réservations (FA-078 à FA-088, FA-186, FA-187) et espace client (FA-195 à FA-202).
let db: PGlite;
let f: Fixtures;
/** Second véhicule XOF publié et disponible (Toyota Hilux du seed). */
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

const KEY = "a".repeat(64);
const SETTINGS =
  "update public.business_settings set deposit_default_xof_minor = 500000, deposit_default_eur_minor = 100000, reservation_validity_hours = 72, payment_delay_hours = 48";

/** Change d'identité à l'intérieur d'une même transaction de test. */
async function switchTo(
  tx: Transaction,
  actor: "anon" | "service_role" | "postgres" | { userId: string },
): Promise<void> {
  await tx.exec("reset role");
  if (actor === "postgres") return;
  const sub = typeof actor === "object" ? actor.userId : "";
  await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [sub]);
  await tx.exec(`set local role ${typeof actor === "object" ? "authenticated" : actor}`);
}

async function submit(
  tx: Transaction,
  vehicleId: string,
  overrides: Partial<Record<string, unknown>> = {},
) {
  const p = {
    first: "Moussa",
    last: "Diop",
    phone: "+221771112233",
    email: "moussa@exemple.sn",
    note: "Disponible samedi",
    terms: true,
    ...overrides,
  };
  const { rows } = await tx.query<{ reference: string }>(
    "select public.submit_reservation($1, $2, $3, $4, $5, $6, $7, $8) as reference",
    [vehicleId, p.first, p.last, p.phone, p.email, p.note, p.terms, KEY],
  );
  return rows[0]!.reference;
}

async function reservationByRef(tx: Transaction, reference: string) {
  const { rows } = await tx.query<{
    id: string;
    status: string;
    deposit_amount_minor: string | number;
    customer_id: string;
    vehicle_label: string | null;
    payment_due_at: string | null;
    expires_at: string | null;
  }>(
    "select id, status, deposit_amount_minor, customer_id, vehicle_label, payment_due_at, expires_at from public.reservations where reference = $1",
    [reference],
  );
  return rows[0]!;
}

async function vehicleStatus(tx: Transaction, id: string) {
  const { rows } = await tx.query<{ commercial_status: string }>(
    "select commercial_status from public.vehicles where id = $1",
    [id],
  );
  return rows[0]!.commercial_status;
}

/** Paiement confirmé couvrant l'acompte (Comptable), puis retour à l'acteur `back`. */
async function payDeposit(tx: Transaction, reservationId: string, amount: number) {
  await switchTo(tx, { userId: f.users.accountant });
  const { rows } = await tx.query<{ id: string }>(
    `insert into public.payments (reservation_id, amount_minor, currency_code, method, external_reference)
     values ($1, $2, 'XOF', 'wave', 'WAVE-RES') returning id`,
    [reservationId, amount],
  );
  await tx.query("update public.payments set status = 'confirmed' where id = $1", [rows[0]!.id]);
}

describe("acompte applicable (FA-079, section 4.5)", () => {
  const quote = (tx: Transaction, id: string) =>
    tx.query<{ status: string; deposit_minor: string | number | null; currency_code: string }>(
      "select status, deposit_minor, currency_code from public.reservation_quote($1)",
      [id],
    );

  it("ferme la réservation en ligne tant qu'aucun acompte n'est configuré", async () => {
    await as(db, { role: "anon" }, async (tx) => {
      const { rows } = await quote(tx, f.vehicleXof);
      expect(rows[0]).toMatchObject({ status: "not_configured", deposit_minor: null });
      expect((await quote(tx, f.vehicleDraft)).rows).toEqual([]);
    });
  });

  it("applique la surcharge du véhicule, sinon le palier, sinon le montant par défaut", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      await tx.exec(SETTINGS);
      await switchTo(tx, "anon");
      expect((await quote(tx, f.vehicleXof)).rows[0]).toMatchObject({
        status: "open",
        currency_code: "XOF",
      });
      expect(Number((await quote(tx, f.vehicleXof)).rows[0]!.deposit_minor)).toBe(500000);
      expect(Number((await quote(tx, f.vehicleEur)).rows[0]!.deposit_minor)).toBe(100000);

      await switchTo(tx, "service_role");
      await tx.query(
        "insert into public.deposit_tiers (currency_code, min_price_minor, deposit_minor) values ('XOF', 0, 750000)",
      );
      expect(Number((await quote(tx, f.vehicleXof)).rows[0]!.deposit_minor)).toBe(750000);
      await tx.query("update public.vehicles set deposit_override_minor = 1000000 where id = $1", [
        f.vehicleXof,
      ]);
      expect(Number((await quote(tx, f.vehicleXof)).rows[0]!.deposit_minor)).toBe(1000000);
    });
  });

  it("réserve la gestion des paliers au Super administrateur", async () => {
    await as(db, { role: "authenticated", userId: f.users.sales }, async (tx) => {
      expect(
        await failure(
          tx,
          "insert into public.deposit_tiers (currency_code, min_price_minor, deposit_minor) values ('XOF', 0, 1)",
        ),
      ).toMatch(/row-level security/);
    });
    await as(db, { role: "anon" }, async (tx) => {
      expect(await failure(tx, "select * from public.deposit_tiers")).toMatch(/permission denied/);
    });
  });
});

describe("demande de réservation (FA-078, FA-081, FA-082, FA-186)", () => {
  it("crée une fiche et une demande « En attente » pour un visiteur sans compte", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      await tx.exec(SETTINGS);
      await switchTo(tx, "anon");
      const reference = await submit(tx, f.vehicleXof);
      expect(reference).toMatch(/^RES-\d{4}-\d{5}$/);
      // Le visiteur ne relit rien : ni la réservation ni la fiche.
      expect(await failure(tx, "select id from public.reservations")).toMatch(/permission denied/);

      await switchTo(tx, "service_role");
      const r = await reservationByRef(tx, reference);
      expect(r).toMatchObject({
        status: "pending",
        vehicle_label: expect.stringContaining("E 300"),
      });
      expect(Number(r.deposit_amount_minor)).toBe(500000);
      const { rows } = await tx.query<{
        profile_id: string | null;
        source: string;
        phone_e164: string;
      }>("select profile_id, source, phone_e164 from public.customers where id = $1", [
        r.customer_id,
      ]);
      expect(rows[0]).toEqual({
        profile_id: null,
        source: "web_form",
        phone_e164: "+221771112233",
      });
      // Notifications : équipe et client (adresse saisie).
      await switchTo(tx, "postgres");
      const mails = await tx.query<{ recipient: string | null }>(
        "select recipient from private.email_outbox where template = 'reservation_received' and payload ->> 'reference' = $1 order by recipient nulls first",
        [reference],
      );
      expect(mails.rows.map((m) => m.recipient)).toEqual([null, "moussa@exemple.sn"]);
    });
  });

  it("ne rattache jamais une demande anonyme à une fiche existante par le seul téléphone", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      await tx.exec(SETTINGS);
      await switchTo(tx, "anon");
      // Même numéro que la fiche de la cliente A.
      const reference = await submit(tx, hilux, { phone: "+221770000001", email: "" });
      await switchTo(tx, "service_role");
      expect((await reservationByRef(tx, reference)).customer_id).not.toBe(f.customerA);
    });
  });

  it("refuse sans acceptation des conditions, véhicule indisponible ou acompte non configuré", async () => {
    await as(db, { role: "anon" }, async (tx) => {
      expect(
        await failure(
          tx,
          "select public.submit_reservation($1, 'A', 'B', '+221771112233', '', '', true, $2)",
          [f.vehicleXof, KEY],
        ),
      ).toMatch(/Réservation en ligne indisponible/);
    });
    await as(db, { role: "service_role" }, async (tx) => {
      await tx.exec(SETTINGS);
      await switchTo(tx, "anon");
      const call =
        "select public.submit_reservation($1, 'A', 'B', '+221771112233', '', '', $2, $3)";
      expect(await failure(tx, call, [f.vehicleXof, false, KEY])).toMatch(/conditions/);
      expect(await failure(tx, call, [f.vehicleDraft, true, KEY])).toMatch(/plus disponible/);
      expect(await failure(tx, call, [f.vehicleXof, true, "court"])).toMatch(/Requête invalide/);
    });
  });

  it("utilise la fiche du client connecté et refuse une seconde demande en cours", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      await tx.exec(SETTINGS);
      await switchTo(tx, { userId: f.users.customerA });
      const reference = await submit(tx, hilux);
      const mine = await tx.query<{ customer_id: string }>(
        "select customer_id from public.reservations where reference = $1",
        [reference],
      );
      expect(mine.rows[0]!.customer_id).toBe(f.customerA);
      expect(
        await failure(
          tx,
          "select public.submit_reservation($1, 'A', 'B', '+221771112233', '', '', true, $2)",
          [hilux, KEY],
        ),
      ).toMatch(/déjà en cours/);
    });
  });

  it("interdit toute écriture directe sur les réservations (fonctions obligatoires)", async () => {
    await as(db, { role: "authenticated", userId: f.users.sales }, async (tx) => {
      expect(
        await failure(
          tx,
          `insert into public.reservations (customer_id, vehicle_id, deposit_amount_minor, currency_code, terms_accepted_at)
           values ($1, $2, 1, 'XOF', now())`,
          [f.customerA, f.vehicleXof],
        ),
      ).toMatch(/row-level security/);
      const updated = await tx.query(
        "update public.reservations set status = 'refused' where id = $1 returning id",
        [f.reservationA],
      );
      expect(updated.rows).toEqual([]);
    });
  });
});

describe("validation, confirmation, annulation (FA-083 à FA-085)", () => {
  it("confirme après acompte confirmé, bloque le véhicule puis le libère à l'annulation", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      await tx.exec(SETTINGS);
      await switchTo(tx, { userId: f.users.sales });
      await tx.query("select public.change_reservation_status($1, 'awaiting_payment')", [
        f.reservationA,
      ]);
      const due = await tx.query<{ payment_due_at: string | null }>(
        "select payment_due_at from public.reservations where id = $1",
        [f.reservationA],
      );
      expect(due.rows[0]!.payment_due_at).not.toBeNull();

      const confirm = "select public.change_reservation_status($1, 'confirmed')";
      expect(await failure(tx, confirm, [f.reservationA])).toMatch(/Acompte non réglé/);

      await payDeposit(tx, f.reservationA, 500000);
      await switchTo(tx, { userId: f.users.sales });
      expect(await failure(tx, confirm, [f.reservationA])).toBeNull();
      expect(await vehicleStatus(tx, f.vehicleXof)).toBe("reserved");
      const confirmed = await tx.query<{ status: string; expires_at: string | null }>(
        "select status, expires_at from public.reservations where id = $1",
        [f.reservationA],
      );
      expect(confirmed.rows[0]).toMatchObject({
        status: "confirmed",
        expires_at: expect.anything(),
      });

      // Une autre demande pour le même véhicule ne peut plus être confirmée.
      await switchTo(tx, "service_role");
      const other = await tx.query<{ id: string }>(
        `insert into public.reservations (customer_id, vehicle_id, deposit_amount_minor, currency_code, terms_accepted_at, status)
         values ($1, $2, 500000, 'XOF', now(), 'pending') returning id`,
        [f.customerB, f.vehicleXof],
      );
      await switchTo(tx, { userId: f.users.sales });
      await tx.query("select public.change_reservation_status($1, 'awaiting_payment')", [
        other.rows[0]!.id,
      ]);
      await payDeposit(tx, other.rows[0]!.id, 500000);
      await switchTo(tx, { userId: f.users.sales });
      expect(await failure(tx, confirm, [other.rows[0]!.id])).toMatch(/plus disponible/);

      // Annulation motivée de la réservation confirmée : véhicule de nouveau disponible.
      expect(
        await failure(tx, "select public.change_reservation_status($1, 'cancelled')", [
          f.reservationA,
        ]),
      ).toMatch(/motif/);
      await tx.query("select public.change_reservation_status($1, 'cancelled', 'Client désisté')", [
        f.reservationA,
      ]);
      expect(await vehicleStatus(tx, f.vehicleXof)).toBe("available");
    });
  });

  it("exige une durée de validité configurée pour confirmer", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      await tx.exec(
        "update public.business_settings set deposit_default_xof_minor = 500000, reservation_validity_hours = null",
      );
      await switchTo(tx, { userId: f.users.manager });
      await tx.query("select public.change_reservation_status($1, 'awaiting_payment')", [
        f.reservationA,
      ]);
      await payDeposit(tx, f.reservationA, 500000);
      await switchTo(tx, { userId: f.users.manager });
      expect(
        await failure(tx, "select public.change_reservation_status($1, 'confirmed')", [
          f.reservationA,
        ]),
      ).toMatch(/Durée de validité/);
    });
  });

  it("refuse le changement de statut au Comptable et aux clients", async () => {
    for (const userId of [f.users.accountant, f.users.customerA]) {
      await as(db, { role: "authenticated", userId }, async (tx) => {
        expect(
          await failure(tx, "select public.change_reservation_status($1, 'refused', 'non')", [
            f.reservationA,
          ]),
        ).toMatch(/non autorisée/);
      });
    }
  });

  it("laisse le client annuler sa demande non confirmée, jamais celle d'un autre", async () => {
    await as(db, { role: "authenticated", userId: f.users.customerA }, async (tx) => {
      expect(
        await failure(tx, "select public.cancel_my_reservation($1)", [f.reservationB]),
      ).toMatch(/introuvable/);
      await tx.query("select public.cancel_my_reservation($1, 'Changement de projet')", [
        f.reservationA,
      ]);
      const { rows } = await tx.query<{ new_status: string; comment: string }>(
        "select new_status, comment from public.reservation_history where reservation_id = $1 order by id desc limit 1",
        [f.reservationA],
      );
      expect(rows[0]).toEqual({
        new_status: "cancelled",
        comment: "Annulée par le client : Changement de projet",
      });
    });
  });
});

describe("expiration automatique (FA-086, FA-187)", () => {
  it("expire les réservations échues et libère le véhicule", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      await tx.exec(SETTINGS);
      await tx.query("update public.vehicles set commercial_status = 'reserved' where id = $1", [
        f.vehicleXof,
      ]);
      await tx.query(
        "update public.reservations set status = 'awaiting_payment' where id in ($1, $2)",
        [f.reservationA, f.reservationB],
      );
      await tx.query(
        "update public.reservations set status = 'confirmed', confirmed_at = now() - interval '4 days', expires_at = now() - interval '1 hour' where id = $1",
        [f.reservationA],
      );
      await tx.query(
        "update public.reservations set payment_due_at = now() - interval '1 minute' where id = $1",
        [f.reservationB],
      );
      const { rows } = await tx.query<{ expired: number }>(
        "select public.expire_reservations() as expired",
      );
      expect(rows[0]!.expired).toBe(2);
      expect(await vehicleStatus(tx, f.vehicleXof)).toBe("available");
      const history = await tx.query<{ comment: string }>(
        "select comment from public.reservation_history where reservation_id = $1 order by id desc limit 1",
        [f.reservationB],
      );
      expect(history.rows[0]!.comment).toMatch(/expiration automatique/);
    });
  });

  it("réserve la tâche d'expiration au serveur", async () => {
    for (const actor of [
      { role: "anon" as const },
      { role: "authenticated" as const, userId: f.users.superAdmin },
    ]) {
      await as(db, actor, async (tx) => {
        expect(await failure(tx, "select public.expire_reservations()")).toMatch(
          /permission denied/,
        );
      });
    }
  });
});

describe("espace client (FA-198, FA-199, FA-202)", () => {
  it("cloisonne les dossiers : un client ne lit ni les réservations ni l'historique d'un autre", async () => {
    await as(db, { role: "authenticated", userId: f.users.customerB }, async (tx) => {
      const reservations = await tx.query<{ id: string }>("select id from public.reservations");
      expect(reservations.rows.map((r) => r.id)).toEqual([f.reservationB]);
      const history = await tx.query<{ reservation_id: string }>(
        "select distinct reservation_id from public.reservation_history",
      );
      expect(history.rows.map((r) => r.reservation_id)).toEqual([f.reservationB]);
      const customers = await tx.query<{ id: string }>("select id from public.customers");
      expect(customers.rows.map((r) => r.id)).toEqual([f.customerB]);
    });
  });

  it("rattache les fiches créées sans compte après vérification de la même adresse e-mail", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      await tx.exec(SETTINGS);
      await switchTo(tx, "anon");
      await submit(tx, f.vehicleXof, { email: "nouveau@exemple.sn" });
      await submit(tx, hilux, { email: "Nouveau@Exemple.sn" });

      await switchTo(tx, "postgres");
      const user = await tx.query<{ id: string }>(
        "insert into auth.users (email) values ('nouveau@exemple.sn') returning id",
      );
      const userId = user.rows[0]!.id;

      // Adresse non vérifiée : rien n'est rattaché.
      await switchTo(tx, { userId });
      expect(
        (await tx.query<{ n: number }>("select public.claim_customer_records() as n")).rows[0]!.n,
      ).toBe(0);

      await switchTo(tx, "postgres");
      await tx.query("update auth.users set email_confirmed_at = now() where id = $1", [userId]);
      await switchTo(tx, { userId });
      expect(
        (await tx.query<{ n: number }>("select public.claim_customer_records() as n")).rows[0]!.n,
      ).toBe(2);
      const mine = await tx.query<{ vehicle_label: string }>(
        "select vehicle_label from public.reservations order by created_at",
      );
      expect(mine.rows).toHaveLength(2);
      // Une seule fiche active, l'autre fusionnée dedans (contrôle hors RLS).
      await switchTo(tx, "postgres");
      const sheets = await tx.query<{ merged_into_id: string | null }>(
        "select merged_into_id from public.customers where lower(email) = 'nouveau@exemple.sn' order by merged_into_id nulls first",
      );
      expect(sheets.rows).toHaveLength(2);
      expect(sheets.rows.filter((s) => s.merged_into_id === null)).toHaveLength(1);
    });
  });

  it("ne rattache rien pour un compte du personnel", async () => {
    await as(db, { role: "authenticated", userId: f.users.sales }, async (tx) => {
      expect(
        (await tx.query<{ n: number }>("select public.claim_customer_records() as n")).rows[0]!.n,
      ).toBe(0);
    });
  });

  it("crée puis met à jour la fiche du client depuis son profil", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      await switchTo(tx, "postgres");
      const user = await tx.query<{ id: string }>(
        "insert into auth.users (email, email_confirmed_at) values ('profil@exemple.sn', now()) returning id",
      );
      const userId = user.rows[0]!.id;
      await switchTo(tx, { userId });
      expect(
        await failure(tx, "select public.save_my_customer_profile('Ndeye', 'Fall', '771234567')"),
      ).toMatch(/Téléphone invalide/);
      await tx.query(
        "select public.save_my_customer_profile('Ndeye', 'Fall', '+221771234567', null, 'Dakar')",
      );
      await tx.query("select public.save_my_customer_profile('Ndèye', 'Fall', '+221771234567')");
      const { rows } = await tx.query<{ first_name: string; email: string; city: string | null }>(
        "select first_name, email, city from public.customers",
      );
      expect(rows).toEqual([{ first_name: "Ndèye", email: "profil@exemple.sn", city: null }]);
    });
    await as(db, { role: "authenticated", userId: f.users.sales }, async (tx) => {
      expect(
        await failure(tx, "select public.save_my_customer_profile('A', 'B', '+221771234567')"),
      ).toMatch(/comptes clients/);
    });
  });
});
