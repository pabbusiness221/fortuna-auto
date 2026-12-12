/**
 * Stock des pièces détachées sur le tableau de bord (FA-277). Calcul pur, testé à part : la
 * lecture est dans `parts-stock-queries.ts`.
 *
 * - Le stock d'une pièce est déjà net des réservations confirmées : il baisse à la confirmation
 *   et remonte à l'annulation (`confirm_part_reservation`). Les unités « réservées » sont celles
 *   des réservations confirmées, pas encore remises au client.
 * - Les pièces archivées sont exclues, comme dans la liste de l'administration.
 */

export interface PartStockRow {
  stock_quantity: number;
  publication_status: string;
  orderable_when_out_of_stock: boolean;
}

export interface PartsStock {
  /** Pièces hors archives (brouillons, publiées, dépubliées). */
  references: number;
  /** Pièces publiées sur le site. */
  published: number;
  /** Unités en stock, toutes pièces hors archives. */
  units: number;
  /** Pièces avec au moins une unité en stock. */
  inStock: number;
  /** Pièces sans stock : « Sur commande » ou « Épuisé ». */
  outOfStock: number;
  onOrder: number;
  soldOut: number;
  /** Unités des réservations confirmées, à remettre au client. */
  reservedUnits: number;
}

const count = (n: unknown): number =>
  typeof n === "number" && Number.isSafeInteger(n) && n > 0 ? n : 0;

export function summarizePartsStock(
  parts: PartStockRow[],
  reservations: { stock_deducted: number }[],
): PartsStock {
  const stock: PartsStock = {
    references: 0,
    published: 0,
    units: 0,
    inStock: 0,
    outOfStock: 0,
    onOrder: 0,
    soldOut: 0,
    reservedUnits: 0,
  };
  for (const p of parts) {
    if (p.publication_status === "archived") continue;
    stock.references += 1;
    if (p.publication_status === "published") stock.published += 1;
    const quantity = count(p.stock_quantity);
    stock.units += quantity;
    if (quantity > 0) stock.inStock += 1;
    else {
      stock.outOfStock += 1;
      if (p.orderable_when_out_of_stock) stock.onOrder += 1;
      else stock.soldOut += 1;
    }
  }
  for (const r of reservations) stock.reservedUnits += count(r.stock_deducted);
  return stock;
}
