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

/** Longueur maximale de la description d'une fiche (FA-221). */
export const VEHICLE_DESCRIPTION_MAX = 155;

export interface VehicleDescriptionParts {
  /** Nom complet (marque, modèle, version, année). */
  name: string;
  condition: "new" | "used";
  /** Carburant et boîte, déjà en toutes lettres (« diesel », « manuelle »). */
  fuel: string;
  transmission: string;
  /** Prix déjà formaté avec sa devise. */
  price: string;
  companyName: string;
  city: string | null;
  reference: string;
}

/**
 * Description de référencement d'une fiche, 155 caractères au plus (FA-221). Les éléments sont
 * ajoutés par ordre de priorité, chacun entier ou pas du tout (jamais coupé au milieu d'un mot
 * ou d'un prix) : nom et état, carburant et boîte, prix, « À voir chez {entreprise} à {ville} »,
 * puis la référence s'il reste de la place.
 */
export function vehicleSeoDescription(parts: VehicleDescriptionParts): string {
  const condition = parts.condition === "new" ? "neuve" : "d'occasion";
  const visit = `À voir chez ${parts.companyName}${parts.city ? ` à ${parts.city}` : ""}.`;
  const optional = ["specs", "price", "visit", "reference"] as const;
  type Part = (typeof optional)[number];

  const render = (included: ReadonlySet<Part>) => {
    let lead = `Voiture ${condition} ${parts.name}`;
    if (included.has("specs")) lead += `, ${parts.fuel}, ${parts.transmission}`;
    if (included.has("price")) lead += ` : ${parts.price}`;
    return [
      `${lead}.`,
      included.has("visit") && visit,
      included.has("reference") && `Réf. ${parts.reference}.`,
    ]
      .filter(Boolean)
      .join(" ");
  };

  // Priorité stricte : un élément n'est ajouté que si tous les précédents ont trouvé leur place.
  const included = new Set<Part>();
  for (const part of optional) {
    included.add(part);
    if (render(included).length > VEHICLE_DESCRIPTION_MAX) {
      included.delete(part);
      break;
    }
  }
  return render(included);
}
