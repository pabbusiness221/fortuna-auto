"use client";

import Link from "next/link";
import { useState } from "react";

import { FormMessage } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { linkMessageToCustomer, setMessageHandled } from "@/features/messages/actions";

/** FA-111 : traiter une demande du site, la rattacher à une fiche ou créer la fiche. */
export function MessageActions({
  messageId,
  handled,
  linked,
}: {
  messageId: string;
  handled: boolean;
  linked: boolean;
}) {
  const { feedback, pending, run } = useActionFeedback();
  const [reference, setReference] = useState("");

  return (
    <div className="grid gap-3">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={handled ? "outline" : "default"}
          disabled={pending}
          onClick={() => run(() => setMessageHandled({ messageId, handled: !handled }))}
        >
          {handled ? "Remettre à traiter" : "Marquer comme traitée"}
        </Button>
        {linked ? null : (
          <Button type="button" size="sm" variant="outline" asChild>
            <Link href={`/admin/clients/nouveau?message=${messageId}`}>Créer la fiche client</Link>
          </Button>
        )}
      </div>
      {linked ? null : (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            run(() => linkMessageToCustomer({ messageId, customerReference: reference }));
          }}
        >
          <label htmlFor={`ref-${messageId}`} className="text-muted-foreground text-xs">
            Ou rattacher à la fiche
          </label>
          <Input
            id={`ref-${messageId}`}
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="CLI-2026-00001"
            className="h-8 w-40 text-sm"
          />
          <Button
            type="submit"
            size="sm"
            variant="secondary"
            disabled={pending || reference.trim() === ""}
          >
            Rattacher
          </Button>
        </form>
      )}
    </div>
  );
}
