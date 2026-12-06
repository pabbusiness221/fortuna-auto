import type { VehicleUrlParts } from "./vehicle-url";

/** Nom complet d'un véhicule : marque, modèle, version et année. */
export function vehicleDisplayName(v: Omit<VehicleUrlParts, "reference">): string {
  return [v.brand_name, v.model_name, v.version, v.year].filter(Boolean).join(" ");
}

/** Longueur visée d'un titre de fiche, avant le suffixe « | FORTUNA AUTO » (FA-211). */
export const VEHICLE_TITLE_MAX = 60;

/**
 * Titre de référencement d'une fiche : « {Marque} {Modèle} {Version} {Année} {neuf|d'occasion}
 * à vendre à {ville} ». La ville n'apparaît que si elle est renseignée. Au-delà de 60 caractères,
 * la version est raccourcie mot par mot, puis retirée, puis la ville est retirée.
 */
export function vehicleSeoTitle(
  v: Omit<VehicleUrlParts, "reference"> & { condition: "new" | "used" },
  city: string | null,
): string {
  const condition = v.condition === "new" ? "neuf" : "d'occasion";
  const build = (version: string | null, withCity: boolean) =>
    [
      v.brand_name,
      v.model_name,
      version,
      v.year,
      condition,
      "à vendre",
      withCity && city && `à ${city}`,
    ]
      .filter(Boolean)
      .join(" ");

  const words = v.version?.trim().split(/\s+/) ?? [];
  for (const withCity of city ? [true, false] : [false]) {
    for (let n = words.length; n >= 0; n--) {
      const title = build(n > 0 ? words.slice(0, n).join(" ") : null, withCity);
      if (title.length <= VEHICLE_TITLE_MAX) return title;
    }
  }
  return build(null, false);
}
