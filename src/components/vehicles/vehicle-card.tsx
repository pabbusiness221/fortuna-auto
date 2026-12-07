import { ArrowRight, Calendar, Fuel, Gauge, Settings2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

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
  coverImageAlt?: string;
}

const kmFormatter = new Intl.NumberFormat("fr-SN");

interface VehicleCardProps {
  vehicle: VehicleCardData;
  /** Adresse de la fiche (FA-146) : toute la carte devient cliquable. */
  href?: string;
  /** Carte visible au chargement : photo non différée, en priorité normale (FA-149, FA-218). */
  eager?: boolean;
}

export function VehicleCard({ vehicle, href, eager = false }: VehicleCardProps) {
  const title = `${vehicle.brand} ${vehicle.model}`;
  // Caractéristiques en deux colonnes, chacune avec son icône dorée (FA-235).
  const specs = [
    { icon: Calendar, label: "Année", value: String(vehicle.year) },
    vehicle.mileageKm !== undefined
      ? { icon: Gauge, label: "Kilométrage", value: `${kmFormatter.format(vehicle.mileageKm)} km` }
      : null,
    { icon: Fuel, label: "Carburant", value: vehicle.fuel },
    { icon: Settings2, label: "Boîte de vitesses", value: vehicle.transmission },
  ].filter((spec) => spec !== null);

  return (
    <Card className="group hover:shadow-gold relative w-full gap-0 overflow-hidden rounded-xl py-0 shadow-none transition-[box-shadow,translate] duration-300 hover:-translate-y-1 motion-reduce:hover:translate-y-0">
      <div className="bg-muted relative aspect-4/3 overflow-hidden">
        <Image
          src={vehicle.coverImageUrl ?? "/images/vehicule-placeholder.svg"}
          alt={vehicle.coverImageAlt ?? title}
          fill
          loading={eager ? "eager" : "lazy"}
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px"
          className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06] motion-reduce:group-hover:scale-100"
        />
        <span className="bg-background/95 text-foreground absolute top-3 left-3 rounded-full px-3 py-1 text-xs font-semibold tracking-wide uppercase">
          {vehicle.condition === "new" ? "Neuf" : "Occasion"}
        </span>
        <CommercialStatusBadge
          status={vehicle.commercialStatus}
          className="absolute top-3 right-3"
        />
      </div>
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div>
          <h3 className="font-display text-foreground text-xl leading-tight font-semibold">
            {href ? (
              // Lien étiré sur toute la carte : une seule cible, un seul intitulé lu.
              <Link
                href={href}
                className="after:focus-visible:ring-brand-gold after:absolute after:inset-0 focus-visible:outline-none after:focus-visible:rounded-xl after:focus-visible:ring-3"
              >
                {title}
              </Link>
            ) : (
              title
            )}
          </h3>
          {vehicle.version && <p className="text-muted-foreground text-sm">{vehicle.version}</p>}
          <p className="text-muted-foreground mt-1 text-xs">Réf. {vehicle.reference}</p>
        </div>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          {specs.map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-center gap-2">
              <Icon aria-hidden className="text-brand-gold-deep size-4 shrink-0" />
              <dt className="sr-only">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-auto flex flex-col gap-3">
          <Price
            amountMinor={vehicle.priceMinor}
            currency={vehicle.currency}
            className="text-foreground text-2xl"
          />
          {href ? (
            // Repère visuel seulement : toute la carte est déjà le lien vers la fiche.
            <span
              aria-hidden
              className="bg-primary text-primary-foreground group-hover:bg-primary/85 inline-flex items-center justify-center gap-2 rounded-md py-2.5 text-sm font-semibold transition-colors"
            >
              Voir le véhicule{" "}
              <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1 motion-reduce:group-hover:translate-x-0" />
            </span>
          ) : null}
        </div>
      </div>
      {/* Filet doré qui se déploie au survol (repris du design précédent). */}
      <span
        aria-hidden
        className="bg-brand-gold absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 transition-transform duration-500 group-hover:scale-x-100 motion-reduce:transition-none"
      />
    </Card>
  );
}
