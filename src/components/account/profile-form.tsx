"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveCustomerProfile } from "@/features/account/actions";
import {
  customerProfileSchema,
  type CustomerProfileInput,
  type CustomerProfileOutput,
} from "@/schemas/account";

/** Profil du client (section 3.2) : coordonnées utilisées pour ses réservations. */
export function CustomerProfileForm({
  defaultValues,
  email,
}: {
  defaultValues: CustomerProfileInput;
  email: string | null;
}) {
  const { feedback, pending, run } = useActionFeedback();
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<CustomerProfileInput, unknown, CustomerProfileOutput>({
    resolver: zodResolver(customerProfileSchema),
    defaultValues,
  });

  return (
    <form
      noValidate
      className="grid gap-5"
      onSubmit={handleSubmit(() => run(() => saveCustomerProfile(getValues())))}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-5 sm:grid-cols-2">
        <FormField id="p-first" label="Prénom" error={errors.firstName?.message}>
          <Input
            {...fieldAria("p-first", errors.firstName?.message)}
            autoComplete="given-name"
            {...register("firstName")}
          />
        </FormField>
        <FormField id="p-last" label="Nom" error={errors.lastName?.message}>
          <Input
            {...fieldAria("p-last", errors.lastName?.message)}
            autoComplete="family-name"
            {...register("lastName")}
          />
        </FormField>
        <FormField id="p-phone" label="Téléphone" error={errors.phone?.message}>
          <Input
            {...fieldAria("p-phone", errors.phone?.message)}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            {...register("phone")}
          />
        </FormField>
        <FormField id="p-email" label="Adresse e-mail" hint="Adresse de connexion, vérifiée.">
          <Input
            {...fieldAria("p-email", undefined, "aide")}
            value={email ?? ""}
            readOnly
            disabled
          />
        </FormField>
        <FormField id="p-address" label="Adresse (facultatif)" error={errors.address?.message}>
          <Input
            {...fieldAria("p-address", errors.address?.message)}
            autoComplete="street-address"
            {...register("address")}
          />
        </FormField>
        <FormField id="p-city" label="Ville (facultatif)" error={errors.city?.message}>
          <Input
            {...fieldAria("p-city", errors.city?.message)}
            autoComplete="address-level2"
            {...register("city")}
          />
        </FormField>
        <Button type="submit" className="justify-self-start">
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </fieldset>
    </form>
  );
}
