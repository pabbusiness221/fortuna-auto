"use client";

import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { Turnstile } from "@/components/site/turnstile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { submitBrokerageRequest } from "@/features/brokerage/actions";
import type { OriginCountry } from "@/features/imports/reference-queries";

import { CriteriaFields, criteriaFromForm } from "./criteria-fields";

/** Formulaire public de courtage (FA-089), avec ou sans compte client. */
export function BrokerageRequestForm({
  countries,
  defaults,
  signedIn,
  turnstileSiteKey,
}: {
  countries: OriginCountry[];
  defaults: { firstName: string; lastName: string; phone: string; email: string };
  signedIn: boolean;
  turnstileSiteKey: string | undefined;
}) {
  const [error, setError] = useState<string | null>(null);
  const [reference, setReference] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [captchaReset, setCaptchaReset] = useState(0);
  const token = useRef("");
  const mountedAt = useRef(0);
  useEffect(() => {
    mountedAt.current = performance.now();
  }, []);
  const onToken = useCallback((t: string) => {
    token.current = t;
  }, []);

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
          Votre référence : <strong className="font-mono">{reference}</strong>. Un conseiller vous
          recontacte rapidement pour préciser votre recherche.
        </p>
        <p className="text-sm text-emerald-950">
          {signedIn ? (
            <Link href="/compte" className="font-medium underline underline-offset-4">
              Suivre ma demande dans mon espace client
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
      noValidate
      aria-label="Demande de courtage"
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const get = (k: string) => String(data.get(k) ?? "");
        setError(null);
        startTransition(async () => {
          const res = await submitBrokerageRequest({
            firstName: get("firstName"),
            lastName: get("lastName"),
            phone: get("phone"),
            email: get("email"),
            criteria: criteriaFromForm(data),
            website: get("website"),
            elapsedMs: Math.round(performance.now() - mountedAt.current),
            captchaToken: token.current,
          });
          setCaptchaReset((n) => n + 1);
          if (res.ok) setReference(res.reference);
          else setError(res.error);
        });
      }}
    >
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-5">
        <legend className="sr-only">Vos coordonnées</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField id="crt-first" label="Prénom">
            <Input
              {...fieldAria("crt-first")}
              name="firstName"
              autoComplete="given-name"
              defaultValue={defaults.firstName}
              required
            />
          </FormField>
          <FormField id="crt-last" label="Nom">
            <Input
              {...fieldAria("crt-last")}
              name="lastName"
              autoComplete="family-name"
              defaultValue={defaults.lastName}
              required
            />
          </FormField>
          <FormField id="crt-phone" label="Téléphone (WhatsApp de préférence)">
            <Input
              {...fieldAria("crt-phone")}
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              defaultValue={defaults.phone}
              required
            />
          </FormField>
          <FormField
            id="crt-email"
            label="Adresse e-mail (facultatif)"
            hint="Pour suivre la demande en ligne."
          >
            <Input
              {...fieldAria("crt-email", undefined, "hint")}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              defaultValue={defaults.email}
            />
          </FormField>
        </div>
      </fieldset>
      <fieldset disabled={pending} className="grid gap-5">
        <legend className="text-brand-black mb-1 font-semibold">Le véhicule recherché</legend>
        <CriteriaFields idPrefix="crt" countries={countries} />

        {/* Champ piège (FA-188) : invisible pour les visiteurs, rempli par les robots. */}
        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="crt-website">Ne pas remplir ce champ</label>
          <input id="crt-website" name="website" tabIndex={-1} autoComplete="off" />
        </div>
        {turnstileSiteKey && (
          <Turnstile siteKey={turnstileSiteKey} onToken={onToken} resetSignal={captchaReset} />
        )}
        <p className="text-brand-gray-dark/70 text-xs">
          La recherche est sans engagement. Voir notre{" "}
          <a href="/confidentialite" className="underline">
            politique de confidentialité
          </a>
          .
        </p>
        <Button type="submit" size="lg" className="h-12 text-base">
          {pending ? "Envoi…" : "Envoyer ma demande"}
        </Button>
      </fieldset>
    </form>
  );
}
