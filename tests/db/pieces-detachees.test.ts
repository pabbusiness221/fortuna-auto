import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { as, createTestDb, failure } from "./harness";

// FA-254 : demandes de pièces détachées, rangées dans « Demandes du site ».
let db: PGlite;

beforeAll(async () => {
  db = await createTestDb();
});

afterAll(async () => {
  await db.close();
});

beforeEach(async () => {
  await db.exec(
    "delete from private.form_submissions; delete from public.messages; delete from private.email_outbox;",
  );
});

const anon = { role: "anon" as const };
const key = (n: number) => n.toString(16).padStart(64, "0");
const SUBMIT = "select public.submit_parts_request($1, $2, $3, $4, $5, $6, $7)";

function request(overrides: Partial<Record<string, string | null>> = {}) {
  const v = {
    name: "Moussa Ndiaye",
    phone: "+221770000011",
    email: "moussa@example.com",
    vehicle: "Toyota Hilux 2.8 D-4D 2022",
    part: "Plaquettes de frein avant",
    details: "Référence d'origine inconnue.",
    key: key(1),
    ...overrides,
  };
  return [v.name, v.phone, v.email, v.vehicle, v.part, v.details, v.key];
}

describe("demande de pièce détachée (FA-254)", () => {
  it("le visiteur anonyme envoie une demande, typée « parts » et sans accès en lecture", async () => {
    await as(db, anon, async (tx) => {
      expect(await failure(tx, SUBMIT, request())).toBeNull();
      expect(await failure(tx, "select * from public.messages")).toMatch(/permission denied/);
    });
    await db.query(SUBMIT, request({ email: "  MOUSSA@Example.com " }));
    const { rows } = await db.query<{
      kind: string;
      channel: string;
      direction: string;
      sender_email: string;
      subject: string;
      body: string;
    }>("select kind, channel, direction, sender_email, subject, body from public.messages");
    expect(rows).toEqual([
      {
        kind: "parts",
        channel: "web_form",
        direction: "inbound",
        sender_email: "moussa@example.com",
        subject: "Pièce : Plaquettes de frein avant",
        body: "Véhicule : Toyota Hilux 2.8 D-4D 2022\nPièce recherchée : Plaquettes de frein avant\n\nRéférence d'origine inconnue.",
      },
    ]);
  });

  it("accepte une demande sans précisions ni e-mail", async () => {
    await db.query(SUBMIT, request({ email: "", details: "  " }));
    const { rows } = await db.query<{ sender_email: string | null; body: string }>(
      "select sender_email, body from public.messages",
    );
    expect(rows).toEqual([
      {
        sender_email: null,
        body: "Véhicule : Toyota Hilux 2.8 D-4D 2022\nPièce recherchée : Plaquettes de frein avant",
      },
    ]);
  });

  it("notifie l'équipe avec le type de la demande", async () => {
    await db.query(SUBMIT, request());
    const { rows } = await db.query<{ payload: { kind: string; subject: string } }>(
      "select payload from private.email_outbox where template = 'contact_received'",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].payload.kind).toBe("parts");
    expect(rows[0].payload.subject).toBe("Pièce : Plaquettes de frein avant");
  });

  it("les messages de contact restent typés « contact »", async () => {
    await db.query("select public.submit_contact_message($1, $2, $3, $4, $5, $6)", [
      "Awa Diop",
      "+221770000001",
      null,
      null,
      "Bonjour, une question sur un véhicule.",
      key(2),
    ]);
    const { rows } = await db.query<{ kind: string }>("select kind from public.messages");
    expect(rows).toEqual([{ kind: "contact" }]);
  });

  it("refuse les saisies invalides", async () => {
    await as(db, anon, async (tx) => {
      expect(await failure(tx, SUBMIT, request({ name: "A" }))).toMatch(/Nom invalide/);
      expect(await failure(tx, SUBMIT, request({ phone: "770000011" }))).toMatch(
        /Téléphone invalide/,
      );
      expect(await failure(tx, SUBMIT, request({ email: "pas-un-email" }))).toMatch(/e-mail/);
      expect(await failure(tx, SUBMIT, request({ vehicle: " " }))).toMatch(/véhicule concerné/);
      expect(await failure(tx, SUBMIT, request({ part: "x" }))).toMatch(/pièce recherchée/);
      expect(await failure(tx, SUBMIT, request({ details: "x".repeat(2001) }))).toMatch(
        /Précisions trop longues/,
      );
      expect(await failure(tx, SUBMIT, request({ key: "abc" }))).toMatch(/Requête invalide/);
    });
  });

  it("limite les envois à 3 demandes par téléphone et par heure", async () => {
    await as(db, anon, async (tx) => {
      for (let i = 0; i < 3; i++) {
        expect(await failure(tx, SUBMIT, request({ key: key(10 + i) }))).toBeNull();
      }
      expect(await failure(tx, SUBMIT, request({ key: key(20) }))).toMatch(/Trop de demandes/);
    });
  });
});
