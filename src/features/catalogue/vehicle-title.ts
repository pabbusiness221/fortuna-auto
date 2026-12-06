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
 * la version est retirée en entier (jamais coupée au milieu, FA-220), puis la ville.
 */
export function vehicleSeoTitle(
  v: Omit<VehicleUrlParts, "reference"> & { condition: "new" | "used" },
  city: string | null,
): string {
  const condition = v.condition === "new" ? "neuf" : "d'occasion";
  const build = (withVersion: boolean, withCity: boolean) =>
    [
      v.brand_name,
      v.model_name,
      withVersion && v.version?.trim(),
      v.year,
      condition,
      "à vendre",
      withCity && city && `à ${city}`,
    ]
      .filter(Boolean)
      .join(" ");

  const candidates = [build(true, true), build(false, true), build(false, false)];
  return candidates.find((title) => title.length <= VEHICLE_TITLE_MAX) ?? build(false, false);
}
