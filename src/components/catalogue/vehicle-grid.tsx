import { VehicleCard } from "@/components/vehicles/vehicle-card";
import { toVehicleCard } from "@/features/catalogue/card";
import type { PublicVehicleSummary } from "@/features/catalogue/queries";
import { cn } from "@/lib/utils";

/** Grille de cartes véhicules (FA-067, FA-068), chaque carte menant à sa fiche (FA-146). */
export function VehicleGrid({
  vehicles,
  eagerFirst = false,
  layout = "grid",
  besideFilters = false,
}: {
  vehicles: PublicVehicleSummary[];
  /**
   * La première ligne est visible au chargement : ses photos ne sont pas différées (FA-149).
   * Elles restent en priorité normale : seule l'image principale de la page (bannière
   * d'accueil, première photo d'une fiche) est demandée en priorité haute (FA-218).
   */
  eagerFirst?: boolean;
  /**
   * `carousel` (FA-240) : sur mobile, les cartes défilent à l'horizontale (la suivante dépasse
   * pour inviter à faire glisser) au lieu de s'empiler sur plusieurs écrans. Grille dès `sm`.
   */
  layout?: "grid" | "carousel";
  /** Place réduite par le volet des filtres : trois colonnes seulement si la largeur le permet. */
  besideFilters?: boolean;
}) {
  const carousel = layout === "carousel";
  return (
    <ul
      className={cn(
        "grid gap-x-6 gap-y-12 sm:grid-cols-2",
        besideFilters ? vehicles.length > 2 && "xl:grid-cols-3" : "lg:grid-cols-3",
        carousel &&
          "max-sm:-mx-gutter max-sm:px-gutter max-sm:scroll-px-gutter max-sm:flex max-sm:snap-x max-sm:snap-mandatory max-sm:gap-4 max-sm:overflow-x-auto max-sm:pb-2",
      )}
    >
      {vehicles.map((v, i) => {
        const card = toVehicleCard(v);
        return (
          <li
            key={v.id}
            className={cn("flex", carousel && "max-sm:w-[85%] max-sm:shrink-0 max-sm:snap-start")}
          >
            <VehicleCard vehicle={card.data} href={card.href} eager={eagerFirst && i < 3} />
          </li>
        );
      })}
    </ul>
  );
}
