"use client";

import { useState } from "react";

import { FormMessage } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { mergeCustomers } from "@/features/customers/actions";

/**
 * FA-191 : fusion d'un doublon (source) dans la fiche principale (cible). Action définitive,
 * donc confirmée en deux temps ; la base refuse la fusion de deux fiches liées à un compte.
 */
export function MergeButton({
  sourceId,
  targetId,
  sourceLabel,
}: {
  sourceId: string;
  targetId: string;
  sourceLabel: string;
}) {
  const { feedback, pending, run } = useActionFeedback();
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="grid gap-2">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>
            Fusionner {sourceLabel} dans cette fiche ? Son historique y sera regroupé et elle ne
            sera plus modifiable.
          </span>
          <Button
            type="button"
            size="sm"
            disabled={pending}
            onClick={() => run(() => mergeCustomers({ sourceId, targetId }))}
          >
            {pending ? "Fusion…" : "Confirmer la fusion"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => setConfirming(false)}
          >
            Annuler
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="justify-self-start"
          onClick={() => setConfirming(true)}
        >
          Fusionner dans cette fiche
        </Button>
      )}
    </div>
  );
}
