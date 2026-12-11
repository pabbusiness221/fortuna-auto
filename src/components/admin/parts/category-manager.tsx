"use client";

import { useState } from "react";

import { FormMessage } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createPartCategory, updatePartCategory } from "@/features/parts/admin-actions";
import type { PartCategory } from "@/features/parts/admin-queries";

/** FA-255 : catégories du catalogue des pièces. Une catégorie se désactive, sans suppression. */
export function CategoryManager({
  categories,
  readOnly,
}: {
  categories: PartCategory[];
  readOnly: boolean;
}) {
  const { feedback, pending, run } = useActionFeedback();
  const [name, setName] = useState("");

  return (
    <div className="grid gap-6">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      {readOnly ? null : (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () => createPartCategory(name),
              () => setName(""),
            );
          }}
        >
          <div className="grid gap-1">
            <label htmlFor="nouvelle-categorie" className="text-sm font-medium">
              Nouvelle catégorie
            </label>
            <Input
              id="nouvelle-categorie"
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              className="w-64"
            />
          </div>
          <Button type="submit" disabled={pending || name.trim().length < 2}>
            Ajouter
          </Button>
        </form>
      )}
      <ul className="grid gap-2">
        {categories.map((c) => (
          <CategoryRow key={c.id} category={c} readOnly={readOnly} />
        ))}
      </ul>
    </div>
  );
}

function CategoryRow({ category, readOnly }: { category: PartCategory; readOnly: boolean }) {
  const { feedback, pending, run } = useActionFeedback();
  const [name, setName] = useState(category.name);
  const id = `categorie-${category.id}`;
  return (
    <li className="grid gap-1 rounded-lg border bg-white p-3">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="sr-only">
          Nom de la catégorie
        </label>
        <Input
          id={id}
          value={name}
          maxLength={60}
          disabled={readOnly || pending}
          onChange={(e) => setName(e.target.value)}
          className="h-9 w-64"
        />
        {category.is_active ? null : (
          <span className="text-muted-foreground text-xs">Désactivée</span>
        )}
        {readOnly ? null : (
          <div className="ml-auto flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={pending || name.trim() === category.name}
              onClick={() =>
                run(() =>
                  updatePartCategory({
                    categoryId: category.id,
                    name,
                    isActive: category.is_active,
                  }),
                )
              }
            >
              Renommer
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() =>
                run(() =>
                  updatePartCategory({
                    categoryId: category.id,
                    name: category.name,
                    isActive: !category.is_active,
                  }),
                )
              }
            >
              {category.is_active ? "Désactiver" : "Réactiver"}
            </Button>
          </div>
        )}
      </div>
      {feedback?.tone === "error" ? (
        <p role="alert" className="text-destructive text-xs">
          {feedback.text}
        </p>
      ) : null}
    </li>
  );
}
