import { Calendar, Fuel, Gauge, Settings2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { formatNumber } from "@/utils/number";

import type { VehicleCardData } from "./vehicle-card";

/**
 * Caractéristiques d'un véhicule, chacune avec son pictogramme.
 * - `compact` : à la suite, sous une carte du catalogue ;
 * - `sheet` : chaque donnée nommée, à côté d'une grande photo ; deux par ligne sur téléphone.
 */
export function VehicleSpecs({
  vehicle,
  layout = "compact",
}: {
  vehicle: VehicleCardData;
  layout?: "compact" | "sheet";
}) {
  const sheet = layout === "sheet";
  const specs = [
    { icon: Calendar, label: "Année", value: String(vehicle.year) },
    vehicle.mileageKm !== undefined
      ? {
          icon: Gauge,
          label: "Kilométrage",
          value: `${formatNumber(vehicle.mileageKm)} km`,
        }
      : null,
    { icon: Fuel, label: "Carburant", value: vehicle.fuel },
    { icon: Settings2, label: "Boîte de vitesses", value: vehicle.transmission },
  ].filter((spec) => spec !== null);

  return (
    <dl
      className={cn(
        sheet
          ? "grid grid-cols-2 gap-x-4 gap-y-5 sm:block sm:divide-y"
          : "flex flex-wrap gap-x-4 gap-y-1.5 text-sm",
      )}
    >
      {specs.map(({ icon: Icon, label, value }) => (
        <div
          key={label}
          className={cn(
            sheet
              ? "grid grid-cols-[auto_1fr] items-center gap-x-3 sm:flex sm:py-3"
              : "flex items-center gap-1.5",
          )}
        >
          <Icon
            aria-hidden
            className={cn(
              "text-brand-gold-deep shrink-0",
              sheet ? "size-6 max-sm:row-span-2 sm:size-5" : "size-4",
            )}
          />
          <dt className={cn(sheet ? "text-muted-foreground max-sm:text-sm" : "sr-only")}>
            {label}
          </dt>
          <dd
            className={cn(
              "whitespace-nowrap",
              sheet && "text-lg leading-tight font-semibold sm:ml-auto",
            )}
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
