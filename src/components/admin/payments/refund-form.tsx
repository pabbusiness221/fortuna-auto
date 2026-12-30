"use client";

import { useState } from "react";

import { ClosedPanel } from "@/components/forms/closed-panel";
import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { refundPayment } from "@/features/payments/actions";
import {
  PAYMENT_METHODS,
  paymentMethodLabels,
  type PaymentMethod,
} from "@/features/payments/labels";

/** FA-121 : remboursement total ou partiel, plafonné au montant restant (contrôlé en base). */
export function RefundForm({
  paymentId,
  maxLabel,
  defaultMethod,
}: {
  paymentId: string;
  /** Montant encore remboursable ; `null` une fois le paiement entièrement remboursé. */
  maxLabel: string | null;
  defaultMethod: PaymentMethod;
}) {
  const { feedback, pending, run } = useActionFeedback();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<string>(defaultMethod);
  const [reason, setReason] = useState("");

  if (maxLabel === null) {
    return <ClosedPanel feedback={feedback}>Paiement entièrement remboursé.</ClosedPanel>;
  }
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        run(
          () => refundPayment({ paymentId, amount, method, reason }),
          () => {
            setAmount("");
            setReason("");
          },
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
        <FormField id="refund-amount" label="Montant" hint={`Au maximum ${maxLabel}.`}>
          <Input
            {...fieldAria("refund-amount", undefined, "hint")}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            required
          />
        </FormField>
        <FormField id="refund-method" label="Moyen de remboursement">
          <NativeSelect
            {...fieldAria("refund-method")}
            value={method}
            onChange={(e) => setMethod(e.target.value)}
          >
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {paymentMethodLabels[m]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <div className="sm:col-span-2">
          <FormField id="refund-reason" label="Motif">
            <Input
              {...fieldAria("refund-reason")}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              required
            />
          </FormField>
        </div>
        <Button type="submit" variant="secondary" className="justify-self-start">
          {pending ? "Enregistrement…" : "Enregistrer le remboursement"}
        </Button>
      </fieldset>
    </form>
  );
}
