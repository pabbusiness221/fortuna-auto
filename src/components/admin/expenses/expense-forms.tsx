"use client";

import { useRef, useState } from "react";

import { RateSelect, type RateOption } from "@/components/admin/rate-select";
import { TEXTAREA } from "@/components/brokerage/criteria-fields";
import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { addExpense, cancelExpense } from "@/features/expenses/actions";

/** FA-181 : saisie d'une dépense (Comptable, Super administrateur). La base revérifie tout. */
export function ExpenseForm({
  currencies,
  rates,
  categories,
  today,
}: {
  currencies: string[];
  rates: RateOption[];
  categories: string[];
  today: string;
}) {
  const form = useRef<HTMLFormElement>(null);
  const { feedback, pending, run } = useActionFeedback();
  return (
    <form
      ref={form}
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(
          () => addExpense(data),
          () => form.current?.reset(),
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <FormField id="dep-category" label="Catégorie">
          <Input
            {...fieldAria("dep-category")}
            name="category"
            list="dep-categories"
            maxLength={60}
            required
          />
        </FormField>
        <datalist id="dep-categories">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <FormField id="dep-amount" label="Montant" hint="Ex. 150000 ou 89,90">
          <Input
            {...fieldAria("dep-amount", undefined, "hint")}
            name="amount"
            inputMode="decimal"
            required
          />
        </FormField>
        <FormField id="dep-currency" label="Devise">
          <NativeSelect {...fieldAria("dep-currency")} name="currency" defaultValue="XOF">
            {currencies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="dep-date" label="Date">
          <Input
            {...fieldAria("dep-date")}
            name="incurredOn"
            type="date"
            defaultValue={today}
            max={today}
            required
          />
        </FormField>
        <FormField
          id="dep-convert"
          label="Convertir en (facultatif)"
          hint="Pour les totaux en XOF ou en EUR."
        >
          <NativeSelect
            {...fieldAria("dep-convert", undefined, "hint")}
            name="convertTo"
            defaultValue=""
          >
            <option value="">Pas de conversion</option>
            <option value="XOF">XOF</option>
            <option value="EUR">EUR</option>
          </NativeSelect>
        </FormField>
        <FormField id="dep-rate" label="Taux de change figé">
          <RateSelect id="dep-rate" name="rateId" rates={rates} />
        </FormField>
        <FormField
          id="dep-vehicle"
          label="Véhicule concerné (facultatif)"
          hint="La dépense entre alors dans le coût de revient du véhicule."
        >
          <Input
            {...fieldAria("dep-vehicle", undefined, "hint")}
            name="vehicleReference"
            placeholder="VEH-2026-00001"
            className="uppercase"
          />
        </FormField>
        <FormField
          id="dep-proof"
          label="Justificatif (facultatif)"
          hint="PDF, JPEG ou PNG, 4 Mo maximum."
        >
          <Input
            {...fieldAria("dep-proof", undefined, "hint")}
            name="proof"
            type="file"
            accept="application/pdf,image/jpeg,image/png"
          />
        </FormField>
        <div className="sm:col-span-2 lg:col-span-3">
          <FormField id="dep-description" label="Description (facultatif)">
            <textarea
              {...fieldAria("dep-description")}
              name="description"
              rows={2}
              maxLength={500}
              className={TEXTAREA}
            />
          </FormField>
        </div>
        <Button type="submit" className="justify-self-start">
          {pending ? "Enregistrement…" : "Enregistrer la dépense"}
        </Button>
      </fieldset>
    </form>
  );
}

/** Annulation motivée : la dépense reste visible, jamais supprimée. */
export function CancelExpenseButton({ expenseId }: { expenseId: string }) {
  const { feedback, pending, run } = useActionFeedback();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const id = `dep-cancel-${expenseId}`;
  return (
    <div className="grid gap-2">
      {feedback?.tone === "error" ? <FormMessage tone="error">{feedback.text}</FormMessage> : null}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="justify-self-start"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        Annuler
      </Button>
      {open ? (
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            run(() => cancelExpense({ expenseId, reason }));
          }}
        >
          <Label htmlFor={id}>Motif de l&apos;annulation</Label>
          <Input
            id={id}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            required
          />
          <Button
            type="submit"
            size="sm"
            variant="destructive"
            className="justify-self-start"
            disabled={pending || reason.trim().length < 3}
          >
            Confirmer l&apos;annulation
          </Button>
        </form>
      ) : null}
    </div>
  );
}
