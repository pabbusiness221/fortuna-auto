"use client";

import { useState } from "react";

import { FormMessage } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { addCustomerNote } from "@/features/customers/actions";

/** FA-114 : note interne ajoutée à la fiche (non modifiable ensuite, tracée au journal). */
export function NoteForm({ customerId }: { customerId: string }) {
  const { feedback, pending, run } = useActionFeedback();
  const [body, setBody] = useState("");

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        run(
          () => addCustomerNote({ customerId, body }),
          () => setBody(""),
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <Label htmlFor="note-body">Nouvelle note interne</Label>
      <textarea
        id="note-body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
        maxLength={2000}
        required
        className="border-input focus-visible:border-ring focus-visible:ring-ring/50 w-full rounded-md border bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm"
      />
      <Button
        type="submit"
        variant="secondary"
        className="justify-self-start"
        disabled={pending || body.trim() === ""}
      >
        {pending ? "Ajout…" : "Ajouter la note"}
      </Button>
    </form>
  );
}
