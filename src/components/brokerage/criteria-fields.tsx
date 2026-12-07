import { FormField, fieldAria } from "@/components/forms/form-field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { BROKERAGE_KINDS, type BrokerageKind } from "@/features/brokerage/labels";
import { worldRegionLabels, WORLD_REGIONS } from "@/features/imports/labels";
import type { OriginCountry } from "@/features/imports/reference-queries";
import {
  conditionLabels,
  fuelLabels,
  transmissionLabels,
  FUEL_TYPES,
  TRANSMISSIONS,
  VEHICLE_CONDITIONS,
} from "@/features/vehicles/status";
import type { BrokerageCriteriaInput } from "@/schemas/brokerage";

export const TEXTAREA =
  "border-input bg-background placeholder:text-muted-foreground min-h-24 w-full rounded-md border px-3 py-2 text-base shadow-xs outline-none md:text-sm focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

/** Lit les critères d'un formulaire (noms des champs ci-dessous). */
export function criteriaFromForm(data: FormData): BrokerageCriteriaInput {
  const get = (k: string) => String(data.get(k) ?? "");
  return {
    kind: get("kind") === "import" ? "import" : "search",
    brand: get("brand"),
    model: get("model"),
    yearMin: get("yearMin"),
    yearMax: get("yearMax"),
    budget: get("budget"),
    budgetCurrency: get("budgetCurrency") === "EUR" ? "EUR" : "XOF",
    condition: get("condition"),
    fuel: get("fuel"),
    transmission: get("transmission"),
    originCountry: get("originCountry"),
    comments: get("comments"),
  };
}

/** Choix du type de demande (FA-246) : intitulé et précision affichés sur chaque option. */
const KIND_OPTIONS: Record<BrokerageKind, { title: string; text: string }> = {
  search: {
    title: "Trouver une voiture",
    text: "Nous recherchons le véhicule qui correspond à vos critères.",
  },
  import: {
    title: "Importer une voiture",
    text: "Nous l'achetons à l'étranger et l'acheminons jusqu'au Sénégal.",
  },
};

/**
 * Champs des critères de recherche (section 4.6), non contrôlés : lus au moment de l'envoi.
 * Les pays sont regroupés par zone (Europe, Asie, Amérique, Émirats...).
 */
export function CriteriaFields({
  idPrefix,
  countries,
  defaults,
  errors,
}: {
  idPrefix: string;
  countries: OriginCountry[];
  defaults?: Partial<BrokerageCriteriaInput>;
  /** Erreurs par champ renvoyées par le serveur (formulaire public). */
  errors?: Partial<Record<keyof BrokerageCriteriaInput, string>>;
}) {
  const id = (name: string) => `${idPrefix}-${name}`;
  const active = countries.filter((c) => c.isActive);
  const kind = defaults?.kind ?? "search";
  return (
    <>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Type de demande</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {BROKERAGE_KINDS.map((k, i) => (
            <label
              key={k}
              className="has-[:checked]:border-brand-gold has-[:checked]:bg-brand-gold/10 has-[:focus-visible]:ring-ring/50 flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-[:focus-visible]:ring-[3px]"
            >
              <input
                type="radio"
                name="kind"
                value={k}
                id={i === 0 ? id("kind") : undefined}
                defaultChecked={kind === k}
                className="accent-brand-gold mt-1 size-4 shrink-0"
              />
              <span className="grid gap-0.5">
                <span className="text-sm font-semibold">{KIND_OPTIONS[k].title}</span>
                <span className="text-muted-foreground text-xs">{KIND_OPTIONS[k].text}</span>
              </span>
            </label>
          ))}
        </div>
        {errors?.kind ? (
          <p role="alert" className="text-destructive text-sm">
            {errors.kind}
          </p>
        ) : null}
      </fieldset>
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          id={id("brand")}
          error={errors?.brand}
          label="Marque souhaitée"
          hint="Ou décrivez votre recherche dans les commentaires."
        >
          <Input
            {...fieldAria(id("brand"), errors?.brand, "hint")}
            name="brand"
            defaultValue={defaults?.brand}
            maxLength={80}
          />
        </FormField>
        <FormField id={id("model")} error={errors?.model} label="Modèle (facultatif)">
          <Input
            {...fieldAria(id("model"), errors?.model)}
            name="model"
            defaultValue={defaults?.model}
            maxLength={80}
          />
        </FormField>
        <FormField id={id("yearMin")} error={errors?.yearMin} label="Année minimum">
          <Input
            {...fieldAria(id("yearMin"), errors?.yearMin)}
            name="yearMin"
            inputMode="numeric"
            placeholder="2018"
            defaultValue={defaults?.yearMin}
            maxLength={4}
          />
        </FormField>
        <FormField id={id("yearMax")} error={errors?.yearMax} label="Année maximum">
          <Input
            {...fieldAria(id("yearMax"), errors?.yearMax)}
            name="yearMax"
            inputMode="numeric"
            placeholder="2023"
            defaultValue={defaults?.yearMax}
            maxLength={4}
          />
        </FormField>
      </div>
      <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
        <FormField
          id={id("budget")}
          error={errors?.budget}
          label="Budget (facultatif)"
          hint="Ex. 15 000 000"
        >
          <Input
            {...fieldAria(id("budget"), errors?.budget, "hint")}
            name="budget"
            inputMode="decimal"
            defaultValue={defaults?.budget}
          />
        </FormField>
        <FormField id={id("budgetCurrency")} error={errors?.budgetCurrency} label="Devise">
          <NativeSelect
            {...fieldAria(id("budgetCurrency"), errors?.budgetCurrency)}
            name="budgetCurrency"
            defaultValue={defaults?.budgetCurrency ?? "XOF"}
          >
            <option value="XOF">F CFA</option>
            <option value="EUR">Euro</option>
          </NativeSelect>
        </FormField>
      </div>
      <div className="grid gap-5 sm:grid-cols-3">
        <FormField id={id("condition")} error={errors?.condition} label="État">
          <NativeSelect
            {...fieldAria(id("condition"), errors?.condition)}
            name="condition"
            defaultValue={defaults?.condition ?? ""}
          >
            <option value="">Indifférent</option>
            {VEHICLE_CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {conditionLabels[c]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id={id("fuel")} error={errors?.fuel} label="Carburant">
          <NativeSelect
            {...fieldAria(id("fuel"), errors?.fuel)}
            name="fuel"
            defaultValue={defaults?.fuel ?? ""}
          >
            <option value="">Indifférent</option>
            {FUEL_TYPES.map((c) => (
              <option key={c} value={c}>
                {fuelLabels[c]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id={id("transmission")} error={errors?.transmission} label="Transmission">
          <NativeSelect
            {...fieldAria(id("transmission"), errors?.transmission)}
            name="transmission"
            defaultValue={defaults?.transmission ?? ""}
          >
            <option value="">Indifférente</option>
            {TRANSMISSIONS.map((c) => (
              <option key={c} value={c}>
                {transmissionLabels[c]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      </div>
      <FormField
        id={id("originCountry")}
        error={errors?.originCountry}
        label="Pays de provenance souhaité"
      >
        <NativeSelect
          {...fieldAria(id("originCountry"), errors?.originCountry)}
          name="originCountry"
          defaultValue={defaults?.originCountry ?? ""}
        >
          <option value="">Indifférent</option>
          {WORLD_REGIONS.map((region) => {
            const list = active.filter((c) => c.region === region);
            return list.length === 0 ? null : (
              <optgroup key={region} label={worldRegionLabels[region]}>
                {list.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </optgroup>
            );
          })}
        </NativeSelect>
      </FormField>
      <FormField
        id={id("comments")}
        error={errors?.comments}
        label="Commentaires"
        hint="Couleur, options, kilométrage, délai..."
      >
        <textarea
          {...fieldAria(id("comments"), errors?.comments, "hint")}
          name="comments"
          maxLength={2000}
          defaultValue={defaults?.comments}
          className={TEXTAREA}
        />
      </FormField>
    </>
  );
}
