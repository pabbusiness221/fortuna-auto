"use client";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { addDepositTier, deleteDepositTier } from "@/features/reservations/actions";

export type DepositTierRow = {
  id: string;
  currency: "XOF" | "EUR";
  minPriceLabel: string;
  depositLabel: string;
};

/**
 * Paliers d'acompte selon le prix du véhicule (section 4.5, v2.1) : le palier au seuil le plus
 * élevé inférieur ou égal au prix s'applique, avant le montant par défaut de la devise.
 */
export function DepositTiersManager({ tiers }: { tiers: DepositTierRow[] }) {
  const { feedback, pending, run } = useActionFeedback();

  return (
    <div className="grid gap-5">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      {tiers.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Aucun palier : le montant par défaut s&apos;applique.
        </p>
      ) : (
        <ul className="divide-y text-sm">
          {tiers.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                Prix à partir de <strong>{t.minPriceLabel}</strong> → acompte{" "}
                <strong>{t.depositLabel}</strong>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => run(() => deleteDepositTier({ tierId: t.id }))}
              >
                Supprimer
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="grid gap-3 sm:grid-cols-[auto_1fr_1fr_auto] sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          run(
            () =>
              addDepositTier({
                currency: String(data.get("currency")) as "XOF" | "EUR",
                minPrice: String(data.get("minPrice") ?? ""),
                deposit: String(data.get("deposit") ?? ""),
              }),
            () => form.reset(),
          );
        }}
      >
        <FormField id="tier-currency" label="Devise">
          <NativeSelect {...fieldAria("tier-currency")} name="currency" defaultValue="XOF">
            <option value="XOF">FCFA</option>
            <option value="EUR">EUR</option>
          </NativeSelect>
        </FormField>
        <FormField id="tier-min" label="Prix à partir de">
          <Input {...fieldAria("tier-min")} name="minPrice" inputMode="decimal" required />
        </FormField>
        <FormField id="tier-deposit" label="Acompte">
          <Input {...fieldAria("tier-deposit")} name="deposit" inputMode="decimal" required />
        </FormField>
        <Button type="submit" variant="secondary" disabled={pending}>
          Ajouter
        </Button>
      </form>
    </div>
  );
}
