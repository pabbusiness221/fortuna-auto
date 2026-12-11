import { describe, expect, it } from "vitest";

import { EMAIL_TEMPLATES, renderEmail, type Audience } from "@/features/notifications/templates";

// Sprint 6 : modèles des e-mails automatiques (FA-137, FA-138).

const ctx = {
  siteUrl: "https://fortuna-auto.example",
  companyName: "AXIS AUTO",
  phoneE164: "+221781813043",
};
const money = { amount_minor: "500000", currency: "XOF", decimals: 0 };
const payment = {
  ...money,
  payment_id: "11111111-1111-4111-8111-111111111111",
  reference: "PAY-2026-00001",
  method: "wave",
  operation: "RES-2026-00001",
  customer_name: "Awa Ndiaye",
};
const reservation = {
  ...money,
  reservation_id: "22222222-2222-4222-8222-222222222222",
  reference: "RES-2026-00001",
  customer_name: "Awa Ndiaye",
  customer_phone: "+221771234567",
  vehicle: "Toyota Land Cruiser 2022",
  vehicle_reference: "VEH-2026-00001",
  expires_at: "2026-12-12T18:00:00Z",
};
const payloads: Record<string, unknown> = {
  contact_received: {
    message_id: "33333333-3333-4333-8333-333333333333",
    name: "Moussa <script>",
    phone: "+221771234567",
    email: "moussa@exemple.sn",
    subject: null,
    body: "Bonjour & merci",
  },
  payment_recorded: payment,
  payment_confirmed: payment,
  refund_recorded: {
    ...payment,
    refund_reference: "REM-2026-00001",
    reason: "Annulation",
    refund: { amount_minor: "100000", currency: "XOF", decimals: 0 },
  },
};
const brokerage = {
  request_id: "44444444-4444-4444-8444-444444444444",
  reference: "CRT-2026-00001",
  status: "new",
  customer_name: "Awa Ndiaye",
  customer_phone: "+221771234567",
  search: "Toyota RAV4",
};
const partReservation = {
  reservation_id: "66666666-6666-4666-8666-666666666666",
  reference: "RPD-2026-00001",
  customer_name: "Awa Ndiaye",
  customer_phone: "+221771234567",
  part: "Plaquettes de frein avant",
  part_reference: "PCE-2026-00001",
  quantity: 2,
  fulfilment: "delivery",
  delivery_address: "Rue 10, Médina, Dakar",
  currency: "XOF",
  decimals: 0,
  unit_price_minor: "25000",
  delivery_fee_minor: "2000",
  expires_at: "2026-12-15T23:59:59Z",
  reason: null,
};
for (const t of EMAIL_TEMPLATES) {
  if (t.startsWith("part_reservation_")) payloads[t] = partReservation;
  if (t.startsWith("reservation_")) payloads[t] = reservation;
  if (t.startsWith("brokerage_")) payloads[t] = brokerage;
}
payloads.import_status = {
  import_id: "55555555-5555-4555-8555-555555555555",
  reference: "IMP-2026-00001",
  status: "arrived_senegal",
  customer_name: "Awa Ndiaye",
  search: "Lexus RX",
  comment: "Débarqué au port de Dakar",
};

/** Destinataires prévus par la base pour chaque modèle (triggers de la migration Sprint 6). */
const audiences: Record<(typeof EMAIL_TEMPLATES)[number], Audience[]> = {
  contact_received: ["internal"],
  payment_recorded: ["internal"],
  payment_confirmed: ["customer"],
  refund_recorded: ["internal", "customer"],
  reservation_received: ["internal", "customer"],
  reservation_awaiting_payment: ["customer"],
  reservation_confirmed: ["customer"],
  reservation_refused: ["customer"],
  reservation_cancelled: ["customer"],
  reservation_expired: ["customer"],
  brokerage_received: ["internal", "customer"],
  brokerage_proposal_sent: ["customer"],
  brokerage_accepted: ["customer"],
  brokerage_refused: ["customer"],
  import_status: ["customer"],
  part_reservation_received: ["internal", "customer"],
  part_reservation_confirmed: ["customer"],
  part_reservation_cancelled: ["customer"],
  part_reservation_expired: ["customer"],
};

describe("e-mails des réservations de pièces (FA-256)", () => {
  it("détaillent quantité, livraison et total, et mènent l'équipe à la réservation", () => {
    const internal = renderEmail("part_reservation_received", partReservation, "internal", ctx)!;
    const text = internal.text.replace(/\s/g, " ");
    expect(text).toContain("Rue 10, Médina, Dakar");
    expect(text).toContain("52 000 F CFA");
    expect(internal.html).toContain(`/admin/reservations-pieces/${partReservation.reservation_id}`);
  });

  it("annoncent la date limite à la confirmation ; prix sur demande sans total inventé", () => {
    const confirmed = renderEmail("part_reservation_confirmed", partReservation, "customer", ctx)!;
    expect(confirmed.text).toContain("15 décembre 2026");
    const onRequest = renderEmail(
      "part_reservation_received",
      { ...partReservation, unit_price_minor: null, delivery_fee_minor: null },
      "customer",
      ctx,
    )!;
    expect(onRequest.text).toContain("Sur demande");
    expect(onRequest.text).not.toContain("Total");
  });
});

describe("modèles d'e-mails", () => {
  for (const template of EMAIL_TEMPLATES) {
    for (const audience of ["internal", "customer"] as const) {
      const expected = audiences[template].includes(audience);
      it(`${template} → ${audience} : ${expected ? "rendu" : "ignoré"}`, () => {
        const email = renderEmail(template, payloads[template], audience, ctx);
        if (!expected) {
          expect(email).toBeNull();
          return;
        }
        expect(email).not.toBeNull();
        expect(email!.subject.length).toBeGreaterThan(5);
        expect(email!.html).toContain("<!DOCTYPE html>");
        expect(email!.text).toContain("AXIS AUTO");
      });
    }
  }

  it("échappe le contenu saisi par les visiteurs et répond à leur adresse", () => {
    const email = renderEmail("contact_received", payloads.contact_received, "internal", ctx)!;
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("Moussa &lt;script&gt;");
    expect(email.html).toContain("Bonjour &amp; merci");
    expect(email.replyTo).toBe("moussa@exemple.sn");
    expect(email.html).toContain("https://fortuna-auto.example/admin/demandes");
  });

  it("formate les montants sans flottant et lie le paiement dans l'administration", () => {
    const email = renderEmail("payment_recorded", payment, "internal", ctx)!;
    expect(email.text.replace(/\s/g, " ")).toContain("500 000 F CFA");
    expect(email.text).toContain("Wave");
    expect(email.html).toContain(`/admin/paiements/${payment.payment_id}`);
  });

  it("donne les deux numéros de l'entreprise quand le second existe (FA-249)", () => {
    const one = renderEmail("import_status", payloads.import_status, "customer", ctx)!;
    expect(one.text).toContain("contactez-nous au 78 181 30 43 ou sur WhatsApp.");
    expect(one.text).not.toContain("77 513 42 72");

    const both = renderEmail("import_status", payloads.import_status, "customer", {
      ...ctx,
      phoneSecondaryE164: "+221775134272",
    })!;
    expect(both.text).toContain(
      "contactez-nous au 78 181 30 43 ou au 77 513 42 72, ou sur WhatsApp.",
    );
    expect(both.text).toContain("AXIS AUTO · 78 181 30 43 · 77 513 42 72");
    expect(both.html).toContain("78 181 30 43 · 77 513 42 72</td>");
  });

  it("ne lie jamais l'administration dans un e-mail destiné au client", () => {
    for (const template of EMAIL_TEMPLATES) {
      const email = renderEmail(template, payloads[template], "customer", ctx);
      if (email) expect(email.html).not.toContain("/admin/");
    }
  });

  it("annonce l'étape d'importation avec le commentaire, sans coût interne", () => {
    const email = renderEmail("import_status", payloads.import_status, "customer", ctx)!;
    expect(email.subject).toBe("Importation IMP-2026-00001 : Arrivée au Sénégal");
    expect(email.text).toContain("Débarqué au port de Dakar");
    expect(email.html).toContain("https://fortuna-auto.example/compte");
    expect(
      renderEmail(
        "import_status",
        { ...(payloads.import_status as object), status: "x" },
        "customer",
        ctx,
      ),
    ).toBeNull();
  });

  it("lie la demande de courtage dans l'administration pour l'équipe", () => {
    const email = renderEmail("brokerage_received", brokerage, "internal", ctx)!;
    expect(email.html).toContain(`/admin/courtage/${brokerage.request_id}`);
    expect(email.text).toContain("Toyota RAV4");
  });

  it("annonce une demande d'importation comme telle (FA-246)", () => {
    const importRequest = { ...brokerage, kind: "import" };
    expect(renderEmail("brokerage_received", importRequest, "internal", ctx)!.subject).toBe(
      `Nouvelle demande d'importation ${brokerage.reference}`,
    );
    const customer = renderEmail("brokerage_received", importRequest, "customer", ctx)!;
    expect(customer.subject).toBe(`Demande d'importation ${brokerage.reference} reçue`);
    expect(customer.text).toContain("votre demande d'importation est enregistrée");
    expect(renderEmail("brokerage_proposal_sent", importRequest, "customer", ctx)!.subject).toMatch(
      /^Importation /,
    );
    // Sans type (e-mails mis en file avant FA-246) : recherche, comme avant.
    expect(renderEmail("brokerage_received", brokerage, "internal", ctx)!.subject).toBe(
      `Nouvelle demande de courtage ${brokerage.reference}`,
    );
  });

  it("refuse un modèle inconnu ou un contenu invalide", () => {
    expect(renderEmail("inconnu", {}, "internal", ctx)).toBeNull();
    expect(
      renderEmail("payment_recorded", { ...payment, amount_minor: 1.5 }, "internal", ctx),
    ).toBeNull();
    expect(renderEmail("reservation_confirmed", {}, "customer", ctx)).toBeNull();
  });
});
