"use client";

import { useState } from "react";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requestCustomerCode, verifyCustomerCode } from "@/features/account/actions";

/**
 * Espace client (FA-195, FA-196) : connexion ou création de compte sans mot de passe. Étape 1,
 * l'adresse e-mail ; étape 2, le code reçu. Le lien contenu dans l'e-mail fonctionne aussi.
 */
export function CustomerCodeForm({ next }: { next?: string }) {
  const { feedback, pending, run, setFeedback } = useActionFeedback();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [token, setToken] = useState("");

  if (step === "code") {
    return (
      <form
        className="grid gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          run(() => verifyCustomerCode({ email, token, next }));
        }}
      >
        {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
        <p className="text-sm">
          Saisissez le code envoyé à <strong>{email}</strong>. Pensez à vérifier les courriers
          indésirables.
        </p>
        <FormField id="otp-code" label="Code reçu par e-mail">
          <Input
            {...fieldAria("otp-code")}
            value={token}
            onChange={(e) => setToken(e.target.value.replace(/\D/g, ""))}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={10}
            className="text-center font-mono text-lg tracking-[0.4em]"
            autoFocus
          />
        </FormField>
        <Button type="submit" disabled={pending || token.length < 6}>
          {pending ? "Vérification…" : "Accéder à mon espace"}
        </Button>
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <button
            type="button"
            className="underline underline-offset-4"
            onClick={() => {
              setFeedback(null);
              setToken("");
              setStep("email");
            }}
          >
            Changer d&apos;adresse
          </button>
          <button
            type="button"
            className="underline underline-offset-4"
            disabled={pending}
            onClick={() => run(() => requestCustomerCode({ email, fullName }))}
          >
            Renvoyer un code
          </button>
        </div>
      </form>
    );
  }

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        run(
          () => requestCustomerCode({ email, fullName }),
          () => setStep("code"),
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <FormField id="otp-email" label="Adresse e-mail">
        <Input
          {...fieldAria("otp-email")}
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </FormField>
      <FormField
        id="otp-name"
        label="Nom et prénom (première visite)"
        hint="Facultatif si vous avez déjà un compte."
      >
        <Input
          {...fieldAria("otp-name", undefined, "aide")}
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
        />
      </FormField>
      <Button type="submit" disabled={pending || email.trim() === ""}>
        {pending ? "Envoi…" : "Recevoir mon code"}
      </Button>
      <p className="text-muted-foreground text-xs">
        Utilisez l&apos;adresse indiquée lors de vos demandes : elles seront automatiquement
        rattachées à votre compte.
      </p>
    </form>
  );
}
