import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  PART_AVAILABILITIES_BY_PARAM,
  PART_CONDITIONS,
  PART_SORTS,
} from "@/features/parts/catalogue-filters";
import { partCatalogueHref } from "@/features/parts/catalogue-href";
import { partAvailabilityLabels, partConditionLabels } from "@/features/parts/labels";
import type { PartFacets } from "@/features/parts/public-queries";
import type { PartCatalogueSearch } from "@/schemas/spare-part";

/**
 * Recherche et filtres du catalogue des pièces (FA-278), sur le modèle de ceux des véhicules.
 * Méthode GET : chaque recherche a une adresse partageable et fonctionne sans JavaScript.
 */
export function PartFilters({
  search,
  facets,
}: {
  search: PartCatalogueSearch;
  facets: PartFacets;
}) {
  const field = "flex flex-col gap-1.5";
  const label = "text-brand-black text-sm font-medium";

  return (
    <form
      method="get"
      action="/pieces-detachees#catalogue"
      role="search"
      aria-label="Rechercher une pièce"
      className="flex flex-col gap-4"
    >
      <div className={field}>
        <label htmlFor="pieces-q" className={label}>
          Rechercher
        </label>
        <Input
          id="pieces-q"
          name="q"
          type="search"
          defaultValue={search.q}
          placeholder="Nom, modèle, référence…"
          maxLength={80}
        />
      </div>

      <div className={field}>
        <label htmlFor="pieces-categorie" className={label}>
          Catégorie
        </label>
        <NativeSelect id="pieces-categorie" name="categorie" defaultValue={search.categorie ?? ""}>
          <option value="">Toutes les catégories</option>
          {facets.categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </div>

      <div className={field}>
        <label htmlFor="pieces-marque" className={label}>
          Marque du véhicule
        </label>
        <NativeSelect id="pieces-marque" name="marque" defaultValue={search.marque ?? ""}>
          <option value="">Toutes les marques</option>
          {facets.brands.map((b) => (
            <option key={b.slug} value={b.slug}>
              {b.name}
            </option>
          ))}
        </NativeSelect>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className={field}>
          <label htmlFor="pieces-etat" className={label}>
            État
          </label>
          <NativeSelect id="pieces-etat" name="etat" defaultValue={search.etat ?? ""}>
            <option value="">Tous</option>
            {Object.entries(PART_CONDITIONS).map(([param, value]) => (
              <option key={param} value={param}>
                {partConditionLabels[value]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className={field}>
          <label htmlFor="pieces-disponibilite" className={label}>
            Disponibilité
          </label>
          <NativeSelect
            id="pieces-disponibilite"
            name="disponibilite"
            defaultValue={search.disponibilite ?? ""}
          >
            <option value="">Toutes</option>
            {Object.entries(PART_AVAILABILITIES_BY_PARAM).map(([param, value]) => (
              <option key={param} value={param}>
                {partAvailabilityLabels[value]}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>

      <fieldset className="grid grid-cols-2 gap-3">
        <legend className={`${label} mb-1.5`}>Prix</legend>
        <Input
          name="prixMin"
          inputMode="numeric"
          placeholder="Min."
          aria-label="Prix minimum"
          defaultValue={search.prixMin ?? ""}
        />
        <Input
          name="prixMax"
          inputMode="numeric"
          placeholder="Max."
          aria-label="Prix maximum"
          defaultValue={search.prixMax ?? ""}
        />
        <div className={`${field} col-span-2`}>
          <label htmlFor="pieces-devise" className="sr-only">
            Devise du prix
          </label>
          <NativeSelect id="pieces-devise" name="devise" defaultValue={search.devise ?? ""}>
            <option value="">Prix en F CFA (XOF)</option>
            <option value="EUR">Prix en euros (EUR)</option>
          </NativeSelect>
        </div>
      </fieldset>

      <div className={field}>
        <label htmlFor="pieces-tri" className={label}>
          Trier par
        </label>
        <NativeSelect id="pieces-tri" name="tri" defaultValue={search.tri ?? ""}>
          {Object.entries(PART_SORTS).map(([value, text]) => (
            <option key={value} value={value === "recentes" ? "" : value}>
              {text}
            </option>
          ))}
        </NativeSelect>
      </div>

      <div className="flex flex-col gap-2 pt-1">
        <Button type="submit" size="lg">
          Rechercher
        </Button>
        <Button asChild variant="ghost" size="lg">
          <Link href={partCatalogueHref({})}>Effacer les filtres</Link>
        </Button>
      </div>
    </form>
  );
}
