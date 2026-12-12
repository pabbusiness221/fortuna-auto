"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { inviteStaff } from "@/features/accounts/actions";
import { ROLE_LABELS, STAFF_ROLES } from "@/features/auth/permissions";
import { inviteStaffSchema, type InviteStaffInput, type InviteStaffOutput } from "@/schemas/auth";
import { callAction } from "@/lib/call-action";

/** FA-053 : invitation par e-mail ; la personne choisit elle-même son mot de passe. */
export function InviteStaffForm({ disabled }: { disabled: boolean }) {
  const [result, setResult] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    getValues,
    reset,
    formState: { errors },
  } = useForm<InviteStaffInput, unknown, InviteStaffOutput>({
    resolver: zodResolver(inviteStaffSchema),
    defaultValues: { email: "", fullName: "", role: "sales" },
  });

  const onSubmit = handleSubmit(() => {
    setResult(null);
    startTransition(async () => {
      const res = await callAction(() => inviteStaff(getValues()));
      if (res.ok) reset();
      setResult(
        res.ok
          ? { tone: "success", text: res.message ?? "Invitation envoyée." }
          : { tone: "error", text: res.error },
      );
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      {result ? <FormMessage tone={result.tone}>{result.text}</FormMessage> : null}
      <fieldset disabled={disabled || pending} className="grid gap-5">
        <FormField id="invite-name" label="Nom complet" error={errors.fullName?.message}>
          <Input
            {...fieldAria("invite-name", errors.fullName?.message)}
            {...register("fullName")}
          />
        </FormField>
        <FormField id="invite-email" label="Adresse e-mail" error={errors.email?.message}>
          <Input
            {...fieldAria("invite-email", errors.email?.message)}
            type="email"
            inputMode="email"
            {...register("email")}
          />
        </FormField>
        <FormField id="invite-role" label="Rôle" error={errors.role?.message}>
          <NativeSelect {...fieldAria("invite-role", errors.role?.message)} {...register("role")}>
            {STAFF_ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <Button type="submit">{pending ? "Envoi…" : "Envoyer l'invitation"}</Button>
      </fieldset>
    </form>
  );
}
