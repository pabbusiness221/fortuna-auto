"use client";

import { FormMessage } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { changePartPublication, deleteDraftSparePart } from "@/features/parts/admin-actions";
import { PUBLICATION_TRANSITIONS, type PublicationStatus } from "@/features/vehicles/status";

const ACTION_LABELS: Record<Exclude<PublicationStatus, "draft">, string> = {
  published: "Publier au catalogue",
  unpublished: "Retirer du catalogue",
  archived: "Archiver",
};

/** FA-255 : publication de la pièce. Les transitions sont vérifiées en base. */
export function PartStatusPanel({
  partId,
  publication,
  imageCount,
  canDelete,
}: {
  partId: string;
  publication: PublicationStatus;
  imageCount: number;
  canDelete: boolean;
}) {
  const { feedback, pending, run } = useActionFeedback();

  if (publication === "archived") {
    return (
      <p className="text-muted-foreground text-sm">
        Pièce archivée : la fiche et les photos sont figées et elle n&apos;apparaît plus au
        catalogue.
      </p>
    );
  }

  const targets = PUBLICATION_TRANSITIONS[publication].filter(
    (t): t is Exclude<PublicationStatus, "draft"> => t !== "draft",
  );

  return (
    <div className="grid gap-4">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      {publication !== "published" && imageCount === 0 ? (
        <p className="text-xs text-amber-800">Conseil : ajoutez une photo avant de publier.</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {targets.map((target) => (
          <Button
            key={target}
            type="button"
            size="sm"
            variant={target === "archived" ? "outline" : "default"}
            disabled={pending}
            onClick={() => {
              if (
                target === "archived" &&
                !window.confirm(
                  "Archiver cette pièce ? L'archivage est définitif : la fiche ne sera plus modifiable.",
                )
              ) {
                return;
              }
              run(() => changePartPublication({ partId, status: target }));
            }}
          >
            {ACTION_LABELS[target]}
          </Button>
        ))}
      </div>
      {canDelete && publication === "draft" ? (
        <Button
          type="button"
          variant="destructive"
          size="sm"
          className="justify-self-start"
          disabled={pending}
          onClick={() => {
            if (window.confirm("Supprimer définitivement ce brouillon et ses photos ?")) {
              run(() => deleteDraftSparePart(partId));
            }
          }}
        >
          Supprimer le brouillon
        </Button>
      ) : null}
    </div>
  );
}
