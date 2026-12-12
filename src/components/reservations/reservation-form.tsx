"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useReveal } from "@/components/forms/use-reveal";
import { Turnstile } from "@/components/site/turnstile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { submitReservation } from "@/features/reservations/actions";
import {
  reservationRequestSchema,
  type ReservationRequestInput,
  type ReservationRequestOutput,
} from "@/schemas/reservation";
import { callAction } from "@/lib/call-action";

const textareaClass =
  "border-input bg-background placeholder:text-muted-foreground min-h-24 w-full rounded-md border px-3 py-2 text-base shadow-xs outline-none md:text-sm focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:border-destructive";

/**
 * Formulaire de réservation (FA-078). Le montant de l'acompte est affiché par la page avant
 * l'envoi ; la disponibilité est revérifiée en base au moment de la soumission (FA-081).
 */
export function ReservationForm({
  vehicleId,
  depositLabel,
  defaults,
  signedIn,
  turnstileSiteKey,
}: {
  vehicleId: string;
  depositLabel: string;
  defaults: { firstName: string; lastName: string; phone: string; email: string };
  signedIn: boolean;
  turnstileSiteKey: string | undefined;
}) {
  // Erreurs de saisie : résumé en tête (le premier champ fautif reçoit le focus). Refus du
  // serveur : message près du bouton, amené à l'écran.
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
    formState: { errors },
  } = useForm<ReservationRequestInput, unknown, ReservationRequestOutput>({
    resolver: zodResolver(reservationRequestSchema),
    defaultValues: {
      vehicleId,
      ...defaults,
      comment: "",
      termsAccepted: false as unknown as true,
      website: "",
      elapsedMs: 0,
      captchaToken: "",
    },
  });
  const onToken = useCallback((token: string) => setValue("captchaToken", token), [setValue]);

  const onSubmit = handleSubmit(
    () => {
      setError(null);
      setServerError(null);
      const values = getValues();
      startTransition(async () => {
        const res = await callAction(() => submitReservation(values));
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
          <CheckCircle2 aria-hidden className="size-6" /> Demande enregistrée
        </p>
        <p className="text-sm text-emerald-950">
          Votre référence : <strong className="font-mono">{reference}</strong>. Notre équipe vérifie
          la disponibilité et vous recontacte rapidement pour les modalités de l&apos;acompte (
          {depositLabel}). Le véhicule n&apos;est réservé qu&apos;après confirmation de
          l&apos;acompte.
        </p>
        <p className="text-sm text-emerald-950">
          {signedIn ? (
            <Link href="/compte" className="font-medium underline underline-offset-4">
              Suivre ma réservation dans mon espace client
            </Link>
          ) : (
            <>
              Pour suivre votre demande en ligne,{" "}
              <Link href="/inscription" className="font-medium underline underline-offset-4">
                accédez à l&apos;espace client
              </Link>{" "}
              avec l&apos;adresse e-mail indiquée.
            </>
          )}
        </p>
      </div>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        // Temps de remplissage (FA-188), mesuré au moment de l'envoi.
        setValue("elapsedMs", Math.round(performance.now() - mountedAt.current));
        void onSubmit(event);
      }}
      noValidate
      className="grid gap-5"
      aria-label="Formulaire de réservation"
    >
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField id="res-first" label="Prénom" error={errors.firstName?.message}>
            <Input
              {...fieldAria("res-first", errors.firstName?.message)}
              autoComplete="given-name"
              {...register("firstName")}
            />
          </FormField>
          <FormField id="res-last" label="Nom" error={errors.lastName?.message}>
            <Input
              {...fieldAria("res-last", errors.lastName?.message)}
              autoComplete="family-name"
              {...register("lastName")}
            />
          </FormField>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            id="res-phone"
            label="Téléphone (WhatsApp de préférence)"
            error={errors.phone?.message}
          >
            <Input
              {...fieldAria("res-phone", errors.phone?.message)}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              {...register("phone")}
            />
          </FormField>
          <FormField
            id="res-email"
            label="Adresse e-mail (facultatif)"
            error={errors.email?.message}
            hint="Pour recevoir les confirmations et suivre la demande en ligne."
          >
            <Input
              {...fieldAria("res-email", errors.email?.message, "aide")}
              type="email"
              inputMode="email"
              autoComplete="email"
              {...register("email")}
            />
          </FormField>
        </div>
        <FormField
          id="res-comment"
          label="Commentaire (facultatif)"
          error={errors.comment?.message}
        >
          <textarea
            {...fieldAria("res-comment", errors.comment?.message)}
            className={textareaClass}
            {...register("comment")}
          />
        </FormField>

        <div className="grid gap-1">
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              className="accent-brand-gold mt-0.5 size-4"
              aria-invalid={errors.termsAccepted ? true : undefined}
              aria-describedby={errors.termsAccepted ? "res-terms-erreur" : undefined}
              {...register("termsAccepted")}
            />
            <span>
              J&apos;accepte les{" "}
              <a href="/conditions" target="_blank" className="underline underline-offset-4">
                conditions de réservation
              </a>{" "}
              et le versement d&apos;un acompte de <strong>{depositLabel}</strong> pour confirmer la
              réservation.
            </span>
          </label>
          {errors.termsAccepted ? (
            <p id="res-terms-erreur" role="alert" className="text-destructive text-sm">
              {errors.termsAccepted.message}
            </p>
          ) : null}
        </div>

        {/* Champ piège (FA-188) : invisible pour les visiteurs, rempli par les robots. */}
        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="res-website">Ne pas remplir ce champ</label>
          <input id="res-website" tabIndex={-1} autoComplete="off" {...register("website")} />
        </div>
        <input type="hidden" {...register("captchaToken")} />

        {turnstileSiteKey && (
          <Turnstile siteKey={turnstileSiteKey} onToken={onToken} resetSignal={captchaReset} />
        )}

        <p className="text-brand-gray-dark/70 text-xs">
          Aucun paiement n&apos;est demandé en ligne : les modalités de l&apos;acompte vous sont
          communiquées par notre équipe. Voir notre{" "}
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
        {/* Libellé long : retour à la ligne permis sur petit écran (audit BUG-004, FA-262). */}
        <Button
          type="submit"
          size="lg"
          className="h-auto min-h-12 py-2 text-base whitespace-normal sm:whitespace-nowrap"
        >
          {pending ? "Envoi…" : "Envoyer ma demande de réservation"}
        </Button>
      </fieldset>
    </form>
  );
}
