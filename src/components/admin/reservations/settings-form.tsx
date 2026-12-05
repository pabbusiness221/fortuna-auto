"use client";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveReservationSettings } from "@/features/reservations/actions";

const TEXTAREA =
  "border-input focus-visible:border-ring focus-visible:ring-ring/50 w-full rounded-md border bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm";

export type ReservationSettingsValues = {
  depositXof: string;
  depositEur: string;
  validityHours: string;
  paymentDelayHours: string;
  cancellationTerms: string;
  refundTerms: string;
};

/**
 * FA-079, FA-080 : montants par défaut, durées et conditions. Un champ vide reste « non
 * configuré » : la réservation en ligne reste fermée sans acompte ni durée de validité.
 */
export function ReservationSettingsForm({ defaults }: { defaults: ReservationSettingsValues }) {
  const { feedback, pending, run } = useActionFeedback();

  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const get = (k: keyof ReservationSettingsValues) => String(data.get(k) ?? "");
        run(() =>
          saveReservationSettings({
            depositXof: get("depositXof"),
            depositEur: get("depositEur"),
            validityHours: get("validityHours"),
            paymentDelayHours: get("paymentDelayHours"),
            cancellationTerms: get("cancellationTerms"),
            refundTerms: get("refundTerms"),
          }),
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-5 sm:grid-cols-2">
        <FormField
          id="set-xof"
          label="Acompte par défaut (FCFA)"
          hint="Appliqué aux véhicules vendus en FCFA sans palier ni montant propre."
        >
          <Input
            {...fieldAria("set-xof", undefined, "hint")}
            name="depositXof"
            inputMode="numeric"
            defaultValue={defaults.depositXof}
          />
        </FormField>
        <FormField
          id="set-eur"
          label="Acompte par défaut (EUR)"
          hint="Appliqué aux véhicules vendus en euros sans palier ni montant propre."
        >
          <Input
            {...fieldAria("set-eur", undefined, "hint")}
            name="depositEur"
            inputMode="decimal"
            defaultValue={defaults.depositEur}
          />
        </FormField>
        <FormField
          id="set-validity"
          label="Validité d'une réservation confirmée (heures)"
          hint="Ex. 72. Le véhicule redevient disponible à l'échéance."
        >
          <Input
            {...fieldAria("set-validity", undefined, "hint")}
            name="validityHours"
            inputMode="numeric"
            defaultValue={defaults.validityHours}
          />
        </FormField>
        <FormField
          id="set-delay"
          label="Délai pour verser l'acompte (heures)"
          hint="Facultatif. Sans délai, une demande acceptée n'expire pas automatiquement."
        >
          <Input
            {...fieldAria("set-delay", undefined, "hint")}
            name="paymentDelayHours"
            inputMode="numeric"
            defaultValue={defaults.paymentDelayHours}
          />
        </FormField>
        <div className="sm:col-span-2">
          <FormField id="set-cancel" label="Conditions d'annulation">
            <textarea
              {...fieldAria("set-cancel")}
              name="cancellationTerms"
              rows={4}
              maxLength={4000}
              defaultValue={defaults.cancellationTerms}
              className={TEXTAREA}
            />
          </FormField>
        </div>
        <div className="sm:col-span-2">
          <FormField id="set-refund" label="Conditions de remboursement de l'acompte">
            <textarea
              {...fieldAria("set-refund")}
              name="refundTerms"
              rows={4}
              maxLength={4000}
              defaultValue={defaults.refundTerms}
              className={TEXTAREA}
            />
          </FormField>
        </div>
        <Button type="submit" className="justify-self-start">
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </fieldset>
    </form>
  );
}
