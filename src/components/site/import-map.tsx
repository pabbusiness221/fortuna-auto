import type { CSSProperties } from "react";
import Image from "next/image";

import { IMPORT_REGIONS } from "@/features/site/content";
import { cn } from "@/lib/utils";

/**
 * Carte du monde vue de Dakar (FA-280). Les terres viennent de `public/images/carte-dakar.svg`,
 * produit par `scripts/carte-dakar.mjs` (projection azimutale équidistante) : la route directe
 * entre une zone et Dakar y est une ligne droite. Les coordonnées ci-dessous sont dans le repère
 * de ce fichier. À poser sur fond noir.
 */
const FRAME = { x: 180, y: 30, width: 820, height: 780 };
const DAKAR = [500, 500] as const;

/** Repère de chaque zone (une grande ville au milieu de la zone) et place de son nom. */
const ZONES: Record<
  (typeof IMPORT_REGIONS)[number],
  { at: readonly [number, number]; label: readonly [number, number]; align: "start" | "end" }
> = {
  Europe: { at: [556, 356], label: [540, 338], align: "end" },
  Asie: { at: [797, 149], label: [818, 128], align: "start" },
  Amérique: { at: [336, 364], label: [322, 404], align: "end" },
  "Émirats arabes unis": { at: [745, 403], label: [768, 432], align: "start" },
};

const percent = ([x, y]: readonly [number, number]) => ({
  left: `${((x - FRAME.x) / FRAME.width) * 100}%`,
  top: `${((y - FRAME.y) / FRAME.height) * 100}%`,
});

export function ImportMap({ className }: { className?: string }) {
  return (
    <div
      role="img"
      aria-label={`Carte du monde centrée sur Dakar, reliée par des lignes droites à nos zones d'importation : ${IMPORT_REGIONS.join(", ")}.`}
      data-reveal
      suppressHydrationWarning
      className={cn("relative aspect-[820/780] w-full select-none", className)}
    >
      <Image
        src="/images/carte-dakar.svg"
        alt=""
        fill
        unoptimized
        loading="lazy"
        className="opacity-45"
      />
      <svg
        viewBox={`${FRAME.x} ${FRAME.y} ${FRAME.width} ${FRAME.height}`}
        className="absolute inset-0 size-full"
        aria-hidden
      >
        {IMPORT_REGIONS.map((region, i) => {
          const [x, y] = ZONES[region].at;
          return (
            <g key={region} style={{ "--step": i } as CSSProperties}>
              <path
                d={`M${x} ${y}L${DAKAR[0]} ${DAKAR[1]}`}
                pathLength={1}
                className="map-route stroke-brand-gold"
                strokeWidth={5}
              />
              <circle
                cx={x}
                cy={y}
                r={9}
                className="fill-brand-black stroke-brand-gold"
                strokeWidth={5}
              />
            </g>
          );
        })}
        <circle cx={DAKAR[0]} cy={DAKAR[1]} r={15} className="fill-brand-gold" />
      </svg>
      {IMPORT_REGIONS.map((region) => {
        const { label, align } = ZONES[region];
        return (
          <span
            key={region}
            style={percent(label)}
            className={cn(
              "bg-brand-black/85 absolute -translate-y-1/2 rounded-sm px-1.5 text-sm font-medium whitespace-nowrap text-white sm:text-lg",
              align === "end" && "-translate-x-full",
            )}
          >
            {region === "Émirats arabes unis" ? "Émirats" : region}
          </span>
        );
      })}
      <span
        style={percent([512, 566])}
        className="font-display absolute -translate-x-1/2 -translate-y-1/2 text-2xl font-semibold text-white sm:text-4xl"
      >
        Dakar
      </span>
    </div>
  );
}
