import type { SaleMargin } from "@/features/sales/margin";

import { monthsOf } from "./period";

/**
 * Indicateurs du tableau de bord (section 5), lus depuis `dashboard_figures`. Les montants
 * arrivent en texte et deviennent des `bigint` : jamais de flottant. Chaque liste de montants
 * a une entrée par devise, jamais une somme de devises différentes.
 */

export interface CurrencyAmount {
  currency: string;
  amountMinor: bigint;
}

export interface DashboardFigures {
  stock: {
    total: number;
    inImport: number;
    available: number;
    reserved: number;
    sold: number;
    unavailable: number;
    published: number;
  };
  importsInProgress: number;
  brokerageOpen: number;
  reservations: { pending: number; confirmed: number; created: number };
  newCustomers: number;
  sales: { finalized: number; drafts: number };
  revenue: CurrencyAmount[];
  monthlyRevenue: { month: string; currency: string; amountMinor: bigint; count: number }[];
  deposits: CurrencyAmount[];
  pendingPayments: { count: number; amounts: CurrencyAmount[] };
  expenses: CurrencyAmount[];
  importExpenses: CurrencyAmount[];
}

const int = (v: unknown): number => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : 0;
};

const minor = (v: unknown): bigint =>
  typeof v === "string" && /^-?\d+$/.test(v)
    ? BigInt(v)
    : typeof v === "number" && Number.isSafeInteger(v)
      ? BigInt(v)
      : 0n;

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(obj) : []);

const amounts = (v: unknown): CurrencyAmount[] =>
  list(v)
    .filter((r) => typeof r.currency === "string")
    .map((r) => ({ currency: r.currency as string, amountMinor: minor(r.amount) }));

/** Lecture défensive : une clé absente vaut zéro (ou une liste vide), jamais une erreur. */
export function parseFigures(raw: unknown): DashboardFigures {
  const r = obj(raw);
  const stock = obj(r.stock);
  const reservations = obj(r.reservations);
  const sales = obj(r.sales);
  const pending = obj(r.pending_payments);
  return {
    stock: {
      total: int(stock.total),
      inImport: int(stock.in_import),
      available: int(stock.available),
      reserved: int(stock.reserved),
      sold: int(stock.sold),
      unavailable: int(stock.unavailable),
      published: int(stock.published),
    },
    importsInProgress: int(r.imports_in_progress),
    brokerageOpen: int(r.brokerage_open),
    reservations: {
      pending: int(reservations.pending),
      confirmed: int(reservations.confirmed),
      created: int(reservations.created),
    },
    newCustomers: int(r.new_customers),
    sales: { finalized: int(sales.finalized), drafts: int(sales.drafts) },
    revenue: amounts(r.revenue),
    monthlyRevenue: list(r.monthly_revenue)
      .filter((m) => typeof m.month === "string" && typeof m.currency === "string")
      .map((m) => ({
        month: m.month as string,
        currency: m.currency as string,
        amountMinor: minor(m.amount),
        count: int(m.count),
      })),
    deposits: amounts(r.deposits),
    pendingPayments: { count: int(pending.count), amounts: amounts(pending.amounts) },
    expenses: amounts(r.expenses),
    importExpenses: amounts(r.import_expenses),
  };
}

export interface MonthlySeries {
  currency: string;
  points: { month: string; amountMinor: bigint; count: number }[];
  maxMinor: bigint;
}

/** Une série par devise, chaque mois de la période présent (zéro si aucune vente). */
export function monthlySeries(
  rows: DashboardFigures["monthlyRevenue"],
  from: string,
  to: string,
): MonthlySeries[] {
  const months = monthsOf(from, to);
  const currencies = [...new Set(rows.map((r) => r.currency))].sort();
  return currencies.map((currency) => {
    const points = months.map((month) => {
      const row = rows.find((r) => r.currency === currency && r.month === month);
      return { month, amountMinor: row?.amountMinor ?? 0n, count: row?.count ?? 0 };
    });
    const maxMinor = points.reduce((m, p) => (p.amountMinor > m ? p.amountMinor : m), 0n);
    return { currency, points, maxMinor };
  });
}

/** Part d'une barre en pourcentage entier (0 à 100), calculée sans flottant sur les montants. */
export function barPercent(value: bigint, max: bigint): number {
  if (max <= 0n || value <= 0n) return 0;
  return Number((value * 100n) / max);
}

export interface MarginTotals {
  currency: string;
  /** Ventes dont la marge est complète : seules elles entrent dans les totaux. */
  counted: number;
  incomplete: number;
  revenueMinor: bigint;
  costMinor: bigint;
  marginMinor: bigint;
  marginRateBp: number | null;
}

/**
 * Marges commerciales estimées (FA-130) par devise de vente. Une vente à marge incomplète
 * (coût d'achat inconnu ou non convertible) est comptée à part, jamais additionnée.
 */
export function aggregateMargins(
  sales: readonly { currency: string; priceMinor: bigint; margin: SaleMargin }[],
): MarginTotals[] {
  const byCurrency = new Map<string, MarginTotals>();
  for (const s of sales) {
    const t = byCurrency.get(s.currency) ?? {
      currency: s.currency,
      counted: 0,
      incomplete: 0,
      revenueMinor: 0n,
      costMinor: 0n,
      marginMinor: 0n,
      marginRateBp: null,
    };
    if (s.margin.complete) {
      t.counted += 1;
      t.revenueMinor += s.priceMinor;
      t.costMinor += s.margin.costMinor;
      t.marginMinor += s.margin.marginMinor;
    } else {
      t.incomplete += 1;
    }
    byCurrency.set(s.currency, t);
  }
  return [...byCurrency.values()]
    .map((t) => ({
      ...t,
      marginRateBp:
        t.revenueMinor === 0n ? null : Number((t.marginMinor * 10_000n) / t.revenueMinor),
    }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}
