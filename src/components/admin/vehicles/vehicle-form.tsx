"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { createVehicle, updateVehicle } from "@/features/vehicles/actions";
import { ORIGIN_COUNTRIES, countryLabel } from "@/features/vehicles/countries";
import type { BrandWithModels, Category } from "@/features/vehicles/queries";
import {
  FUEL_TYPES,
  TRANSMISSIONS,
  VEHICLE_CONDITIONS,
  conditionLabels,
  fuelLabels,
  transmissionLabels,
} from "@/features/vehicles/status";
import { vehicleSchema, type VehicleFormInput, type VehicleFormOutput } from "@/schemas/vehicle";

type Props = {
  vehicleId?: string;
  defaultValues: VehicleFormInput;
  brands: BrandWithModels[];
  categories: Category[];
  readOnly?: boolean;
};

/** FA-054, FA-055, FA-062 : fiche véhicule (création et modification). */
export function VehicleForm({ vehicleId, defaultValues, brands, categories, readOnly }: Props) {
  const { feedback, pending, run } = useActionFeedback();
  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    control,
    formState: { errors },
  } = useForm<VehicleFormInput, unknown, VehicleFormOutput>({
    resolver: zodResolver(vehicleSchema),
    defaultValues,
  });

  const brandId = useWatch({ control, name: "brandId" });
  const currency = useWatch({ control, name: "currency" });
  const models = brands.find((b) => b.id === brandId)?.models ?? [];

  const onSubmit = handleSubmit(() => {
    const values = getValues();
    run(() => (vehicleId ? updateVehicle(vehicleId, values) : createVehicle(values)));
  });

  const err = (name: keyof VehicleFormInput) => errors[name]?.message;
  const field = (name: keyof VehicleFormInput, hint?: string) => ({
    ...fieldAria(`v-${name}`, err(name), hint),
    ...register(name),
  });
  const moneyHint =
    currency === "EUR"
      ? "En euros, ex. 89 500,00"
      : "En francs CFA, sans décimales, ex. 32 500 000";

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}

      <fieldset disabled={readOnly || pending} className="grid gap-6">
        <legend className="sr-only">Caractéristiques</legend>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <FormField id="v-brandId" label="Marque" error={err("brandId")}>
            <NativeSelect
              {...field("brandId")}
              onChange={(e) => {
                setValue("brandId", e.target.value, { shouldValidate: false });
                setValue("modelId", "");
              }}
            >
              <option value="">Choisir…</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField id="v-modelId" label="Modèle" error={err("modelId")}>
            <NativeSelect {...field("modelId")} disabled={!brandId}>
              <option value="">{brandId ? "Choisir…" : "Choisissez d'abord la marque"}</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField id="v-version" label="Version (finition)" error={err("version")}>
            <Input {...field("version")} />
          </FormField>

          <FormField id="v-year" label="Année" error={err("year")}>
            <Input {...field("year")} inputMode="numeric" maxLength={4} />
          </FormField>
          <FormField id="v-condition" label="État" error={err("condition")}>
            <NativeSelect {...field("condition")}>
              {VEHICLE_CONDITIONS.map((c) => (
                <option key={c} value={c}>
                  {conditionLabels[c]}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField id="v-categoryId" label="Catégorie" error={err("categoryId")}>
            <NativeSelect {...field("categoryId")}>
              <option value="">Aucune</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>

          <FormField id="v-mileageKm" label="Kilométrage (km)" error={err("mileageKm")}>
            <Input {...field("mileageKm")} inputMode="numeric" />
          </FormField>
          <FormField id="v-fuel" label="Carburant" error={err("fuel")}>
            <NativeSelect {...field("fuel")}>
              {FUEL_TYPES.map((f) => (
                <option key={f} value={f}>
                  {fuelLabels[f]}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField id="v-transmission" label="Transmission" error={err("transmission")}>
            <NativeSelect {...field("transmission")}>
              {TRANSMISSIONS.map((t) => (
                <option key={t} value={t}>
                  {transmissionLabels[t]}
                </option>
              ))}
            </NativeSelect>
          </FormField>

          <FormField
            id="v-engineDisplacementCc"
            label="Cylindrée (cm³)"
            error={err("engineDisplacementCc")}
          >
            <Input {...field("engineDisplacementCc")} inputMode="numeric" />
          </FormField>
          <FormField id="v-powerHp" label="Puissance (ch)" error={err("powerHp")}>
            <Input {...field("powerHp")} inputMode="numeric" />
          </FormField>
          <FormField id="v-color" label="Couleur extérieure" error={err("color")}>
            <Input {...field("color")} />
          </FormField>

          <FormField id="v-seats" label="Places" error={err("seats")}>
            <Input {...field("seats")} inputMode="numeric" />
          </FormField>
          <FormField id="v-doors" label="Portes" error={err("doors")}>
            <Input {...field("doors")} inputMode="numeric" />
          </FormField>
          <FormField id="v-originCountry" label="Pays de provenance" error={err("originCountry")}>
            <NativeSelect {...field("originCountry")}>
              <option value="">Non renseigné</option>
              {ORIGIN_COUNTRIES.map((c) => (
                <option key={c} value={c}>
                  {countryLabel(c)}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        </div>

        <div className="grid gap-5 sm:grid-cols-3">
          <FormField id="v-price" label="Prix de vente" hint={moneyHint} error={err("price")}>
            <Input {...field("price", moneyHint)} inputMode="decimal" />
          </FormField>
          <FormField id="v-currency" label="Devise" error={err("currency")}>
            <NativeSelect {...field("currency")}>
              <option value="XOF">Franc CFA (XOF)</option>
              <option value="EUR">Euro (EUR)</option>
            </NativeSelect>
          </FormField>
          <FormField
            id="v-depositOverride"
            label="Acompte spécifique (facultatif)"
            hint="Remplace l'acompte par défaut pour ce véhicule."
            error={err("depositOverride")}
          >
            <Input
              {...field("depositOverride", "Remplace l'acompte par défaut pour ce véhicule.")}
              inputMode="decimal"
            />
          </FormField>
        </div>

        <FormField id="v-description" label="Description" error={err("description")}>
          <textarea
            {...field("description")}
            rows={6}
            className="border-input focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive rounded-md border bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm"
          />
        </FormField>
        <FormField
          id="v-videoUrl"
          label="Vidéo de présentation (lien https)"
          error={err("videoUrl")}
        >
          <Input {...field("videoUrl")} type="url" inputMode="url" />
        </FormField>

        {readOnly ? null : (
          <Button type="submit" size="lg" className="justify-self-start">
            {pending
              ? "Enregistrement…"
              : vehicleId
                ? "Enregistrer la fiche"
                : "Créer le véhicule (brouillon)"}
          </Button>
        )}
      </fieldset>
    </form>
  );
}
