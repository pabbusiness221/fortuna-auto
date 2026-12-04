"use client";

import { useState } from "react";

import { FormMessage } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/features/auth/session";
import type { BrandWithModels, Category } from "@/features/vehicles/queries";
import {
  createBrand,
  createCategory,
  createModel,
  setReferenceActive,
} from "@/features/vehicles/reference-actions";

/** FA-060, FA-061 : marques, modèles et catégories (désactivation plutôt que suppression). */
export function ReferenceManager({
  brands,
  categories,
}: {
  brands: BrandWithModels[];
  categories: Category[];
}) {
  const { feedback, pending, run } = useActionFeedback();

  return (
    <div className="grid gap-8">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}

      <section aria-labelledby="titre-marques" className="grid gap-4">
        <h2 id="titre-marques" className="text-lg font-semibold">
          Marques et modèles
        </h2>
        <AddForm
          id="nouvelle-marque"
          label="Nouvelle marque"
          disabled={pending}
          onSubmit={(name, reset) => run(() => createBrand({ name }), reset)}
        />
        <ul className="grid gap-3">
          {brands.map((brand) => (
            <li key={brand.id} className="rounded-lg border bg-white p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{brand.name}</p>
                {!brand.is_active ? <Badge variant="outline">Désactivée</Badge> : null}
                <ToggleButton
                  active={brand.is_active}
                  disabled={pending}
                  onToggle={() =>
                    run(() =>
                      setReferenceActive({
                        table: "brands",
                        id: brand.id,
                        active: !brand.is_active,
                      }),
                    )
                  }
                />
              </div>
              <ul className="mt-2 flex flex-wrap gap-2">
                {brand.models.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      disabled={pending}
                      title={m.is_active ? "Cliquer pour désactiver" : "Cliquer pour réactiver"}
                      onClick={() =>
                        run(() =>
                          setReferenceActive({
                            table: "vehicle_models",
                            id: m.id,
                            active: !m.is_active,
                          }),
                        )
                      }
                      className={`rounded-full border px-3 py-1 text-xs ${m.is_active ? "" : "text-muted-foreground line-through"}`}
                    >
                      {m.name}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-3">
                <AddForm
                  id={`modele-${brand.id}`}
                  label={`Nouveau modèle ${brand.name}`}
                  disabled={pending}
                  onSubmit={(name, reset) =>
                    run(() => createModel({ brandId: brand.id, name }), reset)
                  }
                />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="titre-categories" className="grid gap-4">
        <h2 id="titre-categories" className="text-lg font-semibold">
          Catégories
        </h2>
        <ul className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <li key={c.id} className="rounded-full border bg-white px-3 py-1 text-sm">
              {c.name}
            </li>
          ))}
        </ul>
        <AddForm
          id="nouvelle-categorie"
          label="Nouvelle catégorie"
          disabled={pending}
          onSubmit={(name, reset) => run(() => createCategory({ name }), reset)}
        />
      </section>
    </div>
  );
}

function ToggleButton({
  active,
  disabled,
  onToggle,
}: {
  active: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <Button size="xs" variant="ghost" className="ml-auto" disabled={disabled} onClick={onToggle}>
      {active ? "Désactiver" : "Réactiver"}
    </Button>
  );
}

function AddForm({
  id,
  label,
  disabled,
  onSubmit,
}: {
  id: string;
  label: string;
  disabled: boolean;
  onSubmit: (name: string, reset: () => void) => void | Promise<ActionResult>;
}) {
  const [name, setName] = useState("");
  return (
    <form
      className="flex max-w-md gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onSubmit(name.trim(), () => setName(""));
      }}
    >
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Input
        id={id}
        value={name}
        placeholder={label}
        maxLength={80}
        className="h-9"
        onChange={(e) => setName(e.target.value)}
      />
      <Button type="submit" size="sm" variant="secondary" disabled={disabled || !name.trim()}>
        Ajouter
      </Button>
    </form>
  );
}
