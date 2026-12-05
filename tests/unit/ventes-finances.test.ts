import { describe, expect, it } from "vitest";

import { navFor } from "@/features/auth/navigation";
import { parseSnapshot } from "@/features/documents/labels";
import { monthBounds, totalsByCurrency } from "@/features/expenses/labels";
import { remainingMinor, salePaymentState } from "@/features/sales/labels";
import { computeSaleMargin, convertWithRate } from "@/features/sales/margin";
import { expenseFormSchema, expenseListSchema } from "@/schemas/expense";
import { recordPaymentSchema } from "@/schemas/payment";
import { billingSettingsSchema, saleListSchema, saleSchema } from "@/schemas/sale";

// Sprint 9 : ventes (FA-115 à FA-120), marges (FA-123), multidevise (FA-124), dépenses
// (FA-181) et documents commerciaux (FA-122, FA-206, FA-207).

describe("statut du paiement d'une vente (FA-118 à FA-120)", () => {
  it("distingue non payée, partielle, soldée et trop-perçu", () => {
    expect(salePaymentState(1000, 0)).toBe("unpaid");
    expect(salePaymentState(1000, 400)).toBe("partial");
    expect(salePaymentState("1000", "1000")).toBe("paid");
    expect(salePaymentState(1000n, 1200n)).toBe("overpaid");
  });

  it("calcule le reste à payer sans jamais le rendre négatif", () => {
    expect(remainingMinor(32_500_000, 500_000)).toBe(32_000_000n);
    expect(remainingMinor(1000, 1500)).toBe(0n);
  });
});

describe("marge estimée (FA-123, section 5)", () => {
  it("soustrait les coûts de la devise de la vente et donne le taux en points de base", () => {
    const m = computeSaleMargin({ priceMinor: 10_000_000, currency: "XOF" }, [
      { kind: "purchase", label: "Achat", amountMinor: 7_000_000, currency: "XOF" },
      { kind: "expense", label: "Préparation", amountMinor: 500_000, currency: "XOF" },
    ]);
    expect(m).toMatchObject({
      costMinor: 7_500_000n,
      marginMinor: 2_500_000n,
      marginRateBp: 2500,
      complete: true,
    });
  });

  it("n'additionne jamais une autre devise et signale la marge incomplète", () => {
    const m = computeSaleMargin({ priceMinor: 10_000_000, currency: "XOF" }, [
      { kind: "purchase", label: "Achat", amountMinor: 900_000, currency: "EUR" },
      { kind: "expense", label: "Transport", amountMinor: 300_000, currency: "XOF" },
    ]);
    expect(m.costMinor).toBe(300_000n);
    expect(m.unconverted).toBe(1);
    expect(m.complete).toBe(false);
  });

  it("est incomplète sans prix d'achat ou si le dossier d'importation l'est", () => {
    expect(computeSaleMargin({ priceMinor: 100, currency: "XOF" }, []).complete).toBe(false);
    expect(
      computeSaleMargin({ priceMinor: 100, currency: "XOF" }, [
        { kind: "import", label: "Dossier", amountMinor: 50, currency: "XOF", complete: false },
      ]).complete,
    ).toBe(false);
  });
});

describe("conversion au taux enregistré, sans flottant (FA-124)", () => {
  it("convertit dans le sens du taux et en sens inverse, avec arrondi au plus proche", () => {
    // 2 000,00 EUR × 655,957 = 1 311 914 XOF.
    expect(convertWithRate(200_000, "655.957", 2, 0)).toBe(1_311_914n);
    // 1 311 914 XOF ÷ 655,957 = 2 000,00 EUR.
    expect(convertWithRate(1_311_914, "655.957", 0, 2, true)).toBe(200_000n);
    expect(convertWithRate(1, "0.5", 0, 0)).toBe(1n);
  });

  it("refuse un taux mal formé ou nul", () => {
    expect(convertWithRate(100, "abc", 0, 0)).toBeNull();
    expect(convertWithRate(100, "0", 0, 0)).toBeNull();
  });
});

describe("dépenses (FA-181)", () => {
  const base = {
    category: "Loyer",
    amount: "150000",
    currency: "xof",
    convertTo: "",
    rateId: "",
    incurredOn: "2026-12-01",
    vehicleReference: "",
    description: "",
  };

  it("valide une dépense simple et normalise les champs facultatifs", () => {
    const v = expenseFormSchema.parse(base);
    expect(v).toMatchObject({
      currency: "XOF",
      convertTo: null,
      rateId: null,
      vehicleReference: null,
    });
  });

  it("exige un taux pour convertir dans une autre devise", () => {
    expect(
      expenseFormSchema.safeParse({ ...base, currency: "USD", convertTo: "XOF" }).success,
    ).toBe(false);
    expect(
      expenseFormSchema.safeParse({
        ...base,
        currency: "USD",
        convertTo: "XOF",
        rateId: "6f1c2a7e-0d1b-4a52-9d8e-3b8f6c1a2b3c",
      }).success,
    ).toBe(true);
  });

  it("totalise par devise, conversion comprise, hors dépenses annulées", () => {
    const totals = totalsByCurrency([
      {
        amount_minor: 1000,
        currency_code: "XOF",
        converted_amount_minor: null,
        converted_currency_code: null,
        cancelled_at: null,
      },
      {
        amount_minor: 500,
        currency_code: "USD",
        converted_amount_minor: 300000,
        converted_currency_code: "XOF",
        cancelled_at: null,
      },
      {
        amount_minor: 900,
        currency_code: "EUR",
        converted_amount_minor: null,
        converted_currency_code: null,
        cancelled_at: null,
      },
      {
        amount_minor: 7,
        currency_code: "XOF",
        converted_amount_minor: null,
        converted_currency_code: null,
        cancelled_at: "2026-12-02",
      },
    ]);
    expect(totals.get("XOF")).toBe(301000n);
    expect(totals.get("EUR")).toBe(900n);
    expect(totals.has("USD")).toBe(false);
  });

  it("borne un mois et filtre la liste", () => {
    expect(monthBounds("2026-02")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(monthBounds("2028-02").to).toBe("2028-02-29");
    expect(expenseListSchema.parse({ mois: "2026-13", annulees: "1" })).toMatchObject({
      mois: undefined,
      annulees: true,
      page: 1,
    });
  });
});

describe("schémas des ventes (FA-115 à FA-117)", () => {
  const sale = {
    customerReference: "cli-2026-00001",
    vehicleReference: "VEH-2026-00002",
    price: "32 500 000",
    currency: "xof",
    saleDate: "2026-12-05",
    reservationReference: "",
    importReference: "",
    brokerageReference: "",
    responsibleId: "",
    notes: "",
  };

  it("normalise les références et les champs facultatifs", () => {
    expect(saleSchema.parse(sale)).toMatchObject({
      customerReference: "CLI-2026-00001",
      currency: "XOF",
      reservationReference: null,
      responsibleId: null,
      notes: null,
    });
  });

  it("refuse une devise autre que XOF ou EUR et une référence mal formée", () => {
    expect(saleSchema.safeParse({ ...sale, currency: "USD" }).success).toBe(false);
    expect(saleSchema.safeParse({ ...sale, reservationReference: "VTE-2026-00001" }).success).toBe(
      false,
    );
  });

  it("filtre la liste par statut et ignore les valeurs inconnues", () => {
    expect(saleListSchema.parse({ statut: "finalized", q: "vte-2026" })).toMatchObject({
      statut: "finalized",
      q: "VTE-2026",
    });
    expect(saleListSchema.parse({ statut: "x", q: "<script>" })).toMatchObject({
      statut: undefined,
      q: undefined,
    });
  });

  it("accepte des paramètres de facturation vides (à fournir par le propriétaire)", () => {
    expect(
      billingSettingsSchema.parse({
        legalName: " ",
        legalForm: "",
        ninea: "",
        rccm: "",
        address: "",
        invoiceTaxMention: "",
        requireFullPayment: true,
      }),
    ).toMatchObject({ legalName: null, invoiceTaxMention: null });
  });

  it("accepte un paiement en devise étrangère avec son taux", () => {
    const v = recordPaymentSchema.parse({
      operationReference: "vte-2026-00001",
      amount: "2000",
      method: "bank_transfer",
      currency: "eur",
      rateId: "6f1c2a7e-0d1b-4a52-9d8e-3b8f6c1a2b3c",
      paidAt: "2026-12-05",
      externalReference: "",
      notes: "",
    });
    expect(v).toMatchObject({ currency: "EUR", operationReference: "VTE-2026-00001" });
  });
});

describe("documents commerciaux (FA-206)", () => {
  const snapshot = {
    company: { name: "FORTUNA AUTO", ninea: "1", rccm: "2", legal_name: "X", address: "Dakar" },
    customer: { name: "Awa" },
    currency: { code: "XOF", decimals: 0 },
    operation_reference: "VTE-2026-00001",
    lines: [{ label: "Véhicule", quantity: 1, unit_minor: "32500000" }],
  };

  it("lit un contenu figé valide et rejette un contenu incomplet ou douteux", () => {
    expect(parseSnapshot(snapshot)?.lines[0]?.unit_minor).toBe("32500000");
    expect(parseSnapshot({ ...snapshot, company: undefined })).toBeNull();
    expect(
      parseSnapshot({ ...snapshot, lines: [{ label: "x", quantity: 1, unit_minor: "1.5" }] }),
    ).toBeNull();
    expect(parseSnapshot(null)).toBeNull();
  });
});

describe("menu de l'administration (FA-050)", () => {
  const hrefs = (role: Parameters<typeof navFor>[0]) => navFor(role).map((i) => i.href);

  it("ouvre Ventes et Documents au personnel, Dépenses selon la matrice", () => {
    for (const role of ["super_admin", "manager", "sales", "accountant"] as const) {
      expect(hrefs(role)).toEqual(expect.arrayContaining(["/admin/ventes", "/admin/documents"]));
    }
    expect(hrefs("manager")).toContain("/admin/depenses");
    expect(hrefs("sales")).not.toContain("/admin/depenses");
    expect(navFor("accountant").find((i) => i.href === "/admin/ventes")?.sprint).toBeUndefined();
  });
});
