"use client";

import { useRouter } from "next/navigation";

import { FormMessage } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { issueDocument } from "@/features/documents/actions";
import { documentKindLabels, type DocumentKind } from "@/features/documents/labels";

/**
 * FA-122, FA-206 : émission d'un document numéroté. Le numéro est définitif : la base refuse
 * l'émission tant que les mentions légales (et, pour une facture, la mention fiscale) manquent.
 */
export function IssueDocumentButton({ kind, targetId }: { kind: DocumentKind; targetId: string }) {
  const router = useRouter();
  const { feedback, pending, run } = useActionFeedback();
  return (
    <div className="grid gap-2">
      {feedback?.tone === "error" ? <FormMessage tone="error">{feedback.text}</FormMessage> : null}
      <Button
        type="button"
        variant="secondary"
        className="justify-self-start"
        disabled={pending}
        onClick={() =>
          run(async () => {
            const res = await issueDocument({ kind, targetId });
            if (res.ok && res.data) router.push(`/admin/documents/${res.data.id}`);
            return res;
          })
        }
      >
        {pending ? "Émission…" : `Émettre : ${documentKindLabels[kind].toLowerCase()}`}
      </Button>
    </div>
  );
}
