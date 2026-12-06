import type { VehicleUrlParts } from "./vehicle-url";

/** Nom complet d'un véhicule : marque, modèle, version et année. */
export function vehicleDisplayName(v: Omit<VehicleUrlParts, "reference">): string {
  return [v.brand_name, v.model_name, v.version, v.year].filter(Boolean).join(" ");
}
