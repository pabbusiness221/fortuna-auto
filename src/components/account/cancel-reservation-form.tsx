"use client";

import { useState } from "react";

import { FormMessage } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cancelMyReservation } from "@/features/account/actions";

/** FA-085 : annulation par le client, avant confirmation, avec motif facultatif. */
export function CancelReservationForm({ reservationId }: { reservationId: string }) {
  const { feedback, pending, run } = useActionFeedback();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");

  return (
    <div className="grid gap-3">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      {open ? (
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            run(() => cancelMyReservation({ reservationId, reason }));
          }}
        >
          <Label htmlFor="cancel-reason">Motif (facultatif)</Label>
          <textarea
            id="cancel-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            maxLength={500}
            className="border-input focus-visible:border-ring focus-visible:ring-ring/50 w-full rounded-md border bg-white px-3 py-2 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? "Annulation…" : "Confirmer l'annulation"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Garder ma réservation
            </Button>
          </div>
        </form>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          onClick={() => setOpen(true)}
        >
          Annuler ma demande
        </Button>
      )}
    </div>
  );
}
