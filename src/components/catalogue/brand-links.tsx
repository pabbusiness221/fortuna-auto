import Link from "next/link";

import { brandPath } from "@/features/catalogue/brands";

/** Liens vers les pages marques (FA-212) : uniquement des marques ayant un véhicule publié. */
export function BrandLinks({
  brands,
  title = "Voitures par marque",
}: {
  brands: { slug: string; name: string }[];
  title?: string;
}) {
  if (brands.length === 0) return null;
  return (
    <nav aria-labelledby="voitures-par-marque" className="mt-10">
      <h2 id="voitures-par-marque" className="text-brand-black text-sm font-bold">
        {title}
      </h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {brands.map((b) => (
          <li key={b.slug}>
            <Link
              href={brandPath(b.slug)}
              className="text-brand-gray-dark hover:border-brand-gold hover:text-brand-black inline-flex rounded-full border border-black/10 bg-white px-3 py-1.5 text-sm"
            >
              {b.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
