import type { SparePartFormInput } from "@/schemas/spare-part";
import { SALE_CURRENCIES, minorToDecimalString } from "@/utils/money";

import type { SparePartRow } from "./admin-queries";

/** Valeurs du formulaire d'après la fiche : tout est texte, montants en décimal exact. */
export function partToFormValues(p: SparePartRow): SparePartFormInput {
  const decimals = SALE_CURRENCIES[p.currency_code].decimals;
  return {
    name: p.name,
    categoryId: p.category_id ?? "",
    compatibleBrandId: p.compatible_brand_id ?? "",
    compatibility: p.compatibility ?? "",
    manufacturer: p.manufacturer ?? "",
    partNumber: p.part_number ?? "",
    condition: p.condition,
    description: p.description ?? "",
    price: p.price_minor === null ? "" : minorToDecimalString(p.price_minor, decimals),
    currency: p.currency_code,
    stockQuantity: String(p.stock_quantity),
    orderableWhenOutOfStock: p.orderable_when_out_of_stock,
  };
}
