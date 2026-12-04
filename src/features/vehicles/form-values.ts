import type { VehiclePrivateRow, VehicleRow } from "@/features/vehicles/queries";
import type { VehicleFormInput, VehiclePrivateInput } from "@/schemas/vehicle";
import { PURCHASE_CURRENCIES, SALE_CURRENCIES, minorToDecimalString } from "@/utils/money";

/** Valeurs initiales du formulaire : tout est texte, montants en décimal exact. */
export const EMPTY_VEHICLE_FORM: VehicleFormInput = {
  brandId: "",
  modelId: "",
  version: "",
  year: "",
  condition: "used",
  categoryId: "",
  mileageKm: "",
  fuel: "petrol",
  transmission: "automatic",
  engineDisplacementCc: "",
  powerHp: "",
  color: "",
  seats: "",
  doors: "",
  originCountry: "",
  price: "",
  currency: "XOF",
  depositOverride: "",
  description: "",
  videoUrl: "",
};

const text = (v: number | string | null) => (v === null ? "" : String(v));

export function vehicleToFormValues(v: VehicleRow): VehicleFormInput {
  const decimals = SALE_CURRENCIES[v.currency_code].decimals;
  return {
    brandId: v.brand_id,
    modelId: v.model_id,
    version: text(v.version),
    year: String(v.year),
    condition: v.condition,
    categoryId: text(v.category_id),
    mileageKm: text(v.mileage_km),
    fuel: v.fuel,
    transmission: v.transmission,
    engineDisplacementCc: text(v.engine_displacement_cc),
    powerHp: text(v.power_hp),
    color: text(v.color),
    seats: text(v.seats),
    doors: text(v.doors),
    originCountry: text(v.origin_country),
    price: minorToDecimalString(v.price_minor, decimals),
    currency: v.currency_code,
    depositOverride:
      v.deposit_override_minor === null
        ? ""
        : minorToDecimalString(v.deposit_override_minor, decimals),
    description: text(v.description),
    videoUrl: text(v.video_url),
  };
}

export function privateToFormValues(p: VehiclePrivateRow): VehiclePrivateInput {
  const currency = p.purchase_currency_code as keyof typeof PURCHASE_CURRENCIES | null;
  return {
    commercialOrigin: p.commercial_origin,
    internalNotes: text(p.internal_notes),
    supplierName: text(p.supplier_name),
    purchaseCurrency: currency ?? "",
    purchasePrice:
      currency && p.purchase_price_minor !== null
        ? minorToDecimalString(p.purchase_price_minor, PURCHASE_CURRENCIES[currency].decimals)
        : "",
  };
}
