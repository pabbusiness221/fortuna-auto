import { beforeEach, describe, expect, it, vi } from "vitest";

import { submitBrokerageRequest } from "@/features/brokerage/actions";
import { EMPTY_CRITERIA, type BrokerageRequestInput } from "@/schemas/brokerage";

// Formulaire public de courtage : une demande refusée doit dire quel champ corriger, et un
// budget saisi « 15.000.000 » (séparateurs courants) doit être accepté.

const rpc = vi.hoisted(() => ({ calls: [] as { fn: string; args: Record<string, unknown> }[] }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpc.calls.push({ fn, args });
      return { data: "CRT-2026-00001", error: null, status: 200 };
    },
  }),
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/features/notifications/outbox", () => ({ dispatchEmailsAfterResponse: () => {} }));

function request(overrides: Partial<BrokerageRequestInput> = {}): BrokerageRequestInput {
  return {
    firstName: "Awa",
    lastName: "Ndiaye",
    phone: "78 181 30 43",
    email: "",
    criteria: { ...EMPTY_CRITERIA, brand: "Toyota" },
    website: "",
    elapsedMs: 10_000,
    captchaToken: "",
    ...overrides,
  };
}

beforeEach(() => {
  rpc.calls = [];
  vi.stubEnv("RATE_LIMIT_SECRET", "x".repeat(40));
  vi.stubEnv("TURNSTILE_SECRET_KEY", "");
});

describe("demande de courtage refusée", () => {
  it("indique le champ d'identité à corriger", async () => {
    await expect(submitBrokerageRequest(request({ firstName: " " }))).resolves.toEqual({
      ok: false,
      error: "Indiquez votre prénom.",
      field: "firstName",
    });
    await expect(submitBrokerageRequest(request({ phone: "12" }))).resolves.toMatchObject({
      field: "phone",
    });
  });

  it("indique le critère à corriger (marque ou description manquante)", async () => {
    const res = await submitBrokerageRequest(request({ criteria: { ...EMPTY_CRITERIA } }));
    expect(res).toEqual({
      ok: false,
      error: "Indiquez au moins la marque souhaitée ou décrivez votre recherche.",
      field: "brand",
    });
    expect(rpc.calls).toEqual([]);
  });

  it("signale un budget illisible sur le champ budget", async () => {
    const criteria = { ...EMPTY_CRITERIA, brand: "Toyota", budget: "quinze millions" };
    await expect(submitBrokerageRequest(request({ criteria }))).resolves.toMatchObject({
      ok: false,
      field: "budget",
    });
  });

  it("n'associe aucun champ au refus anti-robot", async () => {
    const res = await submitBrokerageRequest(request({ website: "robot" }));
    expect(res.ok).toBe(false);
    expect(res).not.toHaveProperty("field");
  });
});

describe("type de demande (FA-246)", () => {
  it("transmet une demande d'importation au serveur", async () => {
    const criteria = { ...EMPTY_CRITERIA, kind: "import" as const, brand: "Toyota" };
    await expect(submitBrokerageRequest(request({ criteria }))).resolves.toMatchObject({
      ok: true,
    });
    expect(rpc.calls[0]?.args.criteria).toMatchObject({ kind: "import", brand: "Toyota" });
  });

  it("refuse un type inconnu sans rien envoyer", async () => {
    const criteria = { ...EMPTY_CRITERIA, kind: "location" as "import", brand: "Toyota" };
    await expect(submitBrokerageRequest(request({ criteria }))).resolves.toMatchObject({
      ok: false,
      field: "kind",
    });
    expect(rpc.calls).toEqual([]);
  });
});

describe("budget", () => {
  it.each(["15 000 000", "15.000.000", "15,000,000", "15000000"])(
    "accepte « %s » en F CFA",
    async (budget) => {
      const criteria = { ...EMPTY_CRITERIA, brand: "Toyota", budget };
      await expect(submitBrokerageRequest(request({ criteria }))).resolves.toEqual({
        ok: true,
        reference: "CRT-2026-00001",
      });
      expect(rpc.calls[0]?.args.criteria).toMatchObject({
        budget_minor: "15000000",
        budget_currency: "XOF",
      });
    },
  );

  it("garde la virgule décimale pour l'euro", async () => {
    const criteria = {
      ...EMPTY_CRITERIA,
      brand: "Toyota",
      budget: "25000,50",
      budgetCurrency: "EUR" as const,
    };
    await submitBrokerageRequest(request({ criteria }));
    expect(rpc.calls[0]?.args.criteria).toMatchObject({ budget_minor: "2500050" });
  });
});
