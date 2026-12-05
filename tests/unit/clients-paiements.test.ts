import { describe, expect, it, vi } from "vitest";

import { customerSearchPlan, duplicateReasons, wordFilter } from "@/features/customers/search";
import { formatPaymentAmount, refundableMinor } from "@/features/payments/format";
import { isPaymentMethod } from "@/features/payments/labels";
import { isAuthorizedCron } from "@/lib/cron";
import { emailConfig, internalRecipients, sendEmail } from "@/lib/email/resend";
import { customerListSchema, customerSchema, EMPTY_CUSTOMER } from "@/schemas/customer";
import { paymentListSchema, recordPaymentSchema, refundSchema } from "@/schemas/payment";
import { formatDate, todayInDakar } from "@/utils/dates";

// Sprint 6 : fiches clients (FA-107 à FA-114, FA-191), paiements manuels (FA-192, FA-121),
// envoi des e-mails (FA-136) et tâches planifiées.

const plain = (s: string) => s.replace(/\s/g, " ");

describe("fiche client (FA-107, FA-108)", () => {
  const valid = {
    ...EMPTY_CUSTOMER,
    firstName: " Awa ",
    lastName: "Ndiaye",
    phone: "77 123 45 67",
    email: " Awa@Exemple.SN ",
    country: "sn",
  };

  it("normalise le téléphone en E.164, l'e-mail en minuscules et le pays en majuscules", () => {
    const out = customerSchema.parse(valid);
    expect(out).toMatchObject({
      firstName: "Awa",
      phone: "+221771234567",
      email: "awa@exemple.sn",
      country: "SN",
      address: null,
      city: null,
    });
  });

  it("accepte une fiche sans e-mail et refuse un numéro ou un e-mail invalide", () => {
    expect(customerSchema.parse({ ...valid, email: "" }).email).toBeNull();
    expect(customerSchema.safeParse({ ...valid, phone: "12" }).success).toBe(false);
    expect(customerSchema.safeParse({ ...valid, email: "pas-un-email" }).success).toBe(false);
    expect(customerSchema.safeParse({ ...valid, source: "inconnue" }).success).toBe(false);
  });

  it("borne la recherche et la pagination", () => {
    expect(customerListSchema.parse({ q: "  ", page: "abc" })).toEqual({ q: undefined, page: 1 });
    expect(customerListSchema.parse({ q: "Ndiaye", page: "3" })).toEqual({ q: "Ndiaye", page: 3 });
  });
});

describe("recherche et doublons (FA-109, FA-110)", () => {
  it("reconnaît une référence, un numéro ou des mots", () => {
    expect(customerSearchPlan("cli-2026-00012")).toEqual({
      kind: "reference",
      value: "CLI-2026-00012",
    });
    expect(customerSearchPlan("77 123 45 67")).toEqual({ kind: "phone", value: "+221771234567" });
    expect(customerSearchPlan("Awa  Ndiaye")).toEqual({ kind: "words", words: ["Awa", "Ndiaye"] });
    expect(customerSearchPlan("   ")).toBeNull();
  });

  it("retire les caractères réservés des filtres PostgREST", () => {
    const plan = customerSearchPlan("a,b(c)*d%e Fall");
    expect(plan?.kind).toBe("words");
    const words = plan?.kind === "words" ? plan.words : [];
    for (const w of words) expect(w).not.toMatch(/[,()*%]/);
    expect(wordFilter("Fall")).toBe(
      "first_name.ilike.*Fall*,last_name.ilike.*Fall*,email.ilike.*Fall*",
    );
  });

  it("signale un doublon par téléphone et/ou e-mail (sans tenir compte de la casse)", () => {
    const other = { id: "x", phone_e164: "+221771234567", email: "AWA@exemple.sn" };
    expect(duplicateReasons({ phone: "+221771234567", email: "awa@exemple.sn" }, other)).toEqual([
      "téléphone",
      "e-mail",
    ]);
    expect(duplicateReasons({ phone: "+221700000000", email: null }, other)).toEqual([]);
  });
});

describe("paiements manuels (FA-192, FA-121)", () => {
  const record = {
    operationReference: " res-2026-00001 ",
    amount: "500000",
    method: "wave",
    paidAt: "2026-12-05",
    externalReference: "",
    notes: "",
  };

  it("valide l'enregistrement et normalise la référence de l'opération", () => {
    const out = recordPaymentSchema.parse(record);
    expect(out.operationReference).toBe("RES-2026-00001");
    expect(out.externalReference).toBeNull();
    expect(
      recordPaymentSchema.safeParse({ ...record, operationReference: "CLI-2026-00001" }).success,
    ).toBe(false);
    expect(recordPaymentSchema.safeParse({ ...record, method: "cheque" }).success).toBe(false);
    expect(recordPaymentSchema.safeParse({ ...record, paidAt: "05/12/2026" }).success).toBe(false);
  });

  it("exige un motif de remboursement", () => {
    const base = { paymentId: crypto.randomUUID(), amount: "1000", method: "cash" };
    expect(refundSchema.safeParse({ ...base, reason: "" }).success).toBe(false);
    expect(refundSchema.safeParse({ ...base, reason: "Annulation" }).success).toBe(true);
  });

  it("ignore un statut ou une recherche invalides dans la liste", () => {
    expect(paymentListSchema.parse({ statut: "pending", q: "pay-2026" })).toMatchObject({
      statut: "pending",
      q: "PAY-2026",
    });
    expect(paymentListSchema.parse({ statut: "drop", q: "a'b" })).toMatchObject({
      statut: undefined,
      q: undefined,
    });
  });

  it("calcule le montant encore remboursable en entiers", () => {
    const payment = {
      amount_minor: 500000,
      status: "confirmed",
      refunds: [{ amount_minor: 100000 }, { amount_minor: "150000" }],
    };
    expect(refundableMinor(payment)).toBe(250000n);
    expect(refundableMinor({ ...payment, status: "pending" })).toBe(0n);
    expect(refundableMinor({ ...payment, refunds: [{ amount_minor: 600000 }] })).toBe(0n);
  });

  it("affiche le montant dans la devise d'origine", () => {
    expect(plain(formatPaymentAmount(500000, "XOF"))).toBe("500 000 F CFA");
    expect(plain(formatPaymentAmount(125050, "EUR"))).toBe("1 250,50 €");
    expect(isPaymentMethod("orange_money")).toBe(true);
    expect(isPaymentMethod("bitcoin")).toBe(false);
  });
});

describe("envoi par Resend (FA-136)", () => {
  it("n'envoie rien sans clé ni expéditeur", () => {
    expect(emailConfig({})).toBeNull();
    expect(emailConfig({ RESEND_API_KEY: "re_x", EMAIL_FROM: "A <a@b.sn>" })).toEqual({
      RESEND_API_KEY: "re_x",
      EMAIL_FROM: "A <a@b.sn>",
    });
  });

  it("lit les destinataires internes et écarte les adresses invalides", () => {
    expect(
      internalRecipients({ EMAIL_ADMIN_NOTIFICATIONS: " a@b.sn, invalide ,c@d.sn,," }),
    ).toEqual(["a@b.sn", "c@d.sn"]);
    expect(internalRecipients({})).toEqual([]);
  });

  it("appelle l'API avec la clé en en-tête et rapporte les erreurs", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response("domaine non vérifié", { status: 403 }))
      .mockRejectedValueOnce(new Error("réseau"));
    const config = { RESEND_API_KEY: "re_test", EMAIL_FROM: "FORTUNA <noreply@b.sn>" };
    const email = { to: ["a@b.sn"], subject: "S", html: "<p>h</p>", text: "t", replyTo: "c@d.sn" };

    await expect(sendEmail(config, email, fetchMock)).resolves.toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer re_test");
    expect(JSON.parse(init?.body as string)).toMatchObject({
      from: "FORTUNA <noreply@b.sn>",
      to: ["a@b.sn"],
      reply_to: "c@d.sn",
    });

    await expect(sendEmail(config, email, fetchMock)).resolves.toEqual({
      ok: false,
      error: "Resend 403 domaine non vérifié",
    });
    await expect(sendEmail(config, email, fetchMock)).resolves.toEqual({
      ok: false,
      error: "réseau",
    });
  });
});

describe("tâches planifiées", () => {
  const secret = "0123456789abcdef0123";

  it("accepte uniquement l'en-tête Bearer exact", () => {
    expect(isAuthorizedCron(`Bearer ${secret}`, secret)).toBe(true);
    expect(isAuthorizedCron(`Bearer ${secret}x`, secret)).toBe(false);
    expect(isAuthorizedCron(secret, secret)).toBe(false);
    expect(isAuthorizedCron(null, secret)).toBe(false);
  });

  it("refuse tout si le secret manque ou est trop court", () => {
    expect(isAuthorizedCron("Bearer ", undefined)).toBe(false);
    expect(isAuthorizedCron("Bearer court", "court")).toBe(false);
  });
});

describe("dates de l'administration", () => {
  it("utilise le fuseau de Dakar", () => {
    expect(todayInDakar(new Date("2026-12-05T23:30:00Z"))).toBe("2026-12-05");
    expect(formatDate("2026-12-05T23:30:00Z")).toMatch(/5 déc/);
  });
});
