import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";

import { summarizePartsStock, type PartStockRow, type PartsStock } from "./parts-stock";

/** Taille d'une page de lecture : la limite de lignes par réponse de l'API Supabase. */
const PAGE = 1000;

/**
 * Lecture du stock des pièces (FA-277), avec les droits de l'utilisateur (RLS : lecture réservée
 * au personnel). Lue par pages : une seule réponse de l'API est plafonnée à 1 000 lignes.
 * `null` si la base ne répond pas : le bloc affiche alors un message, jamais des zéros inventés.
 */
export async function getPartsStock(): Promise<PartsStock | null> {
  const supabase = await createSupabaseServerClient();

  const parts: PartStockRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("spare_parts")
      .select("stock_quantity, publication_status, orderable_when_out_of_stock")
      .neq("publication_status", "archived")
      .order("id")
      .range(from, from + PAGE - 1)
      .returns<PartStockRow[]>();
    if (error) return null;
    parts.push(...data);
    if (data.length < PAGE) break;
  }

  const reserved: { stock_deducted: number }[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("part_reservations")
      .select("stock_deducted")
      .eq("status", "confirmed")
      .order("id")
      .range(from, from + PAGE - 1)
      .returns<{ stock_deducted: number }[]>();
    if (error) return null;
    reserved.push(...data);
    if (data.length < PAGE) break;
  }

  return summarizePartsStock(parts, reserved);
}
