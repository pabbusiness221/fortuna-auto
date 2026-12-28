import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { Button } from "@/components/ui/button";

import { CommercialStatusBadge } from "./commercial-status-badge";
import { Price } from "./price";
import type { VehicleCardData } from "./vehicle-card";
import { VehicleSpecs } from "./vehicle-specs";

/**
 * Grande présentation d'un véhicule sur l'accueil (FA-280) : photo jusqu'au bord de l'écran et
 * données à côté. Elle remplace la grille quand il n'y a qu'un ou deux véhicules à montrer, là où
 * une grille de trois colonnes laisserait la page vide.
 */
export function VehicleFeature({
  vehicle,
  href,
  reversed = false,
  eager = false,
}: {
  vehicle: VehicleCardData;
  href: string;
  /** Photo à droite : alterne avec la présentation précédente. */
  reversed?: boolean;
  eager?: boolean;
}) {
  const title = `${vehicle.brand} ${vehicle.model}`;
  return (
    <article className="@container">
      <div
        className={`grid gap-y-6 lg:items-center ${
          reversed ? "lg:grid-cols-[5fr_7fr]" : "lg:grid-cols-[7fr_5fr]"
        }`}
      >
        <Link
          href={href}
          aria-hidden
          tabIndex={-1}
          className={`group bg-muted relative block aspect-4/3 overflow-hidden lg:aspect-[16/11] ${
            reversed ? "lg:order-2" : ""
          }`}
        >
          <Image
            src={vehicle.coverImageUrl ?? "/images/vehicule-placeholder.svg"}
            alt={vehicle.coverImageAlt ?? title}
            fill
            loading={eager ? "eager" : "lazy"}
            sizes="(max-width: 1024px) 100vw, 60vw"
            className="object-cover transition-transform duration-1000 ease-out group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
          />
        </Link>
        {/* Côté extérieur : la marge du conteneur de page, pour finir au même endroit que lui. */}
        <div
          className={`px-gutter w-full ${
            reversed
              ? "lg:pr-14 lg:pl-[calc(max(0rem,(100cqw-80rem)/2)+2rem)]"
              : "lg:pr-[calc(max(0rem,(100cqw-80rem)/2)+2rem)] lg:pl-14"
          }`}
        >
          <CommercialStatusBadge status={vehicle.commercialStatus} />
          <h3 className="font-display mt-4 text-4xl leading-[1.02] font-semibold text-balance xl:text-5xl">
            {title}
          </h3>
          <p className="text-muted-foreground mt-2 text-lg">
            {vehicle.condition === "new" ? "Neuf" : "Occasion"}
            {vehicle.version ? `, ${vehicle.version}` : ""}
          </p>
          <Price
            amountMinor={vehicle.priceMinor}
            currency={vehicle.currency}
            className="mt-6 mb-4 block text-3xl font-semibold"
          />
          <VehicleSpecs vehicle={vehicle} layout="sheet" />
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Button asChild size="lg">
              <Link href={href}>
                Voir le véhicule <ArrowRight aria-hidden />
              </Link>
            </Button>
            <span className="text-muted-foreground text-sm">Réf. {vehicle.reference}</span>
          </div>
        </div>
      </div>
    </article>
  );
}
