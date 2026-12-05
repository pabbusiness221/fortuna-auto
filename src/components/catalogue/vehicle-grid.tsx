import type * as React from "react";

import { VehicleCard } from "@/components/vehicles/vehicle-card";
import { toVehicleCard } from "@/features/catalogue/card";
import type { PublicVehicleSummary } from "@/features/catalogue/queries";

/** Grille de cartes véhicules (FA-067, FA-068), chaque carte menant à sa fiche (FA-146). */
export function VehicleGrid({
  vehicles,
  eagerFirst = false,
}: {
  vehicles: PublicVehicleSummary[];
  /** La première ligne est visible au chargement : photos prioritaires (FA-149). */
  eagerFirst?: boolean;
}) {
  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {vehicles.map((v, i) => {
        const card = toVehicleCard(v);
        return (
          <li
            key={v.id}
            data-reveal
            suppressHydrationWarning
            style={{ "--step": i % 3 } as React.CSSProperties}
            className="flex"
          >
            <VehicleCard vehicle={card.data} href={card.href} eager={eagerFirst && i < 3} />
          </li>
        );
      })}
    </ul>
  );
}
