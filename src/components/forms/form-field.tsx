import type { ReactNode } from "react";

import { Label } from "@/components/ui/label";

/**
 * Champ de formulaire accessible : libellé relié, aide et message d'erreur annoncés par les
 * lecteurs d'écran (aria-describedby / role="alert"). L'enfant reçoit l'`id` donné.
 */
export function FormField({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && !error ? (
        <p id={`${id}-aide`} className="text-muted-foreground text-xs">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-erreur`} role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Attributs ARIA à poser sur le contrôle associé à un FormField. */
export function fieldAria(id: string, error?: string, hint?: string) {
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-erreur` : hint ? `${id}-aide` : undefined,
  } as const;
}

export function FormMessage({
  tone,
  children,
}: {
  tone: "error" | "success";
  children: ReactNode;
}) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={
        tone === "error"
          ? "border-destructive/30 bg-destructive/5 text-destructive rounded-md border px-3 py-2 text-sm"
          : "rounded-md border border-emerald-700/30 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
      }
    >
      {children}
    </p>
  );
}
