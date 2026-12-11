import { ArrowRight, Car, Tag } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { Card } from "@/components/ui/card";
import { Price } from "@/components/vehicles/price";
import { partImageUrl } from "@/features/parts/images";
import { partConditionLabels } from "@/features/parts/labels";
import type { PublicPartSummary } from "@/features/parts/public-queries";
import { partPath } from "@/features/parts/url";

import { PartAvailabilityBadge } from "./part-availability-badge";

/** Carte d'une pièce du catalogue (FA-255) : uniquement des champs publics. */
export function PartCard({ part, eager = false }: { part: PublicPartSummary; eager?: boolean }) {
  const compatibility = part.compatible_brand_name ?? "Toutes marques";
  return (
    <Card className="group hover:shadow-gold relative w-full gap-0 overflow-hidden rounded-xl py-0 shadow-none transition-[box-shadow,translate] duration-300 hover:-translate-y-1 motion-reduce:hover:translate-y-0">
      <div className="bg-muted relative aspect-4/3 overflow-hidden">
        <Image
          src={partImageUrl(part.cover_image_path)}
          alt={part.cover_image_alt ?? part.name}
          fill
          loading={eager ? "eager" : "lazy"}
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 300px"
          className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06] motion-reduce:group-hover:scale-100"
        />
        <span className="bg-background/95 text-foreground absolute top-3 left-3 rounded-full px-3 py-1 text-xs font-semibold tracking-wide uppercase">
          {partConditionLabels[part.condition]}
        </span>
        <PartAvailabilityBadge
          availability={part.availability}
          className="absolute top-3 right-3"
        />
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <h3 className="font-display text-foreground text-lg leading-tight font-semibold">
            <Link
              href={partPath(part)}
              className="after:focus-visible:ring-brand-gold after:absolute after:inset-0 focus-visible:outline-none after:focus-visible:rounded-xl after:focus-visible:ring-3"
            >
              {part.name}
            </Link>
          </h3>
          <p className="text-muted-foreground mt-1 text-xs">Réf. {part.reference}</p>
        </div>
        <dl className="grid gap-1.5 text-sm">
          <div className="flex items-center gap-2">
            <Car aria-hidden className="text-brand-gold-deep size-4 shrink-0" />
            <dt className="sr-only">Compatibilité</dt>
            <dd className="truncate">
              {compatibility}
              {part.compatibility ? ` · ${part.compatibility}` : ""}
            </dd>
          </div>
          {part.category_name ? (
            <div className="flex items-center gap-2">
              <Tag aria-hidden className="text-brand-gold-deep size-4 shrink-0" />
              <dt className="sr-only">Catégorie</dt>
              <dd>{part.category_name}</dd>
            </div>
          ) : null}
        </dl>
        <div className="mt-auto flex flex-col gap-3">
          {part.price_minor === null ? (
            <p className="font-display text-foreground text-lg font-bold">Prix sur demande</p>
          ) : (
            <Price
              amountMinor={part.price_minor}
              currency={{ code: part.currency_code, decimals: part.currency_decimals }}
              className="text-foreground text-xl"
            />
          )}
          <span
            aria-hidden
            className="bg-primary text-primary-foreground group-hover:bg-primary/85 inline-flex items-center justify-center gap-2 rounded-md py-2.5 text-sm font-semibold transition-colors"
          >
            Voir la pièce{" "}
            <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1 motion-reduce:group-hover:translate-x-0" />
          </span>
        </div>
      </div>
      <span
        aria-hidden
        className="bg-brand-gold absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 transition-transform duration-500 group-hover:scale-x-100 motion-reduce:transition-none"
      />
    </Card>
  );
}
