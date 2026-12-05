"use client";

import { useRouter } from "next/navigation";

import { RateSelect, type RateOption } from "@/components/admin/rate-select";
import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { recordPayment } from "@/features/payments/actions";
import { PAYMENT_METHODS, paymentMethodLabels } from "@/features/payments/labels";

const TEXTAREA =
  "border-input focus-visible:border-ring focus-visible:ring-ring/50 w-full rounded-md border bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm";

/**
 * FA-192 : enregistrement d'un paiement manuel, toujours « En attente ». Le justificatif
 * (ou la référence de transaction) sera exigé pour la confirmation.
 */
export function RecordPaymentForm({
  operationReference,
  today,
  currencies = [],
  rates = [],
}: {
  operationReference?: string;
  today: string;
  /** FA-124 : devises et taux proposés aux rôles qui lisent les taux (sinon devise de l'opération). */
  currencies?: string[];
  rates?: RateOption[];
}) {
  const router = useRouter();
  const { feedback, pending, run } = useActionFeedback();

  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(async () => {
          const res = await recordPayment(data);
          if (res.ok && res.data) router.push(`/admin/paiements/${res.data.id}`);
          return res;
        });
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-5 sm:grid-cols-2">
        <FormField id="pay-operation" label="Réservation ou vente" hint="Référence RES-… ou VTE-….">
          <Input
            {...fieldAria("pay-operation", undefined, "hint")}
            name="operationReference"
            defaultValue={operationReference}
            placeholder="RES-2026-00001"
            required
            className="uppercase"
          />
        </FormField>
        <FormField id="pay-amount" label="Montant" hint="Ex. 500000 ou 1250,50">
          <Input
            {...fieldAria("pay-amount", undefined, "hint")}
            name="amount"
            inputMode="decimal"
            required
          />
        </FormField>
        {rates.length > 0 ? (
          <>
            <FormField
              id="pay-currency"
              label="Devise du paiement"
              hint="Laissez « Devise de l'opération » pour un paiement sans conversion."
            >
              <NativeSelect
                {...fieldAria("pay-currency", undefined, "hint")}
                name="currency"
                defaultValue=""
              >
                <option value="">Devise de l&apos;opération</option>
                {currencies.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField
              id="pay-rate"
              label="Taux de change figé"
              hint="Obligatoire si la devise diffère de celle de l'opération."
            >
              <RateSelect id="pay-rate" name="rateId" rates={rates} describedBy="pay-rate-aide" />
            </FormField>
          </>
        ) : null}
        <FormField id="pay-method" label="Moyen de paiement">
          <NativeSelect {...fieldAria("pay-method")} name="method" defaultValue="wave">
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {paymentMethodLabels[m]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="pay-date" label="Date du paiement">
          <Input
            {...fieldAria("pay-date")}
            name="paidAt"
            type="date"
            defaultValue={today}
            max={today}
            required
          />
        </FormField>
        <FormField
          id="pay-external"
          label="Référence de transaction (facultatif)"
          hint="Numéro Wave, Orange Money ou de virement."
        >
          <Input
            {...fieldAria("pay-external", undefined, "hint")}
            name="externalReference"
            maxLength={120}
          />
        </FormField>
        <FormField
          id="pay-proof"
          label="Justificatif (facultatif)"
          hint="PDF, JPEG ou PNG, 4 Mo maximum."
        >
          <Input
            {...fieldAria("pay-proof", undefined, "hint")}
            name="proof"
            type="file"
            accept="application/pdf,image/jpeg,image/png"
          />
        </FormField>
        <div className="sm:col-span-2">
          <FormField id="pay-notes" label="Notes internes (facultatif)">
            <textarea
              {...fieldAria("pay-notes")}
              name="notes"
              rows={3}
              maxLength={1000}
              className={TEXTAREA}
            />
          </FormField>
        </div>
        <Button type="submit" className="justify-self-start">
          {pending ? "Enregistrement…" : "Enregistrer le paiement"}
        </Button>
      </fieldset>
    </form>
  );
}
