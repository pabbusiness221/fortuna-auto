/**
 * Pièces détachées (FA-255) : disponibilité affichée au public, calculée par la vue
 * `spare_parts_public` à partir du stock (jamais publié tel quel).
 */
export const PART_AVAILABILITIES = ["in_stock", "on_order", "out_of_stock"] as const;
export type PartAvailability = (typeof PART_AVAILABILITIES)[number];

export const partAvailabilityLabels: Record<PartAvailability, string> = {
  in_stock: "En stock",
  on_order: "Sur commande",
  out_of_stock: "Épuisé",
};

/** Disponibilité d'après le stock, comme la vue publique (pour l'administration). */
export function partAvailability(stock: number, orderable: boolean): PartAvailability {
  if (stock > 0) return "in_stock";
  return orderable ? "on_order" : "out_of_stock";
}

export const partConditionLabels = { new: "Neuve", used: "Occasion" } as const;
export type PartCondition = keyof typeof partConditionLabels;
