"use client";

import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { Turnstile } from "@/components/site/turnstile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { submitBrokerageRequest } from "@/features/brokerage/actions";
import type { BrokerageKind } from "@/features/brokerage/labels";
import type { OriginCountry } from "@/features/imports/reference-queries";
import { brokerageRequestSchema, type BrokerageRequestInput } from "@/schemas/brokerage";

import { CriteriaFields, criteriaFromForm } from "./criteria-fields";
import { callAction } from "@/lib/call-action";

/** Identifiant du contrôle de chaque champ visible (pour y porter l'erreur et le focus). */
const FIELD_IDS: Record<string, string> = {
  firstName: "crt-first",
  lastName: "crt-last",
  phone: "crt-phone",
  email: "crt-email",
  kind: "crt-kind",
  brand: "crt-brand",
  model: "crt-model",
  yearMin: "crt-yearMin",
  yearMax: "crt-yearMax",
  budget: "crt-budget",
  budgetCurrency: "crt-budgetCurrency",
  condition: "crt-condition",
  fuel: "crt-fuel",
  transmission: "crt-transmission",
  originCountry: "crt-originCountry",
  comments: "crt-comments",
};

/** Nom du champ visé par une erreur de validation (les critères sont imbriqués sous `criteria`). */
function issueField(path: readonly PropertyKey[]): string | null {
  const name = path[0] === "criteria" ? path[1] : path[0];
  return typeof name === "string" && name in FIELD_IDS ? name : null;
}

/**
 * Contrôle dans le navigateur avec le même schéma que le serveur (audit BUG-006, FA-266) : toutes
 * les erreurs sont signalées en une fois, sans attendre un aller-retour par champ.
 */
export function validateBrokerageRequest(input: BrokerageRequestInput): Record<string, string> {
  const parsed = brokerageRequestSchema.safeParse(input);
  if (parsed.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const field = issueField(issue.path);
    if (field && !(field in errors)) errors[field] = issue.message;
  }
  return errors;
}

/**
 * Formulaire public de courtage (FA-089) ou d'importation (FA-246), avec ou sans compte client.
 * `kind` choisit le type proposé par défaut : le visiteur peut le changer dans le formulaire.
 */
export function BrokerageRequestForm({
  countries,
  defaults,
  kind = "search",
  signedIn,
  turnstileSiteKey,
}: {
  countries: OriginCountry[];
  kind?: BrokerageKind;
  defaults: { firstName: string; lastName: string; phone: string; email: string };
  signedIn: boolean;
  turnstileSiteKey: string | undefined;
}) {
  // Erreur générale (affichée au-dessus du bouton) et erreurs des champs (sous chacun d'eux).
  const [error, setError] = useState<{
    message: string | null;
    fields: Record<string, string>;
  } | null>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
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

  // Le formulaire est long : l'erreur doit être vue. On amène le champ fautif (ou le message)
  // à l'écran et on y place le focus, sinon le visiteur croit que rien ne se passe.
  // Attendre la fin de l'envoi : un champ encore désactivé ne peut pas recevoir le focus.
  useEffect(() => {
    if (!error || pending) return;
    // Premier champ fautif dans l'ordre du formulaire, sinon le message général.
    const first = Object.keys(FIELD_IDS).find((name) => name in error.fields);
    const target = first ? document.getElementById(FIELD_IDS[first]) : errorRef.current;
    target?.scrollIntoView({ block: "center", behavior: "smooth" });
    target?.focus({ preventScroll: true });
  }, [error, pending]);
  const fieldError = (name: string) => error?.fields[name];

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
          recontacte rapidement pour préciser votre demande.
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
      aria-label={kind === "import" ? "Demande d'importation" : "Demande de courtage"}
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const get = (k: string) => String(data.get(k) ?? "");
        const input: BrokerageRequestInput = {
          firstName: get("firstName"),
          lastName: get("lastName"),
          phone: get("phone"),
          email: get("email"),
          criteria: criteriaFromForm(data),
          website: get("website"),
          elapsedMs: Math.round(performance.now() - mountedAt.current),
          captchaToken: token.current,
        };
        const invalid = validateBrokerageRequest(input);
        if (Object.keys(invalid).length > 0) {
          setError({ message: null, fields: invalid });
          return;
        }
        setError(null);
        startTransition(async () => {
          const res = await callAction(() => submitBrokerageRequest(input));
          setCaptchaReset((n) => n + 1);
          if (res.ok) setReference(res.reference);
          else {
            const field = "field" in res && res.field && res.field in FIELD_IDS ? res.field : null;
            setError(
              field
                ? { message: null, fields: { [field]: res.error } }
                : { message: res.error, fields: {} },
            );
          }
        });
      }}
    >
      <fieldset disabled={pending} className="grid gap-5">
        <legend className="sr-only">Vos coordonnées</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField id="crt-first" label="Prénom" error={fieldError("firstName")}>
            <Input
              {...fieldAria("crt-first", fieldError("firstName"))}
              name="firstName"
              autoComplete="given-name"
              defaultValue={defaults.firstName}
              required
            />
          </FormField>
          <FormField id="crt-last" label="Nom" error={fieldError("lastName")}>
            <Input
              {...fieldAria("crt-last", fieldError("lastName"))}
              name="lastName"
              autoComplete="family-name"
              defaultValue={defaults.lastName}
              required
            />
          </FormField>
          <FormField
            id="crt-phone"
            label="Téléphone (WhatsApp de préférence)"
            error={fieldError("phone")}
          >
            <Input
              {...fieldAria("crt-phone", fieldError("phone"))}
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
            error={fieldError("email")}
          >
            <Input
              {...fieldAria("crt-email", fieldError("email"), "hint")}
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
        <CriteriaFields
          idPrefix="crt"
          countries={countries}
          defaults={{ kind }}
          errors={error?.fields}
        />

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
        {error?.message ? (
          <FormMessage tone="error" ref={errorRef}>
            {error.message}
          </FormMessage>
        ) : null}
        <Button type="submit" size="lg" className="h-12 text-base">
          {pending ? "Envoi…" : "Envoyer ma demande"}
        </Button>
      </fieldset>
    </form>
  );
}
