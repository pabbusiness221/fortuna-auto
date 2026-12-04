import Image from "next/image";

import { Card } from "@/components/ui/card";
import type { CommercialStatus } from "@/features/vehicles/status";
import type { CurrencyFormat } from "@/utils/money";

import { CommercialStatusBadge } from "./commercial-status-badge";
import { Price } from "./price";

/**
 * Carte véhicule du catalogue (maquette Sprint 1, branchée sur `vehicles_public` au Sprint 5, FA-068).
 * Ne reçoit que des champs publics.
 */
export interface VehicleCardData {
  reference: string;
  brand: string;
  model: string;
  version?: string;
  year: number;
  condition: "new" | "used";
  mileageKm?: number;
  fuel: string;
  transmission: string;
  priceMinor: bigint | number;
  currency: CurrencyFormat;
  commercialStatus: CommercialStatus;
  coverImageUrl?: string;
}

const kmFormatter = new Intl.NumberFormat("fr-SN");

export function VehicleCard({ vehicle }: { vehicle: VehicleCardData }) {
  const title = `${vehicle.brand} ${vehicle.model}`;
  const specs = [
    String(vehicle.year),
    vehicle.condition === "new" ? "Neuf" : "Occasion",
    vehicle.mileageKm !== undefined ? `${kmFormatter.format(vehicle.mileageKm)} km` : null,
    vehicle.fuel,
    vehicle.transmission,
  ].filter(Boolean);

  return (
    <Card className="group gap-0 overflow-hidden rounded-xl border-black/5 py-0 shadow-sm transition-shadow hover:shadow-lg">
      <div className="bg-brand-black relative aspect-4/3 overflow-hidden">
        <Image
          src={vehicle.coverImageUrl ?? "/images/vehicule-placeholder.svg"}
          alt={title}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
        <CommercialStatusBadge
          status={vehicle.commercialStatus}
          className="absolute top-3 left-3"
        />
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <h3 className="font-display text-brand-black text-lg leading-tight font-bold">{title}</h3>
          {vehicle.version && <p className="text-brand-gray-dark/70 text-sm">{vehicle.version}</p>}
          <p className="text-brand-gray-dark/60 mt-1 text-xs">Réf. {vehicle.reference}</p>
        </div>
        <p className="text-brand-gray-dark/80 text-sm">{specs.join(" · ")}</p>
        <div className="mt-auto border-t border-black/5 pt-4">
          <Price
            amountMinor={vehicle.priceMinor}
            currency={vehicle.currency}
            className="text-brand-black"
          />
        </div>
      </div>
    </Card>
  );
}
