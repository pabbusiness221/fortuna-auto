"use client";

import { useState } from "react";

import { ClosedPanel } from "@/components/forms/closed-panel";
import { FormMessage } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { changeReservationStatus } from "@/features/reservations/actions";
import {
  nextStatuses,
  statusActionLabels,
  type ReservationStatus,
} from "@/features/reservations/labels";

const TEXTAREA =
  "border-input focus-visible:border-ring focus-visible:ring-ring/50 w-full rounded-md border bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm";

/** Statuts qui exigent un motif (FA-084, FA-085). */
const NEEDS_REASON: ReservationStatus[] = ["refused", "cancelled"];

/**
 * FA-083 à FA-085 : actions de statut proposées selon le statut courant. La base revérifie la
 * transition, l'acompte encaissé et la disponibilité du véhicule (FA-081, FA-186).
 */
export function ReservationStatusActions({
  reservationId,
  status,
  depositCovered,
}: {
  reservationId: string;
  status: ReservationStatus;
  depositCovered: boolean;
}) {
  const { feedback, pending, run } = useActionFeedback();
  const [target, setTarget] = useState<ReservationStatus | null>(null);
  const [comment, setComment] = useState("");
  const options = nextStatuses(status);

  if (options.length === 0) {
    return <ClosedPanel feedback={feedback}>Aucune action : statut final.</ClosedPanel>;
  }
  const needsReason = target !== null && NEEDS_REASON.includes(target);

  return (
    <div className="grid gap-4">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      {options.includes("confirmed") && !depositCovered ? (
        <p className="text-sm text-amber-900">
          L&apos;acompte n&apos;est pas encore entièrement encaissé et confirmé : la confirmation
          sera refusée.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {options.map((s) => (
          <Button
            key={s}
            type="button"
            variant={NEEDS_REASON.includes(s) ? "outline" : target === s ? "default" : "secondary"}
            disabled={pending}
            aria-pressed={target === s}
            onClick={() => {
              setTarget(s);
              setComment("");
            }}
          >
            {statusActionLabels[s] ?? s}
          </Button>
        ))}
      </div>
      {target ? (
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            run(
              () => changeReservationStatus({ reservationId, status: target, comment }),
              () => {
                setTarget(null);
                setComment("");
              },
            );
          }}
        >
          <Label htmlFor="status-comment">
            {needsReason ? "Motif (obligatoire)" : "Commentaire (facultatif)"}
          </Label>
          <textarea
            id="status-comment"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={2}
            maxLength={500}
            required={needsReason}
            className={TEXTAREA}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              variant={needsReason ? "destructive" : "default"}
              disabled={pending || (needsReason && comment.trim().length === 0)}
            >
              {pending ? "Enregistrement…" : `Valider : ${statusActionLabels[target] ?? target}`}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => setTarget(null)}
            >
              Fermer
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
