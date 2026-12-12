"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useReveal } from "@/components/forms/use-reveal";
import { Turnstile } from "@/components/site/turnstile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { submitPartReservation } from "@/features/parts/reservation-actions";
import { partFulfilmentLabels, PART_FULFILMENTS } from "@/features/parts/reservation-labels";
import {
  MAX_PART_QUANTITY,
  partReservationRequestSchema,
  type PartReservationRequestInput,
  type PartReservationRequestOutput,
} from "@/schemas/part-reservation";
import { formatMoney, lineTotalMinor, type CurrencyFormat } from "@/utils/money";
import { callAction } from "@/lib/call-action";

const textareaClass =
  "border-input bg-background placeholder:text-muted-foreground min-h-24 w-full rounded-md border px-3 py-2 text-base shadow-xs outline-none md:text-sm focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:border-destructive";

/**
 * Réservation d'une pièce (FA-256), sans paiement en ligne. La disponibilité est revérifiée en
 * base à l'envoi ; le stock n'est retenu qu'à la confirmation par l'équipe.
 */
export function PartReservationForm({
  partId,
  unitPriceMinor,
  currency,
  defaults,
  signedIn,
  turnstileSiteKey,
}: {
  partId: string;
  unitPriceMinor: number | null;
  currency: CurrencyFormat;
  defaults: { firstName: string; lastName: string; phone: string; email: string };
  signedIn: boolean;
  turnstileSiteKey: string | undefined;
}) {
  const [error, setError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [reference, setReference] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const serverRef = useReveal<HTMLParagraphElement>(serverError, !pending);
  const [captchaReset, setCaptchaReset] = useState(0);
  const mountedAt = useRef(0);
  useEffect(() => {
    mountedAt.current = performance.now();
  }, []);

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    control,
    formState: { errors },
  } = useForm<PartReservationRequestInput, unknown, PartReservationRequestOutput>({
    resolver: zodResolver(partReservationRequestSchema),
    defaultValues: {
      partId,
      quantity: 1,
      fulfilment: "pickup",
      deliveryAddress: "",
      deliveryCity: "",
      ...defaults,
      comment: "",
      termsAccepted: false as unknown as true,
      website: "",
      elapsedMs: 0,
      captchaToken: "",
    },
  });
  const fulfilment = useWatch({ control, name: "fulfilment" });
  const quantity = Number(useWatch({ control, name: "quantity" })) || 1;
  const onToken = useCallback((token: string) => setValue("captchaToken", token), [setValue]);

  const onSubmit = handleSubmit(
    () => {
      setError(null);
      setServerError(null);
      const values = getValues();
      startTransition(async () => {
        const res = await callAction(() =>
          submitPartReservation({ ...values, quantity: Number(values.quantity) }),
        );
        setCaptchaReset((n) => n + 1);
        if (res.ok) setReference(res.reference);
        else setServerError(res.error);
      });
    },
    () => {
      setServerError(null);
      setError("Vérifiez les champs signalés.");
    },
  );

  if (reference) {
    return (
      <div
        role="status"
        className="grid gap-4 rounded-xl border border-emerald-700/30 bg-emerald-50 p-6"
      >
        <p className="flex items-center gap-2 text-lg font-bold text-emerald-950">
          <CheckCircle2 aria-hidden className="size-6" /> Réservation enregistrée
        </p>
        <p className="text-sm text-emerald-950">
          Votre référence : <strong className="font-mono">{reference}</strong>. Un conseiller
          vérifie la pièce et vous recontacte pour confirmer le prix
          {fulfilment === "delivery" ? ", les frais de livraison" : ""} et la date limite de{" "}
          {fulfilment === "delivery" ? "livraison" : "retrait"}. La pièce vous est réservée dès
          cette confirmation.
        </p>
        <p className="text-sm text-emerald-950">
          <Link href="/pieces-detachees#catalogue" className="font-medium underline">
            Retour au catalogue des pièces
          </Link>
          {signedIn ? null : " · Aucun paiement n'est demandé en ligne."}
        </p>
      </div>
    );
  }

  const itemsTotal =
    unitPriceMinor === null
      ? null
      : formatMoney(lineTotalMinor(unitPriceMinor, quantity), currency);

  return (
    <form
      onSubmit={(event) => {
        setValue("elapsedMs", Math.round(performance.now() - mountedAt.current));
        void onSubmit(event);
      }}
      noValidate
      className="grid gap-5"
      aria-label="Formulaire de réservation de pièce"
    >
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-5">
        <FormField id="rp-quantity" label="Quantité" error={errors.quantity?.message}>
          <NativeSelect
            {...fieldAria("rp-quantity", errors.quantity?.message)}
            className="h-11 w-32"
            {...register("quantity")}
          >
            {Array.from({ length: MAX_PART_QUANTITY }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </NativeSelect>
        </FormField>

        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Remise de la pièce</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {PART_FULFILMENTS.map((mode) => (
              <label
                key={mode}
                className="has-[:checked]:border-brand-gold has-[:checked]:bg-brand-gold/5 flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm"
              >
                <input
                  type="radio"
                  value={mode}
                  className="accent-brand-gold mt-0.5 size-4"
                  {...register("fulfilment")}
                />
                <span>
                  <span className="font-medium">{partFulfilmentLabels[mode]}</span>
                  <span className="text-muted-foreground block text-xs">
                    {mode === "pickup"
                      ? "Vous récupérez la pièce au point de vente."
                      : "Frais fixés par notre équipe et indiqués avant confirmation."}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {fulfilment === "delivery" ? (
          <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
            <FormField
              id="rp-address"
              label="Adresse de livraison"
              error={errors.deliveryAddress?.message}
              hint="Quartier, rue, repère."
            >
              <Input
                {...fieldAria("rp-address", errors.deliveryAddress?.message, "aide")}
                autoComplete="street-address"
                {...register("deliveryAddress")}
              />
            </FormField>
            <FormField id="rp-city" label="Ville" error={errors.deliveryCity?.message}>
              <Input
                {...fieldAria("rp-city", errors.deliveryCity?.message)}
                autoComplete="address-level2"
                {...register("deliveryCity")}
              />
            </FormField>
          </div>
        ) : null}

        <div className="grid gap-5 sm:grid-cols-2">
          <FormField id="rp-first" label="Prénom" error={errors.firstName?.message}>
            <Input
              {...fieldAria("rp-first", errors.firstName?.message)}
              autoComplete="given-name"
              {...register("firstName")}
            />
          </FormField>
          <FormField id="rp-last" label="Nom" error={errors.lastName?.message}>
            <Input
              {...fieldAria("rp-last", errors.lastName?.message)}
              autoComplete="family-name"
              {...register("lastName")}
            />
          </FormField>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            id="rp-phone"
            label="Téléphone (WhatsApp de préférence)"
            error={errors.phone?.message}
          >
            <Input
              {...fieldAria("rp-phone", errors.phone?.message)}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              {...register("phone")}
            />
          </FormField>
          <FormField
            id="rp-email"
            label="Adresse e-mail (facultatif)"
            error={errors.email?.message}
            hint="Pour recevoir la confirmation par e-mail."
          >
            <Input
              {...fieldAria("rp-email", errors.email?.message, "aide")}
              type="email"
              inputMode="email"
              autoComplete="email"
              {...register("email")}
            />
          </FormField>
        </div>
        <FormField
          id="rp-comment"
          label="Commentaire (facultatif)"
          error={errors.comment?.message}
          hint="Véhicule concerné, numéro de châssis (VIN)…"
        >
          <textarea
            {...fieldAria("rp-comment", errors.comment?.message, "aide")}
            className={textareaClass}
            {...register("comment")}
          />
        </FormField>

        {itemsTotal ? (
          <p className="bg-brand-gray-light rounded-md px-4 py-3 text-sm">
            Montant des pièces : <strong>{itemsTotal}</strong>
            {fulfilment === "delivery" ? ", hors frais de livraison" : ""}. Le prix est confirmé par
            notre équipe.
          </p>
        ) : (
          <p className="bg-brand-gray-light rounded-md px-4 py-3 text-sm">
            Prix sur demande : notre équipe vous l&apos;indique avec la confirmation.
          </p>
        )}

        <div className="grid gap-1">
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              className="accent-brand-gold mt-0.5 size-4"
              aria-invalid={errors.termsAccepted ? true : undefined}
              aria-describedby={errors.termsAccepted ? "rp-terms-erreur" : undefined}
              {...register("termsAccepted")}
            />
            <span>
              J&apos;accepte les{" "}
              <a href="/conditions" target="_blank" className="underline underline-offset-4">
                conditions générales
              </a>
              .
            </span>
          </label>
          {errors.termsAccepted ? (
            <p id="rp-terms-erreur" role="alert" className="text-destructive text-sm">
              {errors.termsAccepted.message}
            </p>
          ) : null}
        </div>

        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="rp-website">Ne pas remplir ce champ</label>
          <input id="rp-website" tabIndex={-1} autoComplete="off" {...register("website")} />
        </div>
        <input type="hidden" {...register("captchaToken")} />

        {turnstileSiteKey && (
          <Turnstile siteKey={turnstileSiteKey} onToken={onToken} resetSignal={captchaReset} />
        )}

        <p className="text-brand-gray-dark/70 text-xs">
          Aucun paiement n&apos;est demandé en ligne. Voir notre{" "}
          <a href="/confidentialite" className="underline">
            politique de confidentialité
          </a>
          .
        </p>
        {serverError ? (
          <FormMessage tone="error" ref={serverRef}>
            {serverError}
          </FormMessage>
        ) : null}
        <Button type="submit" size="lg" className="h-12 text-base">
          {pending ? "Envoi…" : "Réserver la pièce"}
        </Button>
      </fieldset>
    </form>
  );
}
