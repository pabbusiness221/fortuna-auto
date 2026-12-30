import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReservationDeposit } from "@/components/account/reservation-deposit";
import { ReservationConfirmation } from "@/components/reservations/reservation-confirmation";
import { getReservation, type ReservationDetail } from "@/features/reservations/queries";
import type { PublicSettings } from "@/features/site/settings";

// FA-285 : un client remboursé voyait encore son acompte entier, sans aucune mention.

const { answers, calls } = vi.hoisted(() => ({
  answers: {} as Record<string, { data: unknown; error: { message: string } | null }>,
  calls: [] as unknown[][],
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => {
    const reader = (name: string) => {
      const query: Record<string, unknown> = {};
      for (const step of ["select", "eq", "order", "in"]) query[step] = () => query;
      query.maybeSingle = query.returns = async () => answers[name];
      return query;
    };
    return {
      from: reader,
      rpc: (name: string, args: unknown) => {
        calls.push([name, args]);
        return reader(name);
      },
    };
  },
}));

type Payment = ReservationDetail["payments"][number];
const payment = (over: Partial<Payment> = {}): Payment => ({
  id: "p1",
  reference: "PAY-1",
  amount_minor: 500_000,
  currency_code: "XOF",
  converted_amount_minor: null,
  method: "wave",
  status: "confirmed",
  paid_at: "2026-12-12T12:00:00Z",
  refunds: [],
  ...over,
});
const refund = (amount_minor: number) => ({ amount_minor, refunded_at: "2026-12-30T12:00:00Z" });
const reservation = (
  status: ReservationDetail["status"],
  payments: Payment[],
): ReservationDetail => ({
  id: "r1",
  reference: "RES-1",
  status,
  deposit_amount_minor: 500_000,
  currency_code: "XOF",
  vehicle_id: "v1",
  vehicle_label: "Véhicule fictif",
  vehicle_reference: "VEH-TEST",
  created_at: "2026-12-10T12:00:00Z",
  expires_at: null,
  payment_due_at: null,
  customer: null,
  comment: null,
  terms_accepted_at: "2026-12-10T12:00:00Z",
  confirmed_at: "2026-12-12T12:00:00Z",
  payments,
  history: [],
});

const text = (node: React.ReactElement) =>
  renderToStaticMarkup(node)
    .replace(/<[^>]*>/g, "|")
    .replace(/[\s\u00a0\u202f]+/g, " ")
    .replace(/(\| ?)+/g, "|");
const deposit = (status: ReservationDetail["status"], payments: Payment[]) =>
  text(<ReservationDeposit reservation={reservation(status, payments)} />);

describe("acompte dans l'espace client (FA-285)", () => {
  it("sans remboursement, rien ne change", () => {
    const t = deposit("confirmed", [payment()]);
    expect(t).toContain("|Reçu et confirmé|500 000 F CFA|Reste à verser|0 F CFA|");
    expect(t).toContain("|Confirmé|");
    expect(t).not.toContain("Rembours");
  });

  it("montre le montant et la date d'un remboursement partiel, et ce qu'il reste à verser", () => {
    const t = deposit("confirmed", [payment({ refunds: [refund(200_000)] })]);
    expect(t).toContain(
      "|Reçu et confirmé|500 000 F CFA|Remboursé|200 000 F CFA|Reste à verser|200 000 F CFA|",
    );
    expect(t).toMatch(/\|Remboursé en partie\|Remboursement de 200 000 F CFA le 30 déc\. 2026\|/);
  });

  it("une réservation close et remboursée ne réclame pas l'acompte une seconde fois", () => {
    for (const status of ["completed", "cancelled", "expired"] as const) {
      const t = deposit(status, [payment({ refunds: [refund(200_000), refund(300_000)] })]);
      expect(t, status).toContain("|Remboursé|500 000 F CFA|");
      expect(t, status).not.toContain("Reste à verser");
    }
    expect(deposit("awaiting_payment", [])).toContain("|Reste à verser|500 000 F CFA|");
  });

  it("un paiement en euros garde sa devise ; le total est dans celle de la réservation", () => {
    const t = deposit("completed", [
      payment({
        amount_minor: 100_000,
        currency_code: "EUR",
        converted_amount_minor: 655_957,
        refunds: [refund(50_000)],
      }),
    ]);
    expect(t).toMatch(/\|1 000,00 € · Wave/);
    expect(t).toMatch(/\|Remboursement de 500,00 € le/);
    expect(t).toContain("|Reçu et confirmé|655 957 F CFA|Remboursé|327 979 F CFA|");
  });

  it("la confirmation imprimable indique le remboursement", () => {
    const settings = { companyName: "AXIS AUTO", slogan: "", phoneE164: "+221770000001" };
    const doc = (status: ReservationDetail["status"], refunds: Payment["refunds"]) =>
      text(
        <ReservationConfirmation
          reservation={reservation(status, [payment({ refunds })])}
          customer={{ name: "Client fictif" }}
          settings={settings as PublicSettings}
        />,
      );
    expect(doc("completed", [refund(500_000)])).toMatch(
      /\|Déjà réglé\|500 000 F CFA\|Remboursé\|500 000 F CFA\|(?!Reste)/,
    );
    expect(doc("confirmed", [refund(200_000)])).toContain("|Reste à payer|200 000 F CFA|");
    expect(doc("confirmed", [])).toContain("|Déjà réglé|500 000 F CFA|Reste à payer|0 F CFA|");
  });
});

describe("lecture des remboursements d'une réservation (FA-285)", () => {
  beforeEach(() => {
    calls.length = 0;
    answers.reservations = { data: reservation("completed", []), error: null };
    answers.reservation_history = { data: [], error: null };
    answers.payments = { data: [payment(), payment({ id: "p2" })], error: null };
  });

  it("rattache chaque remboursement à son paiement, sans lire la table", async () => {
    answers.reservation_refunds = { data: [{ payment_id: "p2", ...refund(1_000) }], error: null };
    const r = await getReservation("r1");
    expect(calls).toEqual([["reservation_refunds", { target_reservation: "r1" }]]);
    expect(r!.payments.map((p) => p.refunds.length)).toEqual([0, 1]);
  });

  it("si la fonction échoue, garde ce que la session peut lire et le signale au journal", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    answers.reservation_refunds = { data: null, error: { message: "indisponible" } };
    answers.payments = { data: [payment({ refunds: [refund(2_000)] })], error: null };
    expect((await getReservation("r1"))!.payments[0]!.refunds).toHaveLength(1);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
