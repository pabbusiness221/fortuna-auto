import type { VehicleCardData } from "@/components/vehicles/vehicle-card";
import { vehicleImageUrl } from "@/features/vehicles/images";
import { fuelLabels, transmissionLabels } from "@/features/vehicles/status";

import type { PublicVehicleSummary } from "./queries";
import { vehiclePath } from "./vehicle-url";

/** Données d'une carte du catalogue (FA-068), à partir d'une ligne de `vehicles_public`. */
export function toVehicleCard(v: PublicVehicleSummary): { data: VehicleCardData; href: string } {
  return {
    href: vehiclePath(v),
    data: {
      reference: v.reference,
      brand: v.brand_name,
      model: v.model_name,
      version: v.version ?? undefined,
      year: v.year,
      condition: v.condition,
      mileageKm: v.mileage_km ?? undefined,
      fuel: fuelLabels[v.fuel],
      transmission: transmissionLabels[v.transmission],
      priceMinor: v.price_minor,
      currency: { code: v.currency_code, decimals: v.currency_decimals },
      commercialStatus: v.commercial_status,
      coverImageUrl: vehicleImageUrl(v.cover_image_path),
      coverImageAlt: v.cover_image_alt ?? undefined,
    },
  };
}
