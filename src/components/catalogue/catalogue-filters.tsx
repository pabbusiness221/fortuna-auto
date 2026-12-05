import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  AVAILABILITY_PARAMS,
  CONDITION_PARAMS,
  FUEL_PARAMS,
  SORTS,
  TRANSMISSION_PARAMS,
  type CatalogueSearch,
} from "@/features/catalogue/filters";
import type { CatalogueFacets } from "@/features/catalogue/queries";
import { countryLabel } from "@/features/vehicles/countries";
import {
  commercialStatusLabels,
  conditionLabels,
  fuelLabels,
  transmissionLabels,
} from "@/features/vehicles/status";

/**
 * Formulaire de recherche du catalogue (section 4.3, FA-070 à FA-075). Méthode GET : chaque
 * recherche a une adresse partageable (FA-146) et fonctionne sans JavaScript.
 */
export function CatalogueFilters({
  search,
  facets,
}: {
  search: CatalogueSearch;
  facets: CatalogueFacets | null;
}) {
  const field = "flex flex-col gap-1.5";
  const label = "text-brand-black text-sm font-medium";

  return (
    <form action="/vehicules" method="get" className="flex flex-col gap-4">
      <div className={field}>
        <label htmlFor="f-marque" className={label}>
          Marque
        </label>
        <NativeSelect id="f-marque" name="marque" defaultValue={search.marque ?? ""}>
          <option value="">Toutes les marques</option>
          {facets?.brands.map((b) => (
            <option key={b.slug} value={b.slug}>
              {b.name}
            </option>
          ))}
        </NativeSelect>
      </div>

      <div className={field}>
        <label htmlFor="f-modele" className={label}>
          Modèle
        </label>
        <NativeSelect id="f-modele" name="modele" defaultValue={search.modele ?? ""}>
          <option value="">Tous les modèles</option>
          {facets?.brands.map((b) => (
            <optgroup key={b.slug} label={b.name}>
              {b.models.map((m) => (
                <option key={m.slug} value={m.slug}>
                  {m.name}
                </option>
              ))}
            </optgroup>
          ))}
        </NativeSelect>
      </div>

      <div className={field}>
        <label htmlFor="f-categorie" className={label}>
          Catégorie
        </label>
        <NativeSelect id="f-categorie" name="categorie" defaultValue={search.categorie ?? ""}>
          <option value="">Toutes les catégories</option>
          {facets?.categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className={field}>
          <label htmlFor="f-etat" className={label}>
            État
          </label>
          <NativeSelect id="f-etat" name="etat" defaultValue={search.etat ?? ""}>
            <option value="">Neuf et occasion</option>
            {Object.entries(CONDITION_PARAMS).map(([param, value]) => (
              <option key={param} value={param}>
                {conditionLabels[value]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className={field}>
          <label htmlFor="f-disponibilite" className={label}>
            Disponibilité
          </label>
          <NativeSelect
            id="f-disponibilite"
            name="disponibilite"
            defaultValue={search.disponibilite ?? ""}
          >
            <option value="">Toutes</option>
            {Object.entries(AVAILABILITY_PARAMS).map(([param, value]) => (
              <option key={param} value={param}>
                {commercialStatusLabels[value]}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className={field}>
          <label htmlFor="f-carburant" className={label}>
            Carburant
          </label>
          <NativeSelect id="f-carburant" name="carburant" defaultValue={search.carburant ?? ""}>
            <option value="">Tous</option>
            {Object.entries(FUEL_PARAMS).map(([param, value]) => (
              <option key={param} value={param}>
                {fuelLabels[value]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className={field}>
          <label htmlFor="f-transmission" className={label}>
            Transmission
          </label>
          <NativeSelect
            id="f-transmission"
            name="transmission"
            defaultValue={search.transmission ?? ""}
          >
            <option value="">Toutes</option>
            {Object.entries(TRANSMISSION_PARAMS).map(([param, value]) => (
              <option key={param} value={param}>
                {transmissionLabels[value]}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>

      <div className={field}>
        <label htmlFor="f-origine" className={label}>
          Provenance
        </label>
        <NativeSelect id="f-origine" name="origine" defaultValue={search.origine ?? ""}>
          <option value="">Toutes les provenances</option>
          {facets?.origins.map((code) => (
            <option key={code} value={code}>
              {countryLabel(code)}
            </option>
          ))}
        </NativeSelect>
      </div>

      <fieldset className="grid grid-cols-2 gap-3">
        <legend className={`${label} mb-1.5`}>Année</legend>
        <Input
          name="anneeMin"
          inputMode="numeric"
          pattern="\d{4}"
          placeholder="Min."
          aria-label="Année minimum"
          defaultValue={search.anneeMin ?? ""}
        />
        <Input
          name="anneeMax"
          inputMode="numeric"
          pattern="\d{4}"
          placeholder="Max."
          aria-label="Année maximum"
          defaultValue={search.anneeMax ?? ""}
        />
      </fieldset>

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
          <label htmlFor="f-devise" className="sr-only">
            Devise du prix
          </label>
          <NativeSelect id="f-devise" name="devise" defaultValue={search.devise ?? ""}>
            <option value="">Prix en F CFA (XOF)</option>
            <option value="EUR">Prix en euros (EUR)</option>
          </NativeSelect>
        </div>
      </fieldset>

      <div className={field}>
        <label htmlFor="f-tri" className={label}>
          Trier par
        </label>
        <NativeSelect id="f-tri" name="tri" defaultValue={search.tri ?? ""}>
          {Object.entries(SORTS).map(([value, text]) => (
            <option key={value} value={value === "recommandes" ? "" : value}>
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
          <Link href="/vehicules">Effacer les filtres</Link>
        </Button>
      </div>
    </form>
  );
}
