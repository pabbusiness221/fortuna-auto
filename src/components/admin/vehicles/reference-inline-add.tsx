"use client";

import { useId, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/features/auth/session";
import { callAction } from "@/lib/call-action";

type Saved = { id: string; name: string };

/**
 * Saisie libre d'une marque ou d'un modèle absent de la liste (FA-241). Le nom est enregistré
 * dans le référentiel dès la validation, puis sélectionné dans la fiche.
 */
export function ReferenceInlineAdd({
  label,
  placeholder,
  save,
  onSaved,
  onCancel,
}: {
  /** Libellé du champ, ex. « Nouvelle marque ». */
  label: string;
  placeholder?: string;
  save: (name: string) => Promise<ActionResult<Saved>>;
  onSaved: (saved: Saved) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    const value = name.trim();
    if (!value) {
      setError("Saisissez le nom.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await callAction(() => save(value));
      if (res.ok && res.data) {
        onSaved(res.data);
      } else {
        setError(res.ok ? "Enregistrement refusé." : res.error);
      }
    });
  }

  return (
    <div className="bg-brand-gray-light grid gap-2 rounded-md border p-3">
      <label htmlFor={id} className="text-xs font-semibold">
        {label}
      </label>
      <Input
        id={id}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          // Entrée enregistre le nom sans soumettre toute la fiche.
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          }
        }}
        placeholder={placeholder}
        maxLength={80}
        autoFocus
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-erreur` : undefined}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={submit} disabled={pending}>
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel} disabled={pending}>
          Annuler
        </Button>
      </div>
      {error ? (
        <p id={`${id}-erreur`} role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}
