"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateOwnProfile } from "@/features/accounts/actions";
import { profileSchema, type ProfileInput, type ProfileOutput } from "@/schemas/auth";
import { callAction } from "@/lib/call-action";

const PHONE_HINT = "Numéro sénégalais (78 181 30 43) ou international (+33…).";

export function ProfileForm({ defaultValues }: { defaultValues: ProfileInput }) {
  const [result, setResult] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<ProfileInput, unknown, ProfileOutput>({
    resolver: zodResolver(profileSchema),
    defaultValues,
  });

  const onSubmit = handleSubmit(() => {
    setResult(null);
    startTransition(async () => {
      // Saisie d'origine envoyée : le serveur revalide et normalise lui-même (E.164).
      const res = await callAction(() => updateOwnProfile(getValues()));
      setResult(
        res.ok
          ? { tone: "success", text: res.message ?? "Enregistré." }
          : { tone: "error", text: res.error },
      );
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      {result ? <FormMessage tone={result.tone}>{result.text}</FormMessage> : null}
      <FormField id="fullName" label="Nom complet" error={errors.fullName?.message}>
        <Input
          {...fieldAria("fullName", errors.fullName?.message)}
          autoComplete="name"
          {...register("fullName")}
        />
      </FormField>
      <FormField id="phone" label="Téléphone" hint={PHONE_HINT} error={errors.phone?.message}>
        <Input
          {...fieldAria("phone", errors.phone?.message, PHONE_HINT)}
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          {...register("phone")}
        />
      </FormField>
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Enregistrement…" : "Enregistrer"}
      </Button>
    </form>
  );
}
