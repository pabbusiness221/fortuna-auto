import "server-only";

import { refundedMinor } from "@/features/payments/format";
import { paymentMethodLabels, paymentStatusLabels } from "@/features/payments/labels";
import { saleStatusLabels } from "@/features/sales/labels";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { EXPORT_MAX_ROWS, csvAmount, type Cell, type ExportType } from "./csv";
import type { Period } from "./period";

/**
 * Données des exports (FA-132), lues avec les droits de l'utilisateur (RLS). Chaque export
 * garde la devise d'origine de chaque ligne : aucune somme de devises.
 */
export interface ExportTable {
  header: string[];
  rows: Cell[][];
  truncated: boolean;
}

const name = (c: { first_name: string; last_name: string } | null) =>
  c ? `${c.first_name} ${c.last_name}`.trim() : "";

async function salesTable(period: Period): Promise<ExportTable> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("sales_overview")
    .select(
      "reference, sale_date, status, customer_reference, customer_name, vehicle_reference, vehicle_label, sale_price_minor, currency_code, paid_minor",
    )
    .gte("sale_date", period.from)
    .lte("sale_date", period.to)
    .order("sale_date")
    .order("reference")
    .limit(EXPORT_MAX_ROWS + 1)
    .returns<
      {
        reference: string;
        sale_date: string;
        status: keyof typeof saleStatusLabels;
        customer_reference: string;
        customer_name: string;
        vehicle_reference: string | null;
        vehicle_label: string | null;
        sale_price_minor: number | string;
        currency_code: string;
        paid_minor: number | string;
      }[]
    >();
  const rows = data ?? [];
  return {
    header: [
      "Référence",
      "Date de vente",
      "Statut",
      "Client (réf.)",
      "Client",
      "Véhicule (réf.)",
      "Véhicule",
      "Prix",
      "Encaissé",
      "Devise",
    ],
    rows: rows
      .slice(0, EXPORT_MAX_ROWS)
      .map((s) => [
        s.reference,
        s.sale_date,
        saleStatusLabels[s.status],
        s.customer_reference,
        s.customer_name,
        s.vehicle_reference,
        s.vehicle_label,
        csvAmount(s.sale_price_minor, s.currency_code),
        csvAmount(s.paid_minor, s.currency_code),
        s.currency_code,
      ]),
    truncated: rows.length > EXPORT_MAX_ROWS,
  };
}

async function expensesTable(period: Period): Promise<ExportTable> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("expenses")
    .select(
      "incurred_on, category, description, amount_minor, currency_code, converted_amount_minor, converted_currency_code, cancelled_at, cancel_reason, vehicle:vehicles(reference)",
    )
    .gte("incurred_on", period.from)
    .lte("incurred_on", period.to)
    .order("incurred_on")
    .limit(EXPORT_MAX_ROWS + 1)
    .returns<
      {
        incurred_on: string;
        category: string;
        description: string | null;
        amount_minor: number | string;
        currency_code: string;
        converted_amount_minor: number | string | null;
        converted_currency_code: string | null;
        cancelled_at: string | null;
        cancel_reason: string | null;
        vehicle: { reference: string } | null;
      }[]
    >();
  const rows = data ?? [];
  return {
    header: [
      "Date",
      "Catégorie",
      "Description",
      "Montant",
      "Devise",
      "Contre-valeur",
      "Devise de conversion",
      "Véhicule",
      "Annulée",
      "Motif d'annulation",
    ],
    rows: rows
      .slice(0, EXPORT_MAX_ROWS)
      .map((e) => [
        e.incurred_on,
        e.category,
        e.description,
        csvAmount(e.amount_minor, e.currency_code),
        e.currency_code,
        e.converted_currency_code
          ? csvAmount(e.converted_amount_minor, e.converted_currency_code)
          : "",
        e.converted_currency_code,
        e.vehicle?.reference,
        e.cancelled_at ? "Oui" : "Non",
        e.cancel_reason,
      ]),
    truncated: rows.length > EXPORT_MAX_ROWS,
  };
}

type Operation = {
  reference: string;
  currency_code: string;
  customer: { first_name: string; last_name: string } | null;
} | null;

async function paymentsTable(period: Period): Promise<ExportTable> {
  const supabase = await createSupabaseServerClient();
  const operation = "reference, currency_code, customer:customers(first_name, last_name)";
  const { data } = await supabase
    .from("payments")
    .select(
      `reference, paid_at, status, method, amount_minor, currency_code, converted_amount_minor, external_reference, refunds(amount_minor), reservation:reservations(${operation}), sale:sales(${operation})`,
    )
    .gte("paid_at", `${period.from}T00:00:00Z`)
    .lte("paid_at", `${period.to}T23:59:59.999Z`)
    .order("paid_at")
    .limit(EXPORT_MAX_ROWS + 1)
    .returns<
      {
        reference: string;
        paid_at: string;
        status: keyof typeof paymentStatusLabels;
        method: keyof typeof paymentMethodLabels;
        amount_minor: number | string;
        currency_code: string;
        converted_amount_minor: number | string | null;
        external_reference: string | null;
        refunds: { amount_minor: number | string }[];
        reservation: Operation;
        sale: Operation;
      }[]
    >();
  const rows = data ?? [];
  return {
    header: [
      "Référence",
      "Date",
      "Statut",
      "Moyen",
      "Montant",
      "Remboursé",
      "Devise",
      "Opération",
      "Contre-valeur",
      "Devise de l'opération",
      "Client",
      "Référence externe",
    ],
    rows: rows.slice(0, EXPORT_MAX_ROWS).map((p) => {
      const op = p.sale ?? p.reservation;
      return [
        p.reference,
        p.paid_at.slice(0, 10),
        paymentStatusLabels[p.status],
        paymentMethodLabels[p.method],
        csvAmount(p.amount_minor, p.currency_code),
        csvAmount(refundedMinor(p), p.currency_code),
        p.currency_code,
        op?.reference,
        op && p.converted_amount_minor !== null
          ? csvAmount(p.converted_amount_minor, op.currency_code)
          : "",
        op?.currency_code,
        name(op?.customer ?? null),
        p.external_reference,
      ];
    }),
    truncated: rows.length > EXPORT_MAX_ROWS,
  };
}

export function exportTable(type: ExportType, period: Period): Promise<ExportTable> {
  switch (type) {
    case "ventes":
      return salesTable(period);
    case "depenses":
      return expensesTable(period);
    case "paiements":
      return paymentsTable(period);
  }
}
