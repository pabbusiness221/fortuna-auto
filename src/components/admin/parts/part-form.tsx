"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { createSparePart, updateSparePart } from "@/features/parts/admin-actions";
import type { PartBrandOption, PartCategory } from "@/features/parts/admin-queries";
import { partConditionLabels } from "@/features/parts/labels";
import {
  sparePartSchema,
  type SparePartFormInput,
  type SparePartFormOutput,
} from "@/schemas/spare-part";

const textareaClass =
  "border-input focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive min-h-24 rounded-md border bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm";

type Props = {
  partId?: string;
  defaultValues: SparePartFormInput;
  categories: PartCategory[];
  brands: PartBrandOption[];
  readOnly?: boolean;
};

/** FA-255 : fiche d'une pièce détachée (création et modification). */
export function PartForm({ partId, defaultValues, categories, brands, readOnly }: Props) {
  const { feedback, pending, run } = useActionFeedback();
  const {
    register,
    handleSubmit,
    getValues,
    control,
    formState: { errors },
  } = useForm<SparePartFormInput, unknown, SparePartFormOutput>({
    resolver: zodResolver(sparePartSchema),
    defaultValues,
  });
  const currency = useWatch({ control, name: "currency" });

  const onSubmit = handleSubmit(() => {
    const values = getValues();
    run(() => (partId ? updateSparePart(partId, values) : createSparePart(values)));
  });

  const err = (name: keyof SparePartFormInput) => errors[name]?.message;
  const field = (name: keyof SparePartFormInput, hint?: string) => ({
    ...fieldAria(`p-${name}`, err(name), hint),
    ...register(name),
  });
  const priceHint =
    currency === "EUR"
      ? "En euros, ex. 39,90. Vide : « Prix sur demande »."
      : "En francs CFA, sans décimales, ex. 25 000. Vide : « Prix sur demande ».";
  const compatibilityHint = "Modèles, motorisations et années, ex. Hilux 2.8 D-4D 2016 à 2023.";
  const stockHint =
    "Le site n'affiche jamais la quantité : seulement En stock, Sur commande ou Épuisé.";

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}

      <fieldset disabled={readOnly || pending} className="grid gap-6">
        <legend className="sr-only">Fiche de la pièce</legend>
        <FormField id="p-name" label="Nom de la pièce" error={err("name")}>
          <Input {...field("name")} placeholder="ex. Plaquettes de frein avant" />
        </FormField>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <FormField id="p-categoryId" label="Catégorie" error={err("categoryId")}>
            <NativeSelect {...field("categoryId")}>
              <option value="">Sans catégorie</option>
              {categories
                .filter((c) => c.is_active || c.id === defaultValues.categoryId)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </NativeSelect>
          </FormField>
          <FormField id="p-condition" label="État" error={err("condition")}>
            <NativeSelect {...field("condition")}>
              {(["new", "used"] as const).map((c) => (
                <option key={c} value={c}>
                  {partConditionLabels[c]}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField
            id="p-compatibleBrandId"
            label="Marque compatible"
            error={err("compatibleBrandId")}
          >
            <NativeSelect {...field("compatibleBrandId")}>
              <option value="">Toutes marques (universelle)</option>
              {brands
                .filter((b) => b.is_active || b.id === defaultValues.compatibleBrandId)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
            </NativeSelect>
          </FormField>
        </div>

        <FormField
          id="p-compatibility"
          label="Compatibilité (facultatif)"
          error={err("compatibility")}
          hint={compatibilityHint}
        >
          <Input {...field("compatibility", compatibilityHint)} />
        </FormField>

        <div className="grid gap-5 sm:grid-cols-2">
          <FormField id="p-manufacturer" label="Fabricant (facultatif)" error={err("manufacturer")}>
            <Input {...field("manufacturer")} placeholder="ex. Bosch" />
          </FormField>
          <FormField
            id="p-partNumber"
            label="Référence fabricant (facultatif)"
            error={err("partNumber")}
          >
            <Input {...field("partNumber")} placeholder="ex. 04465-0K290" />
          </FormField>
        </div>

        <div className="grid gap-5 sm:grid-cols-[1fr_8rem]">
          <FormField id="p-price" label="Prix (facultatif)" error={err("price")} hint={priceHint}>
            <Input {...field("price", priceHint)} inputMode="decimal" />
          </FormField>
          <FormField id="p-currency" label="Devise" error={err("currency")}>
            <NativeSelect {...field("currency")}>
              <option value="XOF">FCFA</option>
              <option value="EUR">EUR</option>
            </NativeSelect>
          </FormField>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 sm:items-start">
          <FormField
            id="p-stockQuantity"
            label="Quantité en stock"
            error={err("stockQuantity")}
            hint={stockHint}
          >
            <Input {...field("stockQuantity", stockHint)} inputMode="numeric" />
          </FormField>
          <div className="flex items-start gap-2 pt-7">
            <input
              id="p-orderable"
              type="checkbox"
              className="accent-brand-gold mt-1 size-4"
              {...register("orderableWhenOutOfStock")}
            />
            <label htmlFor="p-orderable" className="text-sm">
              Stock vide : afficher « Sur commande » (sinon « Épuisé »)
            </label>
          </div>
        </div>

        <FormField id="p-description" label="Description (facultatif)" error={err("description")}>
          <textarea {...field("description")} className={textareaClass} rows={5} />
        </FormField>

        {readOnly ? null : (
          <Button type="submit" size="lg" className="justify-self-start">
            {pending ? "Enregistrement…" : partId ? "Enregistrer" : "Créer la pièce"}
          </Button>
        )}
      </fieldset>
    </form>
  );
}
