import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PaymentStatusBadge } from "@/components/admin/payments/payment-status-badge";
import { ClosedPanel } from "@/components/forms/closed-panel";
import { exportTable } from "@/features/dashboard/exports";
import { netPaidMinor, refundState } from "@/features/payments/format";
import { confirmedPaidMinor } from "@/features/reservations/queries";

// Défauts trouvés aux essais du 30/12/2026 (FA-283) : un paiement remboursé passait pour
// encaissé, et la dernière action d'un dossier ne confirmait rien à l'écran.

const { select, rows } = vi.hoisted(() => ({
  select: vi.fn(),
  rows: { current: [] as Record<string, unknown>[] },
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => {
    const query: Record<string, unknown> = {};
    for (const step of ["from", "gte", "lte", "order", "limit"]) query[step] = () => query;
    query.select = (columns: string) => {
      select(columns);
      return query;
    };
    query.returns = async () => ({ data: rows.current });
    return query;
  },
}));

const payment = (refunded: number[], over: Record<string, unknown> = {}) => ({
  amount_minor: 500_000,
  converted_amount_minor: null,
  status: "confirmed" as const,
  refunds: refunded.map((amount_minor) => ({ amount_minor })),
  ...over,
});
const badge = (p: ReturnType<typeof payment>) =>
  renderToStaticMarkup(<PaymentStatusBadge payment={p} />).replace(/<[^>]+>/g, "|");

describe("paiements remboursés signalés (FA-283)", () => {
  beforeEach(() => select.mockClear());

  it("distingue un remboursement partiel d'un remboursement total", () => {
    expect(refundState(payment([]))).toBeNull();
    expect(refundState(payment([200_000]))).toBe("partial");
    expect(refundState(payment([200_000, 300_000]))).toBe("full");
    expect(refundState(payment([], { status: "pending" }))).toBeNull();
  });

  it("le statut est suivi de la mention « Remboursé »", () => {
    expect(badge(payment([]))).not.toContain("Remboursé");
    expect(badge(payment([200_000]))).toMatch(/Confirmé.*Remboursé en partie/);
    expect(badge(payment([500_000]))).toMatch(/Confirmé.*\|Remboursé\|/);
  });

  it("l'encaissé d'une réservation est net des remboursements", () => {
    expect(confirmedPaidMinor([payment([200_000]), payment([])])).toBe(800_000n);
    expect(confirmedPaidMinor([payment([500_000])])).toBe(0n);
    expect(confirmedPaidMinor([{ ...payment([]), status: "pending" as const }])).toBe(0n);
  });

  it("un remboursement en devise étrangère suit le taux figé du paiement", () => {
    // 1 000,00 € convertis en 655 957 F CFA, puis 333,33 € rendus (218 650,15 arrondis).
    const euros = { amount_minor: 100_000, converted_amount_minor: 655_957 };
    expect(netPaidMinor(payment([33_333], euros))).toBe(655_957n - 218_650n);
    expect(netPaidMinor(payment([100_000], euros))).toBe(0n);
  });

  it("l'export des paiements donne le montant remboursé", async () => {
    const line = {
      reference: "PAY-2026-00001",
      paid_at: "2026-12-12T12:00:00Z",
      method: "wave",
      currency_code: "XOF",
      external_reference: null,
      reservation: null,
      sale: null,
    };
    rows.current = [
      { ...line, ...payment([200_000, 300_000]) },
      { ...line, ...payment([]) },
    ];
    const table = await exportTable("paiements", {
      from: "2026-12-01",
      to: "2026-12-31",
    } as Parameters<typeof exportTable>[1]);
    const column = (name: string) => table.rows.map((r) => r[table.header.indexOf(name)]);
    expect(select.mock.calls[0]![0]).toContain("refunds(amount_minor)");
    expect(column("Montant")).toEqual(["500000", "500000"]);
    expect(column("Remboursé")).toEqual(["500000", "0"]);
    expect(table.rows.every((r) => r.length === table.header.length)).toBe(true);
  });
});

describe("message de la dernière action (FA-283)", () => {
  it("reste affiché quand le panneau n'a plus d'action à proposer", () => {
    const html = renderToStaticMarkup(
      <ClosedPanel feedback={{ tone: "success", text: "Étape mise à jour." }}>
        Aucune action : dossier terminé.
      </ClosedPanel>,
    );
    expect(html).toMatch(/role="status"[^>]*>Étape mise à jour\./);
    expect(html).toContain("Aucune action : dossier terminé.");
    expect(
      renderToStaticMarkup(<ClosedPanel feedback={null}>Aucune action.</ClosedPanel>),
    ).not.toContain('role="status"');
  });

  it("aucun panneau d'administration ne se ferme sans ce message", () => {
    for (const file of [
      "imports/import-forms",
      "brokerage/brokerage-forms",
      "reservations/status-actions",
      "parts/part-reservation-actions",
      "payments/refund-form",
    ]) {
      const source = readFileSync(join(process.cwd(), `src/components/admin/${file}.tsx`), "utf8");
      expect(source, file).toContain("<ClosedPanel feedback={feedback}>");
      expect(source, file).not.toMatch(/return <p[^>]*>Aucune action/);
    }
  });
});
