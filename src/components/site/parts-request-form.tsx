"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useReveal } from "@/components/forms/use-reveal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { submitPartsRequest } from "@/features/parts/actions";
import {
  partsRequestSchema,
  type PartsRequestInput,
  type PartsRequestOutput,
} from "@/schemas/parts";

import { Turnstile } from "./turnstile";
import { callAction } from "@/lib/call-action";

const textareaClass =
  "border-input bg-background placeholder:text-muted-foreground min-h-28 w-full rounded-md border px-3 py-2 text-base shadow-xs outline-none md:text-sm focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:border-destructive";

const DETAILS_HINT =
  "Référence de la pièce, numéro de châssis (VIN) inscrit sur la carte grise, quantité…";

/** Demande de pièce détachée (FA-254), protégée contre le spam comme le contact (FA-188). */
export function PartsRequestForm({
  turnstileSiteKey,
  catalogPart,
}: {
  turnstileSiteKey: string | undefined;
  /** Pièce du catalogue visée (FA-255) : la demande lui est rattachée. */
  catalogPart?: { id: string; name: string; reference: string };
}) {
  // `server` : réponse du serveur, affichée près du bouton et amenée à l'écran. Sinon, résumé
  // des erreurs de saisie en tête (le premier champ fautif reçoit déjà le focus).
  const [result, setResult] = useState<{
    tone: "error" | "success";
    text: string;
    server: boolean;
  } | null>(null);
  const [pending, startTransition] = useTransition();
  const serverRef = useReveal<HTMLParagraphElement>(result?.server ? result : null, !pending);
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
    reset,
    formState: { errors },
  } = useForm<PartsRequestInput, unknown, PartsRequestOutput>({
    resolver: zodResolver(partsRequestSchema),
    defaultValues: {
      name: "",
      phone: "",
      email: "",
      vehicle: "",
      part: catalogPart?.name ?? "",
      details: "",
      partId: catalogPart?.id ?? "",
      website: "",
      elapsedMs: 0,
      captchaToken: "",
    },
  });
  const onToken = useCallback((token: string) => setValue("captchaToken", token), [setValue]);

  const onSubmit = handleSubmit(
    () => {
      setResult(null);
      const values = getValues();
      startTransition(async () => {
        const res = await callAction(() => submitPartsRequest(values));
        if (res.ok) {
          reset({
            ...values,
            part: catalogPart?.name ?? "",
            details: "",
            captchaToken: "",
          });
        }
        setCaptchaReset((n) => n + 1);
        setResult(
          res.ok
            ? {
                tone: "success",
                text: "Merci, votre demande est bien envoyée. Un conseiller vous recontacte avec une proposition.",
                server: true,
              }
            : { tone: "error", text: res.error, server: true },
        );
      });
    },
    () => setResult({ tone: "error", text: "Vérifiez les champs signalés.", server: false }),
  );

  return (
    <form
      onSubmit={(event) => {
        // Temps de remplissage (FA-188), mesuré au moment de l'envoi.
        setValue("elapsedMs", Math.round(performance.now() - mountedAt.current));
        void onSubmit(event);
      }}
      noValidate
      className="grid gap-5"
      aria-label="Demande de pièce détachée"
    >
      {result && !result.server ? (
        <FormMessage tone={result.tone}>{result.text}</FormMessage>
      ) : null}
      <fieldset disabled={pending} className="grid gap-5">
        {catalogPart ? (
          <p className="bg-brand-gray-light rounded-md px-4 py-3 text-sm">
            Pièce du catalogue : <strong>{catalogPart.name}</strong> (réf. {catalogPart.reference}).
            Indiquez votre véhicule : nous vérifions la compatibilité avant de vous répondre.
          </p>
        ) : null}
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField id="parts-vehicle" label="Véhicule concerné" error={errors.vehicle?.message}>
            <Input
              {...fieldAria("parts-vehicle", errors.vehicle?.message)}
              placeholder="ex. Toyota Hilux 2.8 D-4D 2022"
              {...register("vehicle")}
            />
          </FormField>
          <FormField id="parts-part" label="Pièce recherchée" error={errors.part?.message}>
            <Input
              {...fieldAria("parts-part", errors.part?.message)}
              placeholder="ex. plaquettes de frein avant"
              {...register("part")}
            />
          </FormField>
        </div>
        <FormField
          id="parts-details"
          label="Précisions (facultatif)"
          error={errors.details?.message}
          hint={DETAILS_HINT}
        >
          <textarea
            {...fieldAria("parts-details", errors.details?.message, DETAILS_HINT)}
            className={textareaClass}
            {...register("details")}
          />
        </FormField>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField id="parts-name" label="Nom et prénom" error={errors.name?.message}>
            <Input
              {...fieldAria("parts-name", errors.name?.message)}
              autoComplete="name"
              {...register("name")}
            />
          </FormField>
          <FormField
            id="parts-phone"
            label="Téléphone (WhatsApp de préférence)"
            error={errors.phone?.message}
          >
            <Input
              {...fieldAria("parts-phone", errors.phone?.message)}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              {...register("phone")}
            />
          </FormField>
        </div>
        <FormField
          id="parts-email"
          label="Adresse e-mail (facultatif)"
          error={errors.email?.message}
        >
          <Input
            {...fieldAria("parts-email", errors.email?.message)}
            type="email"
            inputMode="email"
            autoComplete="email"
            {...register("email")}
          />
        </FormField>

        {/* Champ piège (FA-188) : invisible pour les visiteurs, rempli par les robots. */}
        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="parts-website">Ne pas remplir ce champ</label>
          <input id="parts-website" tabIndex={-1} autoComplete="off" {...register("website")} />
        </div>
        <input type="hidden" {...register("captchaToken")} />
        <input type="hidden" {...register("partId")} />

        {turnstileSiteKey && (
          <Turnstile siteKey={turnstileSiteKey} onToken={onToken} resetSignal={captchaReset} />
        )}

        <p className="text-brand-gray-dark/70 text-xs">
          Vos coordonnées servent uniquement à vous répondre. Voir notre{" "}
          <a href="/confidentialite" className="underline">
            politique de confidentialité
          </a>
          .
        </p>
        {result?.server ? (
          <FormMessage tone={result.tone} ref={serverRef}>
            {result.text}
          </FormMessage>
        ) : null}
        <Button type="submit" size="lg" className="h-12 text-base">
          {pending ? "Envoi…" : "Envoyer ma demande"}
        </Button>
      </fieldset>
    </form>
  );
}
