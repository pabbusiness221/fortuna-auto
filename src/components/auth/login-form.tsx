"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { signIn } from "@/features/auth/actions";
import { loginSchema, type LoginInput, type LoginOutput } from "@/schemas/auth";
import { callAction } from "@/lib/call-action";

/** FA-045 : formulaire de connexion. La validation définitive est faite par le serveur. */
export function LoginForm() {
  const searchParams = useSearchParams();
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput, unknown, LoginOutput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", next: searchParams.get("suivant") ?? undefined },
  });

  const onSubmit = handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const result = await callAction(() => signIn(values));
      if (result && !result.ok) setServerError(result.error);
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      {searchParams.get("deconnecte") ? (
        <FormMessage tone="success">Vous êtes déconnecté.</FormMessage>
      ) : null}
      {serverError ? <FormMessage tone="error">{serverError}</FormMessage> : null}

      <FormField id="email" label="Adresse e-mail" error={errors.email?.message}>
        <Input
          {...fieldAria("email", errors.email?.message)}
          type="email"
          autoComplete="email"
          inputMode="email"
          {...register("email")}
        />
      </FormField>

      <FormField id="password" label="Mot de passe" error={errors.password?.message}>
        <Input
          {...fieldAria("password", errors.password?.message)}
          type="password"
          autoComplete="current-password"
          {...register("password")}
        />
      </FormField>

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Connexion…" : "Se connecter"}
      </Button>

      <Link
        href="/mot-de-passe-oublie"
        className="text-brand-gold-deep text-center text-sm underline-offset-4 hover:underline"
      >
        Mot de passe oublié ?
      </Link>
    </form>
  );
}
