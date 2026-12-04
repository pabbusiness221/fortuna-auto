"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { updateVehiclePrivate } from "@/features/vehicles/actions";
import { COMMERCIAL_ORIGINS, commercialOriginLabels } from "@/features/vehicles/status";
import {
  vehiclePrivateSchema,
  type VehiclePrivateInput,
  type VehiclePrivateOutput,
} from "@/schemas/vehicle";
import { PURCHASE_CURRENCIES } from "@/utils/money";

/**
 * Données internes (FA-063, FA-185) : jamais publiques. Le Gestionnaire modifie l'origine et
 * les notes ; prix d'achat et fournisseur relèvent du Super admin et du Comptable.
 */
export function PrivateForm({
  vehicleId,
  defaultValues,
  canEditCosts,
  readOnly,
}: {
  vehicleId: string;
  defaultValues: VehiclePrivateInput;
  canEditCosts: boolean;
  readOnly: boolean;
}) {
  const { feedback, pending, run } = useActionFeedback();
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<VehiclePrivateInput, unknown, VehiclePrivateOutput>({
    resolver: zodResolver(vehiclePrivateSchema),
    defaultValues,
  });

  const onSubmit = handleSubmit(() => run(() => updateVehiclePrivate(vehicleId, getValues())));
  const costsDisabled = readOnly || !canEditCosts;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={readOnly || pending} className="grid gap-5 sm:grid-cols-2">
        <FormField
          id="p-origin"
          label="Origine commerciale"
          error={errors.commercialOrigin?.message}
        >
          <NativeSelect {...fieldAria("p-origin")} {...register("commercialOrigin")}>
            {COMMERCIAL_ORIGINS.map((o) => (
              <option key={o} value={o}>
                {commercialOriginLabels[o]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="p-supplier" label="Fournisseur" error={errors.supplierName?.message}>
          <Input
            {...fieldAria("p-supplier")}
            {...register("supplierName")}
            disabled={costsDisabled}
          />
        </FormField>
        <FormField id="p-price" label="Prix d'achat" error={errors.purchasePrice?.message}>
          <Input
            {...fieldAria("p-price", errors.purchasePrice?.message)}
            {...register("purchasePrice")}
            inputMode="decimal"
            disabled={costsDisabled}
          />
        </FormField>
        <FormField id="p-currency" label="Devise d'achat" error={errors.purchaseCurrency?.message}>
          <NativeSelect
            {...fieldAria("p-currency")}
            {...register("purchaseCurrency")}
            disabled={costsDisabled}
          >
            <option value="">—</option>
            {Object.keys(PURCHASE_CURRENCIES).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <div className="sm:col-span-2">
          <FormField id="p-notes" label="Notes internes" error={errors.internalNotes?.message}>
            <textarea
              {...fieldAria("p-notes")}
              {...register("internalNotes")}
              rows={3}
              className="border-input focus-visible:border-ring focus-visible:ring-ring/50 w-full rounded-md border bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm"
            />
          </FormField>
        </div>
        {readOnly ? null : (
          <Button type="submit" className="justify-self-start">
            {pending ? "Enregistrement…" : "Enregistrer"}
          </Button>
        )}
      </fieldset>
    </form>
  );
}
