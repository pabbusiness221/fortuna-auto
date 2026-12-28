"use client";

import Image from "next/image";
import { useState } from "react";

import { cn } from "@/lib/utils";

/** Galerie photographique de la fiche (section 4.4) : grande photo et vignettes. */
export function VehicleGallery({ images }: { images: { url: string; alt: string }[] }) {
  const [index, setIndex] = useState(0);
  const current = images[index] ?? images[0];
  if (!current) return null;

  return (
    <div className="flex flex-col gap-3">
      <div className="bg-brand-gray-light relative aspect-4/3 overflow-hidden rounded-sm">
        <Image
          key={current.url}
          src={current.url}
          alt={current.alt}
          fill
          sizes="(max-width: 1024px) 100vw, 60vw"
          loading="eager"
          fetchPriority="high"
          className="object-cover"
        />
        {images.length > 1 && (
          <p className="absolute right-3 bottom-3 rounded-full bg-black/60 px-3 py-1 text-xs text-white">
            {index + 1} / {images.length}
          </p>
        )}
      </div>
      {images.length > 1 && (
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {images.map((img, i) => (
            <li key={`${i}-${img.url}`}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Afficher la photo ${i + 1}`}
                aria-current={i === index ? "true" : undefined}
                className={cn(
                  "focus-visible:ring-brand-gold relative block aspect-4/3 w-full overflow-hidden rounded-sm ring-offset-2 focus-visible:ring-2 focus-visible:outline-none",
                  i === index ? "ring-brand-gold ring-2" : "opacity-80 hover:opacity-100",
                )}
              >
                <Image src={img.url} alt="" fill sizes="120px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
