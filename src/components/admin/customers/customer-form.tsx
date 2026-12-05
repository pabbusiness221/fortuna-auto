"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { createCustomer, updateCustomer } from "@/features/customers/actions";
import type { DuplicateMatch } from "@/features/customers/queries";
import {
  CUSTOMER_SOURCES,
  customerSchema,
  customerSourceLabels,
  type CustomerInput,
  type CustomerOutput,
} from "@/schemas/customer";

/**
 * Fiche client (FA-107, FA-108, FA-110). À la création, si une fiche active partage le
 * téléphone ou l'e-mail, les doublons possibles sont listés : l'utilisateur ouvre la fiche
 * existante ou confirme la création.
 */
export function CustomerForm({
  customerId,
  defaultValues,
  messageId,
  readOnly = false,
}: {
  /** Absent : création. */
  customerId?: string;
  defaultValues: CustomerInput;
  /** Demande du site à rattacher à la fiche créée. */
  messageId?: string;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const { feedback, pending: updating, run, setFeedback } = useActionFeedback();
  const [creating, startCreate] = useTransition();
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<CustomerInput, unknown, CustomerOutput>({
    resolver: zodResolver(customerSchema),
    defaultValues,
  });
  const pending = updating || creating;

  function create(allowDuplicate: boolean) {
    setFeedback(null);
    startCreate(async () => {
      const res = await createCustomer(getValues(), { allowDuplicate, messageId });
      if (res.ok) {
        router.push(`/admin/clients/${res.id}`);
        return;
      }
      setDuplicates(res.duplicates ?? []);
      setFeedback({ tone: "error", text: res.error });
    });
  }

  const onSubmit = handleSubmit(() => {
    if (customerId) run(() => updateCustomer(customerId, getValues()));
    else create(false);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      {duplicates.length > 0 ? (
        <div className="grid gap-3 rounded-md border border-amber-600/40 bg-amber-50 p-4 text-sm">
          <p className="font-medium text-amber-950">Fiches existantes à vérifier :</p>
          <ul className="grid gap-1">
            {duplicates.map((d) => (
              <li key={d.id}>
                <Link
                  href={`/admin/clients/${d.id}`}
                  className="font-medium underline underline-offset-4"
                >
                  {d.reference} · {d.name}
                </Link>{" "}
                <span className="text-amber-900">(même {d.reasons.join(" et même ")})</span>
              </li>
            ))}
          </ul>
          <Button
            type="button"
            variant="outline"
            className="justify-self-start"
            disabled={pending}
            onClick={() => create(true)}
          >
            Créer quand même une nouvelle fiche
          </Button>
        </div>
      ) : null}
      <fieldset disabled={readOnly || pending} className="grid gap-5 sm:grid-cols-2">
        <FormField id="c-first" label="Prénom" error={errors.firstName?.message}>
          <Input
            {...fieldAria("c-first", errors.firstName?.message)}
            {...register("firstName")}
            autoComplete="off"
          />
        </FormField>
        <FormField id="c-last" label="Nom" error={errors.lastName?.message}>
          <Input
            {...fieldAria("c-last", errors.lastName?.message)}
            {...register("lastName")}
            autoComplete="off"
          />
        </FormField>
        <FormField
          id="c-phone"
          label="Téléphone"
          error={errors.phone?.message}
          hint="Numéro sénégalais ou international (+33…)."
        >
          <Input
            {...fieldAria("c-phone", errors.phone?.message, "hint")}
            {...register("phone")}
            type="tel"
            inputMode="tel"
          />
        </FormField>
        <FormField id="c-email" label="E-mail (facultatif)" error={errors.email?.message}>
          <Input
            {...fieldAria("c-email", errors.email?.message)}
            {...register("email")}
            type="email"
          />
        </FormField>
        <FormField id="c-address" label="Adresse (facultatif)" error={errors.address?.message}>
          <Input {...fieldAria("c-address", errors.address?.message)} {...register("address")} />
        </FormField>
        <FormField id="c-city" label="Ville (facultatif)" error={errors.city?.message}>
          <Input {...fieldAria("c-city", errors.city?.message)} {...register("city")} />
        </FormField>
        <FormField id="c-country" label="Pays (code à 2 lettres)" error={errors.country?.message}>
          <Input
            {...fieldAria("c-country", errors.country?.message)}
            {...register("country")}
            maxLength={2}
            className="uppercase"
          />
        </FormField>
        <FormField id="c-source" label="Origine du contact" error={errors.source?.message}>
          <NativeSelect {...fieldAria("c-source")} {...register("source")}>
            {CUSTOMER_SOURCES.map((s) => (
              <option key={s} value={s}>
                {customerSourceLabels[s]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        {readOnly ? null : (
          <Button type="submit" className="justify-self-start">
            {pending ? "Enregistrement…" : customerId ? "Enregistrer" : "Créer la fiche"}
          </Button>
        )}
      </fieldset>
    </form>
  );
}
