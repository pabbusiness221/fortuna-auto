import { slugify } from "@/utils/slug";

/**
 * URL propre d'une fiche véhicule (FA-146) : marque, modèle, version, année et référence.
 * Exemple : /vehicules/toyota-hilux-double-cabine-2-8-d-4d-2022-veh-2026-00004
 * Seule la référence (en fin d'adresse) identifie le véhicule : si le titre change, l'ancienne
 * adresse reste valable et redirige vers la nouvelle.
 */

const REFERENCE_AT_END = /(?:^|-)(veh-\d{4}-\d{5})$/;

export interface VehicleUrlParts {
  reference: string;
  brand_name: string;
  model_name: string;
  version: string | null;
  year: number;
}

export function vehicleSlug(v: VehicleUrlParts): string {
  const title = slugify([v.brand_name, v.model_name, v.version, String(v.year)].join(" "));
  return `${title}-${v.reference.toLowerCase()}`;
}

export function vehiclePath(v: VehicleUrlParts): string {
  return `/vehicules/${vehicleSlug(v)}`;
}

/** Référence (« VEH-2026-00004 ») contenue dans une adresse, ou `null`. */
export function referenceFromSlug(slug: string): string | null {
  const match = REFERENCE_AT_END.exec(slug.toLowerCase());
  return match ? match[1]!.toUpperCase() : null;
}
