"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updatePassword } from "@/features/auth/actions";
import {
  PASSWORD_MIN_LENGTH,
  resetPasswordSchema,
  type ResetPasswordInput,
  type ResetPasswordOutput,
} from "@/schemas/auth";
import { callAction } from "@/lib/call-action";

const HINT = `Au moins ${PASSWORD_MIN_LENGTH} caractères, dont une lettre et un chiffre.`;

export function ResetPasswordForm() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordInput, unknown, ResetPasswordOutput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmation: "" },
  });

  const onSubmit = handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const result = await callAction(() => updatePassword(values));
      if (result && !result.ok) setServerError(result.error);
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      {serverError ? <FormMessage tone="error">{serverError}</FormMessage> : null}

      <FormField
        id="password"
        label="Nouveau mot de passe"
        hint={HINT}
        error={errors.password?.message}
      >
        <Input
          {...fieldAria("password", errors.password?.message, HINT)}
          type="password"
          autoComplete="new-password"
          {...register("password")}
        />
      </FormField>

      <FormField id="confirmation" label="Confirmation" error={errors.confirmation?.message}>
        <Input
          {...fieldAria("confirmation", errors.confirmation?.message)}
          type="password"
          autoComplete="new-password"
          {...register("confirmation")}
        />
      </FormField>

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Enregistrement…" : "Enregistrer"}
      </Button>
    </form>
  );
}
