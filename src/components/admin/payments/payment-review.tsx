"use client";

import { useState } from "react";

import { FormMessage } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { confirmPayment, rejectPayment } from "@/features/payments/actions";

/**
 * Confirmation ou rejet motivé d'un paiement « En attente » (Comptable, Super administrateur).
 * La confirmation est refusée par la base sans justificatif ni référence de transaction.
 */
export function PaymentReview({ paymentId, hasProof }: { paymentId: string; hasProof: boolean }) {
  const { feedback, pending, run } = useActionFeedback();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");

  return (
    <div className="grid gap-4">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      {hasProof ? null : (
        <p className="text-sm text-amber-900">
          Aucun justificatif ni référence de transaction : la confirmation sera refusée.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={pending || !hasProof}
          onClick={() => run(() => confirmPayment({ paymentId }))}
        >
          Confirmer le paiement
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => setRejecting((v) => !v)}
          aria-expanded={rejecting}
        >
          Rejeter
        </Button>
      </div>
      {rejecting ? (
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            run(() => rejectPayment({ paymentId, reason }));
          }}
        >
          <Label htmlFor="reject-reason">Motif du rejet</Label>
          <textarea
            id="reject-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            maxLength={500}
            required
            className="border-input focus-visible:border-ring focus-visible:ring-ring/50 w-full rounded-md border bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm"
          />
          <Button
            type="submit"
            variant="destructive"
            className="justify-self-start"
            disabled={pending || reason.trim().length < 3}
          >
            Confirmer le rejet
          </Button>
        </form>
      ) : null}
    </div>
  );
}
