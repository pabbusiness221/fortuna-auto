import { describe, expect, it } from "vitest";

import {
  commissionAmountMinor,
  commissionLabel,
  formatPercentBp,
  percentToBp,
} from "@/features/brokerage/commission";
import {
  BROKERAGE_STATUSES,
  acceptsProposals,
  brokerageTransitions,
  isBrokerageStatus,
  manualBrokerageStatuses,
} from "@/features/brokerage/labels";
import { computeImportCosts } from "@/features/imports/costs";
import {
  IMPORT_STATUSES,
  IMPORT_STEPS,
  importStatusLabels,
  isImportOpen,
  nextImportStatuses,
} from "@/features/imports/labels";
import {
  ageLimitExceeded,
  parseRuleValue,
  ruleValueLabel,
  rulesInForce,
  type ImportRule,
} from "@/features/imports/rules";
import {
  EMPTY_CRITERIA,
  brokerageCriteriaSchema,
  brokerageListSchema,
  brokerageStatusSchema,
  commissionSchema,
  proposalSchema,
} from "@/schemas/brokerage";
import {
  EMPTY_IMPORT,
  exchangeRateSchema,
  financialsSchema,
  importListSchema,
  importSchema,
  importStatusSchema,
} from "@/schemas/import";

const UUID = "6f1c1f4e-0b1a-4c43-9a51-2f2a7e7e0001";

describe("courtage : statuts (FA-092)", () => {
  it("reconnaît les statuts", () => {
    expect(BROKERAGE_STATUSES).toHaveLength(8);
    expect(isBrokerageStatus("negotiating")).toBe(true);
    expect(isBrokerageStatus("draft")).toBe(false);
  });

  it("n'offre jamais « transformée » ni « nouvelle » en action manuelle", () => {
    for (const s of BROKERAGE_STATUSES) {
      expect(manualBrokerageStatuses(s)).not.toContain("converted");
      expect(manualBrokerageStatuses(s)).not.toContain("new");
    }
    expect(brokerageTransitions("accepted")).toEqual(["converted", "cancelled"]);
  });

  it("les statuts finaux n'ont aucune transition", () => {
    for (const s of ["refused", "converted", "cancelled"] as const) {
      expect(brokerageTransitions(s)).toEqual([]);
    }
  });

  it("n'accepte des propositions que sur une demande ouverte", () => {
    expect(acceptsProposals("new")).toBe(true);
    expect(acceptsProposals("negotiating")).toBe(true);
    expect(acceptsProposals("accepted")).toBe(false);
    expect(acceptsProposals("refused")).toBe(false);
  });
});

describe("courtage : commission (FA-093)", () => {
  it("convertit un pourcentage en points de base", () => {
    expect(percentToBp("3,5")).toBe(350);
    expect(percentToBp("10")).toBe(1000);
    expect(percentToBp("0")).toBeNull();
    expect(percentToBp("101")).toBeNull();
    expect(percentToBp("1.234")).toBeNull();
  });

  it("formate et calcule sans flottant, avec arrondi", () => {
    expect(formatPercentBp(350)).toMatch(/^3,5\s?%$/);
    const percent = {
      type: "percent" as const,
      percentBp: 250,
      currency: { code: "XOF", decimals: 0 },
    };
    expect(commissionAmountMinor(percent, 10_000_000)).toBe(250_000n);
    expect(commissionAmountMinor({ ...percent, percentBp: 333 }, 1_001)).toBe(33n);
    const fixed = {
      type: "fixed" as const,
      fixedMinor: 500_000,
      currency: { code: "XOF", decimals: 0 },
    };
    expect(commissionAmountMinor(fixed, 99)).toBe(500_000n);
    expect(commissionLabel(percent)).toContain("du prix");
  });
});

describe("importation : étapes (FA-100, FA-101)", () => {
  it("compte 13 étapes plus l'annulation, toutes libellées", () => {
    expect(IMPORT_STEPS).toHaveLength(13);
    expect(IMPORT_STATUSES).toHaveLength(14);
    for (const s of IMPORT_STATUSES) expect(importStatusLabels[s]).toBeTruthy();
  });

  it("exige la fiche véhicule après l'achat et un client pour la remise", () => {
    const none = nextImportStatuses("vehicle_purchase", { hasVehicle: false, hasCustomer: false });
    expect(none).toEqual(["cancelled"]);
    const vehicle = nextImportStatuses("preparation", { hasVehicle: true, hasCustomer: false });
    expect(vehicle).toContain("available_at_showroom");
    expect(vehicle).not.toContain("handed_over");
    expect(vehicle).not.toContain("closed");
  });

  it("ne clôture qu'après la mise à disposition ou la remise", () => {
    const ctx = { hasVehicle: true, hasCustomer: true };
    expect(nextImportStatuses("available_at_showroom", ctx)).toContain("closed");
    expect(nextImportStatuses("handed_over", ctx)).toEqual(["closed", "cancelled"]);
    expect(nextImportStatuses("closed", ctx)).toEqual([]);
    expect(isImportOpen("cancelled")).toBe(false);
    expect(isImportOpen("customs_clearance")).toBe(true);
  });
});

describe("importation : coûts et marge (FA-102, FA-103)", () => {
  it("additionne dans la devise de référence et calcule la marge", () => {
    const c = computeImportCosts({
      referenceCurrency: "XOF",
      purchase: { amountMinor: 1_000_000, currency: "EUR", convertedMinor: 6_559_570 },
      expenses: [
        { category: "transport", amountMinor: 800_000, currency: "XOF", convertedMinor: null },
        { category: "customs", amountMinor: 1_200_000, currency: "XOF", convertedMinor: null },
      ],
      proposedMinor: 10_000_000,
    });
    expect(c.purchaseMinor).toBe(6_559_570n);
    expect(c.byCategory.transport).toBe(800_000n);
    expect(c.totalMinor).toBe(8_559_570n);
    expect(c.complete).toBe(true);
    expect(c.marginMinor).toBe(1_440_430n);
    expect(c.marginRateBp).toBe(1440);
  });

  it("signale un montant non converti et le laisse hors du total", () => {
    const c = computeImportCosts({
      referenceCurrency: "XOF",
      purchase: { amountMinor: 500_000, currency: "XOF", convertedMinor: null },
      expenses: [
        { category: "transit", amountMinor: 10_000, currency: "USD", convertedMinor: null },
      ],
      proposedMinor: null,
    });
    expect(c.unconverted).toBe(1);
    expect(c.complete).toBe(false);
    expect(c.totalMinor).toBe(500_000n);
    expect(c.marginMinor).toBeNull();
  });
});

describe("importation : règles datées (FA-190)", () => {
  const rule = (over: Partial<ImportRule>): ImportRule => ({
    id: UUID,
    code: "max_vehicle_age_years",
    label: "Âge maximal",
    value: 8,
    valid_from: "2026-01-01",
    valid_to: null,
    source: "Source officielle",
    verified_on: null,
    notes: null,
    ...over,
  });

  it("retient la version la plus récente en vigueur", () => {
    const rules = [
      rule({ id: "a", value: 5, valid_from: "2020-01-01", valid_to: "2025-12-31" }),
      rule({ id: "b" }),
    ];
    expect(rulesInForce(rules, "2026-12-05").map((r) => r.id)).toEqual(["b"]);
    expect(rulesInForce(rules, "2024-06-01").map((r) => r.id)).toEqual(["a"]);
    expect(rulesInForce(rules, "2019-06-01")).toEqual([]);
  });

  it("avertit quand l'année recherchée dépasse l'âge maximal", () => {
    const rules = [rule({})];
    expect(ageLimitExceeded(rules, "2026-12-05", 2015)).toBe(8);
    expect(ageLimitExceeded(rules, "2026-12-05", 2020)).toBeNull();
    expect(ageLimitExceeded([], "2026-12-05", 2000)).toBeNull();
    expect(ageLimitExceeded(rules, "2026-12-05", null)).toBeNull();
  });

  it("lit et affiche les valeurs", () => {
    expect(parseRuleValue("8")).toBe(8);
    expect(parseRuleValue("2,5")).toBe(2.5);
    expect(parseRuleValue("Facture d'achat")).toBe("Facture d'achat");
    expect(ruleValueLabel(["A", "B"])).toBe("A, B");
  });
});

describe("schémas du courtage", () => {
  it("exige une marque ou une description", () => {
    expect(brokerageCriteriaSchema.safeParse(EMPTY_CRITERIA).success).toBe(false);
    expect(brokerageCriteriaSchema.safeParse({ ...EMPTY_CRITERIA, brand: "Toyota" }).success).toBe(
      true,
    );
    expect(
      brokerageCriteriaSchema.safeParse({ ...EMPTY_CRITERIA, comments: "SUV 7 places" }).success,
    ).toBe(true);
  });

  it("vérifie l'ordre des années", () => {
    const r = brokerageCriteriaSchema.safeParse({
      ...EMPTY_CRITERIA,
      brand: "Kia",
      yearMin: "2020",
      yearMax: "2018",
    });
    expect(r.success).toBe(false);
  });

  it("exige un motif pour refuser ou annuler", () => {
    expect(
      brokerageStatusSchema.safeParse({ requestId: UUID, status: "refused", comment: "" }).success,
    ).toBe(false);
    expect(
      brokerageStatusSchema.safeParse({ requestId: UUID, status: "in_progress", comment: "" })
        .success,
    ).toBe(true);
    expect(
      brokerageStatusSchema.safeParse({ requestId: UUID, status: "converted", comment: "x" })
        .success,
    ).toBe(false);
  });

  it("valide la commission et la proposition", () => {
    const base = { requestId: UUID, amount: "", percent: "", currency: "XOF" };
    expect(commissionSchema.safeParse({ ...base, type: "fixed" }).success).toBe(false);
    expect(commissionSchema.safeParse({ ...base, type: "percent", percent: "3" }).success).toBe(
      true,
    );
    expect(commissionSchema.safeParse({ ...base, type: "" }).success).toBe(true);
    const p = proposalSchema.safeParse({
      requestId: UUID,
      description: "Hilux 2021",
      price: "",
      currency: "XOF",
      vehicleReference: "veh-2026-00001",
    });
    expect(p.success && p.data.vehicleReference).toBe("VEH-2026-00001");
    expect(
      proposalSchema.safeParse({
        requestId: UUID,
        description: "ok ok",
        price: "",
        currency: "XOF",
        vehicleReference: "ABC",
      }).success,
    ).toBe(false);
  });

  it("nettoie les filtres de liste", () => {
    expect(brokerageListSchema.parse({ statut: "x", q: "<script>", moi: "1" })).toEqual({
      statut: undefined,
      q: undefined,
      moi: true,
      page: 1,
    });
  });
});

describe("schémas de l'importation", () => {
  it("accepte un dossier vide et contrôle les références", () => {
    expect(importSchema.safeParse(EMPTY_IMPORT).success).toBe(true);
    expect(importSchema.safeParse({ ...EMPTY_IMPORT, customerReference: "CLI-1" }).success).toBe(
      false,
    );
    expect(
      importSchema.safeParse({ ...EMPTY_IMPORT, budget: "100", budgetCurrency: "" }).success,
    ).toBe(false);
  });

  it("exige un motif d'annulation et refuse l'étape initiale", () => {
    expect(
      importStatusSchema.safeParse({ importId: UUID, status: "cancelled", comment: "" }).success,
    ).toBe(false);
    expect(
      importStatusSchema.safeParse({ importId: UUID, status: "request_received", comment: "" })
        .success,
    ).toBe(false);
    expect(
      importStatusSchema.safeParse({ importId: UUID, status: "vehicle_search", comment: "" })
        .success,
    ).toBe(true);
  });

  it("limite la devise de référence à XOF ou EUR", () => {
    const base = {
      importId: UUID,
      supplierId: "",
      purchaseAmount: "",
      purchaseCurrency: "",
      purchaseRateId: "",
      proposedAmount: "",
    };
    expect(financialsSchema.safeParse({ ...base, referenceCurrency: "USD" }).success).toBe(false);
    expect(financialsSchema.safeParse({ ...base, referenceCurrency: "EUR" }).success).toBe(true);
    expect(
      financialsSchema.safeParse({ ...base, referenceCurrency: "XOF", purchaseAmount: "10" })
        .success,
    ).toBe(false);
  });

  it("valide les taux de change", () => {
    const ok = exchangeRateSchema.safeParse({
      base: "EUR",
      quote: "XOF",
      rate: "655,957",
      rateDate: "2026-12-05",
      source: "BCEAO",
    });
    expect(ok.success && ok.data.rate).toBe("655.957");
    expect(
      exchangeRateSchema.safeParse({
        base: "EUR",
        quote: "EUR",
        rate: "1",
        rateDate: "2026-12-05",
        source: "BCEAO",
      }).success,
    ).toBe(false);
    expect(
      exchangeRateSchema.safeParse({
        base: "EUR",
        quote: "XOF",
        rate: "0",
        rateDate: "2026-12-05",
        source: "BCEAO",
      }).success,
    ).toBe(false);
  });

  it("affiche par défaut les dossiers en cours", () => {
    expect(importListSchema.parse({}).ouverts).toBe(true);
    expect(importListSchema.parse({ ouverts: "0" }).ouverts).toBe(false);
  });
});
