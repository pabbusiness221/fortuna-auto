"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useReveal } from "@/components/forms/use-reveal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { submitContact } from "@/features/contact/actions";
import { contactSchema, type ContactInput, type ContactOutput } from "@/schemas/contact";

import { Turnstile } from "./turnstile";
import { callAction } from "@/lib/call-action";

const textareaClass =
  "border-input bg-background placeholder:text-muted-foreground min-h-36 w-full rounded-md border px-3 py-2 text-base shadow-xs outline-none md:text-sm focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:border-destructive";

/** Formulaire de contact (FA-026), protégé contre le spam (FA-188). */
export function ContactForm({
  defaultSubject,
  turnstileSiteKey,
}: {
  defaultSubject: string;
  turnstileSiteKey: string | undefined;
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
  } = useForm<ContactInput, unknown, ContactOutput>({
    resolver: zodResolver(contactSchema),
    defaultValues: {
      name: "",
      phone: "",
      email: "",
      subject: defaultSubject,
      message: "",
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
        const res = await callAction(() => submitContact(values));
        if (res.ok) reset({ ...values, subject: "", message: "", captchaToken: "" });
        setCaptchaReset((n) => n + 1);
        setResult(
          res.ok
            ? {
                tone: "success",
                text: "Merci, votre message a bien été envoyé. Nous vous recontactons rapidement.",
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
      aria-label="Formulaire de contact"
    >
      {result && !result.server ? (
        <FormMessage tone={result.tone}>{result.text}</FormMessage>
      ) : null}
      <fieldset disabled={pending} className="grid gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField id="contact-name" label="Nom et prénom" error={errors.name?.message}>
            <Input
              {...fieldAria("contact-name", errors.name?.message)}
              autoComplete="name"
              {...register("name")}
            />
          </FormField>
          <FormField
            id="contact-phone"
            label="Téléphone (WhatsApp de préférence)"
            error={errors.phone?.message}
          >
            <Input
              {...fieldAria("contact-phone", errors.phone?.message)}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              {...register("phone")}
            />
          </FormField>
        </div>
        <FormField
          id="contact-email"
          label="Adresse e-mail (facultatif)"
          error={errors.email?.message}
        >
          <Input
            {...fieldAria("contact-email", errors.email?.message)}
            type="email"
            inputMode="email"
            autoComplete="email"
            {...register("email")}
          />
        </FormField>
        <FormField id="contact-subject" label="Objet (facultatif)" error={errors.subject?.message}>
          <Input
            {...fieldAria("contact-subject", errors.subject?.message)}
            {...register("subject")}
          />
        </FormField>
        <FormField id="contact-message" label="Votre message" error={errors.message?.message}>
          <textarea
            {...fieldAria("contact-message", errors.message?.message)}
            className={textareaClass}
            {...register("message")}
          />
        </FormField>

        {/* Champ piège (FA-188) : invisible pour les visiteurs, rempli par les robots. */}
        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="contact-website">Ne pas remplir ce champ</label>
          <input id="contact-website" tabIndex={-1} autoComplete="off" {...register("website")} />
        </div>
        <input type="hidden" {...register("captchaToken")} />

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
          {pending ? "Envoi…" : "Envoyer le message"}
        </Button>
      </fieldset>
    </form>
  );
}
