import { VehicleFeature } from "@/components/vehicles/vehicle-feature";
import { toVehicleCard } from "@/features/catalogue/card";
import type { PublicVehicleSummary } from "@/features/catalogue/queries";

import { VehicleGrid } from "./vehicle-grid";

/**
 * Véhicules en pleine largeur (FA-280) : en grand jusqu'à deux, en grille au-delà. Une grille de
 * trois colonnes laisserait la page vide quand le catalogue ne compte qu'un ou deux véhicules.
 */
export function VehicleShowcase({
  vehicles,
  layout,
  eagerFirst = false,
}: {
  vehicles: PublicVehicleSummary[];
  layout?: "grid" | "carousel";
  /** Première photo chargée tout de suite, quand elle est visible dès l'ouverture de la page. */
  eagerFirst?: boolean;
}) {
  if (vehicles.length > 2) {
    return (
      <div className="container-page">
        <VehicleGrid vehicles={vehicles} layout={layout} eagerFirst={eagerFirst} />
      </div>
    );
  }
  return (
    <div className="grid gap-16">
      {vehicles.map((v, i) => {
        const card = toVehicleCard(v);
        return (
          <VehicleFeature
            key={v.id}
            vehicle={card.data}
            href={card.href}
            reversed={i % 2 === 1}
            eager={eagerFirst && i === 0}
          />
        );
      })}
    </div>
  );
}
