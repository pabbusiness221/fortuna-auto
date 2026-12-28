import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import type { CommercialStatus } from "@/features/vehicles/status";
import type { CurrencyFormat } from "@/utils/money";

import { CommercialStatusBadge } from "./commercial-status-badge";
import { Price } from "./price";
import { VehicleSpecs } from "./vehicle-specs";

/**
 * Carte véhicule du catalogue (maquette Sprint 1, branchée sur `vehicles_public` au Sprint 5, FA-068).
 * Ne reçoit que des champs publics. FA-280 : ni cadre ni ombre, la photo fait la carte.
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
  coverImageAlt?: string;
}

interface VehicleCardProps {
  vehicle: VehicleCardData;
  /** Adresse de la fiche (FA-146) : toute la carte devient cliquable. */
  href?: string;
  /** Carte visible au chargement : photo non différée, en priorité normale (FA-149, FA-218). */
  eager?: boolean;
}

export function VehicleCard({ vehicle, href, eager = false }: VehicleCardProps) {
  const title = `${vehicle.brand} ${vehicle.model}`;

  return (
    <article className="group relative flex w-full flex-col">
      <div className="bg-muted relative aspect-4/3 overflow-hidden rounded-sm">
        <Image
          src={vehicle.coverImageUrl ?? "/images/vehicule-placeholder.svg"}
          alt={vehicle.coverImageAlt ?? title}
          fill
          loading={eager ? "eager" : "lazy"}
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px"
          className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] motion-reduce:group-hover:scale-100"
        />
        <CommercialStatusBadge
          status={vehicle.commercialStatus}
          className="absolute top-3 left-3"
        />
      </div>
      <div className="flex flex-1 flex-col gap-3 pt-4">
        <div>
          <h3 className="font-display text-foreground text-xl leading-tight font-semibold">
            {href ? (
              // Lien étiré sur toute la carte : une seule cible, un seul intitulé lu.
              <Link
                href={href}
                className="after:focus-visible:ring-brand-gold after:absolute after:inset-0 focus-visible:outline-none after:focus-visible:rounded-sm after:focus-visible:ring-3"
              >
                {title}
              </Link>
            ) : (
              title
            )}
          </h3>
          <p className="text-muted-foreground mt-1 text-sm">
            {vehicle.condition === "new" ? "Neuf" : "Occasion"}
            {vehicle.version ? `, ${vehicle.version}` : ""}
          </p>
        </div>
        <Price
          amountMinor={vehicle.priceMinor}
          currency={vehicle.currency}
          className="text-foreground text-2xl font-semibold"
        />
        <VehicleSpecs vehicle={vehicle} />
        <p className="text-muted-foreground mt-auto flex items-center justify-between gap-4 pt-1 text-sm">
          <span>Réf. {vehicle.reference}</span>
          {href ? (
            // Repère visuel seulement : toute la carte est déjà le lien vers la fiche.
            <span
              aria-hidden
              className="text-foreground decoration-brand-gold inline-flex items-center gap-1.5 font-semibold underline decoration-2 underline-offset-4"
            >
              Voir le véhicule
              <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1 motion-reduce:group-hover:translate-x-0" />
            </span>
          ) : null}
        </p>
      </div>
    </article>
  );
}
