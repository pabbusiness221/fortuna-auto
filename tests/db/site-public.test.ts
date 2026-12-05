import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { loadFixtures, type Fixtures } from "./fixtures";
import { as, createTestDb, failure } from "./harness";

// Sprint 5 : formulaire de contact (FA-026, FA-188) et documents publiables (FA-069).
let db: PGlite;
let f: Fixtures;

beforeAll(async () => {
  db = await createTestDb();
  f = await loadFixtures(db);
});

afterAll(async () => {
  await db.close();
});

beforeEach(async () => {
  await db.exec("delete from private.form_submissions; delete from public.messages;");
});

const anon = { role: "anon" as const };
const key = (n: number) => n.toString(16).padStart(64, "0");
const SUBMIT = "select public.submit_contact_message($1, $2, $3, $4, $5, $6)";

function contact(overrides: Partial<Record<string, string | null>> = {}) {
  const v = {
    name: "Awa Diop",
    phone: "+221770000001",
    email: "awa@example.com",
    subject: "Toyota Hilux",
    body: "Bonjour, ce véhicule est-il toujours disponible ?",
    key: key(1),
    ...overrides,
  };
  return [v.name, v.phone, v.email, v.subject, v.body, v.key];
}

describe("formulaire de contact (FA-026)", () => {
  it("le visiteur anonyme envoie un message, enregistré comme demande web entrante", async () => {
    await as(db, anon, async (tx) => {
      expect(await failure(tx, SUBMIT, contact({ email: "  AWA@Example.com " }))).toBeNull();
      // Il ne peut pas relire les messages.
      expect(await failure(tx, "select * from public.messages")).toMatch(/permission denied/);
    });
    // La transaction de `as` est annulée : on rejoue en contexte de confiance pour vérifier.
    await db.query(SUBMIT, contact({ email: "  AWA@Example.com " }));
    const { rows } = await db.query<{
      channel: string;
      direction: string;
      sender_email: string;
      sender_phone_e164: string;
    }>("select channel, direction, sender_email, sender_phone_e164 from public.messages");
    expect(rows).toEqual([
      {
        channel: "web_form",
        direction: "inbound",
        sender_email: "awa@example.com",
        sender_phone_e164: "+221770000001",
      },
    ]);
  });

  it("refuse les saisies invalides", async () => {
    await as(db, anon, async (tx) => {
      expect(await failure(tx, SUBMIT, contact({ name: "A" }))).toMatch(/Nom invalide/);
      expect(await failure(tx, SUBMIT, contact({ phone: "770000001" }))).toMatch(
        /Téléphone invalide/,
      );
      expect(await failure(tx, SUBMIT, contact({ email: "pas-un-email" }))).toMatch(/e-mail/);
      expect(await failure(tx, SUBMIT, contact({ body: "court" }))).toMatch(/Message invalide/);
      expect(await failure(tx, SUBMIT, contact({ key: "abc" }))).toMatch(/Requête invalide/);
    });
  });

  it("n'expose pas les traces d'envoi ni les limites", async () => {
    await as(db, anon, async (tx) => {
      expect(await failure(tx, "select * from private.form_submissions")).toMatch(
        /permission denied/,
      );
      expect(await failure(tx, "update private.form_rate_limits set max_global = 1000000")).toMatch(
        /permission denied/,
      );
    });
  });
});

describe("limitation des envois (FA-188)", () => {
  it("bloque au-delà de 3 messages par téléphone et par heure", async () => {
    await as(db, anon, async (tx) => {
      for (let i = 0; i < 3; i++) {
        expect(await failure(tx, SUBMIT, contact({ key: key(10 + i) }))).toBeNull();
      }
      expect(await failure(tx, SUBMIT, contact({ key: key(20) }))).toMatch(/Trop de demandes/);
      // Un autre numéro passe encore.
      expect(
        await failure(tx, SUBMIT, contact({ key: key(21), phone: "+221770000002" })),
      ).toBeNull();
    });
  });

  it("bloque au-delà de 5 messages par client (empreinte IP)", async () => {
    await as(db, anon, async (tx) => {
      for (let i = 0; i < 5; i++) {
        expect(await failure(tx, SUBMIT, contact({ phone: `+22177000010${i}` }))).toBeNull();
      }
      expect(await failure(tx, SUBMIT, contact({ phone: "+221770000199" }))).toMatch(
        /Trop de demandes/,
      );
    });
  });

  it("applique un plafond global, puis oublie les envois hors fenêtre", async () => {
    await db.exec("update private.form_rate_limits set max_global = 2 where form = 'contact'");
    try {
      await as(db, anon, async (tx) => {
        expect(
          await failure(tx, SUBMIT, contact({ key: key(31), phone: "+221770000301" })),
        ).toBeNull();
        expect(
          await failure(tx, SUBMIT, contact({ key: key(32), phone: "+221770000302" })),
        ).toBeNull();
        expect(
          await failure(tx, SUBMIT, contact({ key: key(33), phone: "+221770000303" })),
        ).toMatch(/Trop de demandes/);
      });
      await db.exec(`insert into private.form_submissions (form, client_key, phone_e164, created_at)
                     values ('contact', '${key(40)}', '+221770000401', now() - interval '2 hours'),
                            ('contact', '${key(41)}', '+221770000402', now() - interval '2 hours')`);
      await as(db, anon, async (tx) => {
        expect(
          await failure(tx, SUBMIT, contact({ key: key(42), phone: "+221770000403" })),
        ).toBeNull();
      });
    } finally {
      await db.exec("update private.form_rate_limits set max_global = 60 where form = 'contact'");
    }
  });
});

describe("documents publiables d'un véhicule (FA-069)", () => {
  it("l'anonyme ne voit que les documents publics des véhicules publiés", async () => {
    await db.exec(`
      delete from public.vehicle_documents;
      delete from storage.objects where bucket_id = 'vehicle-documents';
      insert into public.vehicle_documents (vehicle_id, title, document_type, storage_path, is_public) values
        ('${f.vehicleXof}', 'Contrôle technique', 'technical_inspection', '${f.vehicleXof}/ct.pdf', true),
        ('${f.vehicleXof}', 'Facture', 'purchase_invoice', '${f.vehicleXof}/facture.pdf', false),
        ('${f.vehicleDraft}', 'Carte grise', 'registration', '${f.vehicleDraft}/cg.pdf', true);
      insert into storage.objects (bucket_id, name) values
        ('vehicle-documents', '${f.vehicleXof}/ct.pdf'),
        ('vehicle-documents', '${f.vehicleXof}/facture.pdf'),
        ('vehicle-documents', '${f.vehicleDraft}/cg.pdf');
    `);
    const visible = await as(db, anon, async (tx) =>
      (
        await tx.query<{ name: string }>(
          "select name from storage.objects where bucket_id = 'vehicle-documents' order by name",
        )
      ).rows.map((r) => r.name),
    );
    expect(visible).toEqual([`${f.vehicleXof}/ct.pdf`]);
  });
});
