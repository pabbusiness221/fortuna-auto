import "server-only";

import { computeSaleMargin } from "@/features/sales/margin";
import { getSaleCosts } from "@/features/sales/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import {
  aggregateMargins,
  parseFigures,
  type DashboardFigures,
  type MarginTotals,
} from "./figures";
import type { Period } from "./period";

/**
 * Lecture des indicateurs (FA-125 à FA-131). `dashboard_figures` s'exécute avec les droits de
 * l'utilisateur : la RLS filtre chaque comptage, la page n'affiche en plus que les blocs
 * autorisés par la matrice.
 */
export async function getDashboardFigures(period: Period): Promise<DashboardFigures | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("dashboard_figures", {
    period_from: period.from,
    period_to: period.to,
  });
  if (error) return null;
  return parseFigures(data);
}

/** Au-delà, les marges ne sont pas calculées sur le tableau de bord (voir la fiche de chaque vente). */
export const MARGIN_SALES_LIMIT = 200;

export interface MarginReport {
  totals: MarginTotals[];
  /** Vrai si la période compte plus de ventes finalisées que la limite de calcul. */
  truncated: boolean;
}

/**
 * Marges estimées des ventes finalisées sur la période (FA-130), réservées aux rôles qui
 * lisent les coûts : le même calcul que la fiche vente (coût d'importation ou prix d'achat
 * converti au taux figé, plus les dépenses rattachées au véhicule).
 */
export async function getMarginReport(period: Period): Promise<MarginReport> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("sales")
    .select("id, vehicle_id, import_id, currency_code, sale_price_minor")
    .eq("status", "finalized")
    .gte("sale_date", period.from)
    .lte("sale_date", period.to)
    .order("sale_date", { ascending: false })
    .limit(MARGIN_SALES_LIMIT + 1)
    .returns<
      {
        id: string;
        vehicle_id: string;
        import_id: string | null;
        currency_code: string;
        sale_price_minor: number | string;
      }[]
    >();
  const rows = data ?? [];
  const sales = rows.slice(0, MARGIN_SALES_LIMIT);
  const margins = await Promise.all(
    sales.map(async (s) => {
      const priceMinor = BigInt(s.sale_price_minor);
      const costs = await getSaleCosts(s);
      return {
        currency: s.currency_code,
        priceMinor,
        margin: computeSaleMargin({ priceMinor, currency: s.currency_code }, costs),
      };
    }),
  );
  return { totals: aggregateMargins(margins), truncated: rows.length > MARGIN_SALES_LIMIT };
}
