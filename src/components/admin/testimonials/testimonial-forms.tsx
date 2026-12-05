"use client";

import { useRef, useState } from "react";

import { TEXTAREA } from "@/components/brokerage/criteria-fields";
import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  archiveTestimonial,
  saveTestimonial,
  setTestimonialPublished,
} from "@/features/testimonials/actions";
import type { StaffTestimonial } from "@/features/testimonials/queries";

const field = (data: FormData, key: string) => String(data.get(key) ?? "");

/** Ajout ou modification d'un témoignage réel (accord du client recueilli au préalable). */
export function TestimonialForm({
  testimonial,
  onDone,
}: {
  testimonial?: StaffTestimonial;
  onDone?: () => void;
}) {
  const { feedback, pending, run } = useActionFeedback();
  const formRef = useRef<HTMLFormElement>(null);
  const p = testimonial ? `tem-${testimonial.id}` : "tem-new";
  return (
    <form
      ref={formRef}
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(
          () =>
            saveTestimonial({
              id: testimonial?.id ?? "",
              authorName: field(data, "authorName"),
              authorCity: field(data, "authorCity"),
              body: field(data, "body"),
              rating: field(data, "rating"),
              position: field(data, "position"),
              published: data.get("published") === "on",
            }),
          () => {
            if (!testimonial) formRef.current?.reset();
            onDone?.();
          },
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
        <FormField id={`${p}-author`} label="Auteur" hint="Prénom et initiale, avec son accord.">
          <Input
            {...fieldAria(`${p}-author`, undefined, "hint")}
            name="authorName"
            required
            maxLength={120}
            defaultValue={testimonial?.author_name ?? ""}
          />
        </FormField>
        <FormField id={`${p}-city`} label="Ville (facultatif)">
          <Input
            {...fieldAria(`${p}-city`)}
            name="authorCity"
            maxLength={80}
            defaultValue={testimonial?.author_city ?? ""}
          />
        </FormField>
        <div className="sm:col-span-2">
          <FormField id={`${p}-body`} label="Témoignage">
            <textarea
              {...fieldAria(`${p}-body`)}
              name="body"
              required
              rows={4}
              maxLength={1000}
              defaultValue={testimonial?.body ?? ""}
              className={TEXTAREA}
            />
          </FormField>
        </div>
        <FormField id={`${p}-rating`} label="Note (facultatif)">
          <NativeSelect
            {...fieldAria(`${p}-rating`)}
            name="rating"
            defaultValue={testimonial?.rating ? String(testimonial.rating) : ""}
          >
            <option value="">Sans note</option>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n} / 5
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id={`${p}-position`} label="Ordre d'affichage" hint="Le plus petit d'abord.">
          <Input
            {...fieldAria(`${p}-position`, undefined, "hint")}
            name="position"
            inputMode="numeric"
            defaultValue={String(testimonial?.position ?? 0)}
          />
        </FormField>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            name="published"
            defaultChecked={testimonial?.is_published ?? false}
            className="accent-brand-gold size-4"
          />
          Publier sur le site
        </label>
        <Button type="submit" className="justify-self-start">
          {testimonial ? "Enregistrer" : "Ajouter le témoignage"}
        </Button>
      </fieldset>
    </form>
  );
}

/** Publication, modification et archivage d'un témoignage de la liste. */
export function TestimonialActions({ testimonial }: { testimonial: StaffTestimonial }) {
  const { feedback, pending, run } = useActionFeedback();
  const [editing, setEditing] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  return (
    <div className="grid gap-2">
      {feedback?.tone === "error" ? <FormMessage tone="error">{feedback.text}</FormMessage> : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={pending}
          onClick={() =>
            run(() => setTestimonialPublished(testimonial.id, !testimonial.is_published))
          }
        >
          {testimonial.is_published ? "Retirer du site" : "Publier"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-expanded={editing}
          onClick={() => setEditing((v) => !v)}
        >
          Modifier
        </Button>
        {confirmArchive ? (
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={pending}
            onClick={() => run(() => archiveTestimonial(testimonial.id))}
          >
            Confirmer l&apos;archivage
          </Button>
        ) : (
          <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmArchive(true)}>
            Archiver
          </Button>
        )}
      </div>
      {editing ? (
        <div className="rounded-lg border p-4">
          <TestimonialForm testimonial={testimonial} onDone={() => setEditing(false)} />
        </div>
      ) : null}
    </div>
  );
}
