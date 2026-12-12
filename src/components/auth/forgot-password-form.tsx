"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requestPasswordReset } from "@/features/auth/actions";
import {
  forgotPasswordSchema,
  type ForgotPasswordInput,
  type ForgotPasswordOutput,
} from "@/schemas/auth";
import { callAction } from "@/lib/call-action";

/** FA-047 : demande de lien de réinitialisation. */
export function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const [result, setResult] = useState<{ tone: "error" | "success"; text: string } | null>(
    searchParams.get("lien") === "invalide"
      ? { tone: "error", text: "Ce lien est invalide ou a expiré. Faites une nouvelle demande." }
      : null,
  );
  const [pending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordInput, unknown, ForgotPasswordOutput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = handleSubmit((values) => {
    setResult(null);
    startTransition(async () => {
      const res = await callAction(() => requestPasswordReset(values));
      setResult(
        res.ok
          ? { tone: "success", text: res.message ?? "Demande envoyée." }
          : { tone: "error", text: res.error },
      );
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      {result ? <FormMessage tone={result.tone}>{result.text}</FormMessage> : null}

      <FormField id="email" label="Adresse e-mail" error={errors.email?.message}>
        <Input
          {...fieldAria("email", errors.email?.message)}
          type="email"
          autoComplete="email"
          inputMode="email"
          {...register("email")}
        />
      </FormField>

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Envoi…" : "Recevoir le lien"}
      </Button>

      <Link
        href="/connexion"
        className="text-brand-gold-deep text-center text-sm underline-offset-4 hover:underline"
      >
        Retour à la connexion
      </Link>
    </form>
  );
}
