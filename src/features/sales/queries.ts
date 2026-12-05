import "server-only";

import { computeImportCosts } from "@/features/imports/costs";
import type { ExpenseCategory } from "@/features/imports/labels";
import type { PaymentMethod, PaymentStatus } from "@/features/payments/labels";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { SaleListFilters } from "@/schemas/sale";
import { PURCHASE_CURRENCIES } from "@/utils/money";

import type { SaleStatus } from "./labels";
import { convertWithRate, type SaleCost } from "./margin";

/** Lectures des ventes (section 8), soumises à la RLS (le client ne lit que ses achats). */

export const SALES_PAGE_SIZE = 20;

export type SaleRow = {
  id: string;
  reference: string;
  status: SaleStatus;
  sale_date: string;
  sale_price_minor: number;
  currency_code: "XOF" | "EUR";
  customer_id: string;
  customer_reference: string;
  customer_name: string;
  vehicle_id: string;
  vehicle_reference: string | null;
  vehicle_label: string | null;
  deposit_paid_minor: number;
  paid_minor: number;
};

const ROW =
  "id, reference, status, sale_date, sale_price_minor, currency_code, customer_id, customer_reference, customer_name, vehicle_id, vehicle_reference, vehicle_label, deposit_paid_minor, paid_minor";

export async function listSales(
  filters: SaleListFilters,
): Promise<{ rows: SaleRow[]; total: number }> {
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("sales_overview").select(ROW, { count: "exact" });
  if (filters.statut) query = query.eq("status", filters.statut);
  if (filters.q) {
    query = query.or(
      `reference.ilike.%${filters.q}%,customer_reference.ilike.%${filters.q}%,vehicle_reference.ilike.%${filters.q}%`,
    );
  }
  const from = (filters.page - 1) * SALES_PAGE_SIZE;
  const { data, count } = await query
    .order("sale_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, from + SALES_PAGE_SIZE - 1)
    .returns<SaleRow[]>();
  return { rows: data ?? [], total: count ?? 0 };
}

export type SalePayment = {
  id: string;
  reference: string;
  amount_minor: number;
  currency_code: string;
  converted_amount_minor: number | null;
  method: PaymentMethod;
  status: PaymentStatus;
  paid_at: string;
  refunds: { amount_minor: number }[];
};

export type SaleDetail = SaleRow & {
  reservation_id: string | null;
  import_id: string | null;
  brokerage_request_id: string | null;
  responsible_id: string | null;
  finalized_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  notes: string | null;
  responsible: string | null;
  origins: { reservation: string | null; import: string | null; brokerage: string | null };
  payments: SalePayment[];
  invoice: { id: string; number: string } | null;
};

const PAYMENT =
  "id, reference, amount_minor, currency_code, converted_amount_minor, method, status, paid_at, refunds(amount_minor)";

/** Détail d'une vente ; `staff` : responsable, origines et facture. */
export async function getSale(
  id: string,
  options: { staff?: boolean } = {},
): Promise<SaleDetail | null> {
  const supabase = await createSupabaseServerClient();
  const { data: row } = await supabase
    .from("sales_overview")
    .select(
      `${ROW}, reservation_id, import_id, brokerage_request_id, responsible_id, finalized_at, cancelled_at, cancel_reason, notes`,
    )
    .eq("id", id)
    .maybeSingle<Omit<SaleDetail, "responsible" | "origins" | "payments" | "invoice">>();
  if (!row) return null;

  const ref = async (
    table: "reservations" | "imports" | "brokerage_requests",
    key: string | null,
  ) => {
    if (!key || !options.staff) return null;
    const { data } = await supabase
      .from(table)
      .select("reference")
      .eq("id", key)
      .maybeSingle<{ reference: string }>();
    return data?.reference ?? null;
  };

  const [payments, invoice, responsible, reservation, imp, brokerage] = await Promise.all([
    supabase
      .from("payments")
      .select(PAYMENT)
      .eq("sale_id", id)
      .order("paid_at", { ascending: false })
      .returns<SalePayment[]>(),
    supabase
      .from("commercial_documents")
      .select("id, number")
      .eq("sale_id", id)
      .maybeSingle<{ id: string; number: string }>(),
    options.staff && row.responsible_id
      ? supabase
          .from("profiles")
          .select("full_name")
          .eq("id", row.responsible_id)
          .maybeSingle<{ full_name: string | null }>()
      : Promise.resolve({ data: null }),
    ref("reservations", row.reservation_id),
    ref("imports", row.import_id),
    ref("brokerage_requests", row.brokerage_request_id),
  ]);

  return {
    ...row,
    responsible: responsible.data?.full_name ?? null,
    origins: { reservation, import: imp, brokerage },
    payments: payments.data ?? [],
    invoice: invoice.data ?? null,
  };
}

/** Achats du client connecté (FA-200), hors ventes annulées. */
export async function listMySales(): Promise<SaleRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("sales_overview")
    .select(ROW)
    .neq("status", "cancelled")
    .order("sale_date", { ascending: false })
    .returns<SaleRow[]>();
  return data ?? [];
}

export type StaffMember = { id: string; full_name: string | null; role: string };

/** Responsables possibles d'une vente : personnel actif. */
export async function listSaleResponsibles(): Promise<StaffMember[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, role")
    .eq("is_active", true)
    .in("role", ["super_admin", "sales", "accountant", "manager"])
    .order("full_name")
    .returns<StaffMember[]>();
  return data ?? [];
}

export type BillingSettings = {
  legalName: string | null;
  legalForm: string | null;
  ninea: string | null;
  rccm: string | null;
  address: string | null;
  invoiceTaxMention: string | null;
  requireFullPayment: boolean;
};

/** Paramètres de facturation (lecture : personnel ; modification : Super administrateur). */
export async function getBillingSettings(): Promise<BillingSettings> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("business_settings")
    .select(
      "legal_name, legal_form, ninea, rccm, address, invoice_tax_mention, sale_requires_full_payment",
    )
    .maybeSingle<{
      legal_name: string | null;
      legal_form: string | null;
      ninea: string | null;
      rccm: string | null;
      address: string | null;
      invoice_tax_mention: string | null;
      sale_requires_full_payment: boolean;
    }>();
  return {
    legalName: data?.legal_name ?? null,
    legalForm: data?.legal_form ?? null,
    ninea: data?.ninea ?? null,
    rccm: data?.rccm ?? null,
    address: data?.address ?? null,
    invoiceTaxMention: data?.invoice_tax_mention ?? null,
    requireFullPayment: data?.sale_requires_full_payment ?? true,
  };
}

type RateRow = { rate: string; base_currency: string; quote_currency: string } | null;

const decimalsOf = (code: string) =>
  PURCHASE_CURRENCIES[code as keyof typeof PURCHASE_CURRENCIES]?.decimals ?? 2;

/**
 * FA-123 : coûts d'une vente pour la marge (rôles ayant les coûts en lecture ; la RLS de
 * vehicle_private, import_financials, import_expenses et expenses le garantit aussi) :
 * dossier d'importation d'origine, sinon prix d'achat de la fiche véhicule ; dépenses
 * rattachées au véhicule.
 */
export async function getSaleCosts(sale: {
  vehicle_id: string;
  import_id: string | null;
  currency_code: string;
}): Promise<SaleCost[]> {
  const supabase = await createSupabaseServerClient();
  const costs: SaleCost[] = [];

  if (sale.import_id) {
    const [{ data: fin }, { data: expenses }] = await Promise.all([
      supabase
        .from("import_financials")
        .select(
          "reference_currency, purchase_price_minor, purchase_currency_code, purchase_converted_minor",
        )
        .eq("import_id", sale.import_id)
        .maybeSingle<{
          reference_currency: string;
          purchase_price_minor: number | null;
          purchase_currency_code: string | null;
          purchase_converted_minor: number | null;
        }>(),
      supabase
        .from("import_expenses")
        .select("category, amount_minor, currency_code, converted_amount_minor")
        .eq("import_id", sale.import_id)
        .returns<
          {
            category: ExpenseCategory;
            amount_minor: number;
            currency_code: string;
            converted_amount_minor: number | null;
          }[]
        >(),
    ]);
    if (fin) {
      const summary = computeImportCosts({
        referenceCurrency: fin.reference_currency,
        purchase: {
          amountMinor: fin.purchase_price_minor,
          currency: fin.purchase_currency_code,
          convertedMinor: fin.purchase_converted_minor,
        },
        expenses: (expenses ?? []).map((e) => ({
          category: e.category,
          amountMinor: e.amount_minor,
          currency: e.currency_code,
          convertedMinor: e.converted_amount_minor,
        })),
        proposedMinor: null,
      });
      if (summary.purchaseMinor !== null || summary.expensesMinor > 0n) {
        costs.push({
          kind: "import",
          label: "Coût de revient du dossier d'importation",
          amountMinor: summary.totalMinor,
          currency: fin.reference_currency,
          complete: summary.complete,
        });
      }
    }
  } else {
    const { data: priv } = await supabase
      .from("vehicle_private")
      .select(
        "purchase_price_minor, purchase_currency_code, rate:exchange_rates(rate, base_currency, quote_currency)",
      )
      .eq("vehicle_id", sale.vehicle_id)
      .maybeSingle<{
        purchase_price_minor: number | null;
        purchase_currency_code: string | null;
        rate: RateRow;
      }>();
    if (priv?.purchase_price_minor && priv.purchase_currency_code) {
      const from = priv.purchase_currency_code;
      let amount: bigint | null = BigInt(priv.purchase_price_minor);
      let currency = from;
      if (from !== sale.currency_code && priv.rate) {
        const direct =
          priv.rate.base_currency === from && priv.rate.quote_currency === sale.currency_code;
        const inverse =
          priv.rate.quote_currency === from && priv.rate.base_currency === sale.currency_code;
        if (direct || inverse) {
          amount = convertWithRate(
            amount,
            String(priv.rate.rate),
            decimalsOf(from),
            decimalsOf(sale.currency_code),
            inverse,
          );
          currency = sale.currency_code;
        }
      }
      if (amount !== null) {
        costs.push({
          kind: "purchase",
          label: "Prix d'achat du véhicule",
          amountMinor: amount,
          currency,
        });
      }
    }
  }

  const { data: vehicleExpenses } = await supabase
    .from("expenses")
    .select(
      "category, amount_minor, currency_code, converted_amount_minor, converted_currency_code",
    )
    .eq("vehicle_id", sale.vehicle_id)
    .is("cancelled_at", null)
    .returns<
      {
        category: string;
        amount_minor: number;
        currency_code: string;
        converted_amount_minor: number | null;
        converted_currency_code: string | null;
      }[]
    >();
  for (const e of vehicleExpenses ?? []) {
    const converted = e.converted_currency_code === sale.currency_code && e.converted_amount_minor;
    costs.push({
      kind: "expense",
      label: e.category,
      amountMinor: converted ? e.converted_amount_minor! : e.amount_minor,
      currency: converted ? sale.currency_code : e.currency_code,
    });
  }
  return costs;
}
