"use client";

import { FormMessage } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { claimMyRecords } from "@/features/account/actions";

/** FA-198 : rattache les demandes faites sans compte avec l'adresse e-mail vérifiée du compte. */
export function ClaimRecordsButton() {
  const { feedback, pending, run } = useActionFeedback();
  return (
    <div className="grid gap-2">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="justify-self-start"
        disabled={pending}
        onClick={() => run(() => claimMyRecords())}
      >
        {pending ? "Recherche…" : "Retrouver mes demandes"}
      </Button>
    </div>
  );
}
