"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { TEXTAREA } from "@/components/brokerage/criteria-fields";
import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import {
  addImportExpense,
  changeImportStatus,
  createImport,
  saveImportFinancials,
  setImportDocumentVisibility,
  updateImport,
  uploadImportDocument,
} from "@/features/imports/actions";
import {
  EXPENSE_CATEGORIES,
  IMPORT_DOCUMENT_TYPES,
  expenseCategoryLabels,
  importStatusLabels,
  type ExpenseCategory,
  type ImportStatus,
} from "@/features/imports/labels";
import type {
  Currency,
  ExchangeRate,
  OriginCountry,
  Supplier,
} from "@/features/imports/reference-queries";
import type { ImportInput } from "@/schemas/import";

/** Formulaires des dossiers d'importation (FA-096 à FA-106). La base revérifie tout. */

const field = (data: FormData, key: string) => String(data.get(key) ?? "");

/** Taux proposés pour une conversion (dans un sens ou dans l'autre). */
export type RateOption = Pick<
  ExchangeRate,
  "id" | "base_currency" | "quote_currency" | "rate" | "rate_date"
>;

function rateLabel(r: RateOption) {
  return `1 ${r.base_currency} = ${r.rate} ${r.quote_currency} (${r.rate_date})`;
}

function RateSelect({
  id,
  name,
  rates,
  defaultValue,
}: {
  id: string;
  name: string;
  rates: RateOption[];
  defaultValue?: string;
}) {
  return (
    <NativeSelect id={id} name={name} defaultValue={defaultValue ?? ""}>
      <option value="">Sans conversion</option>
      {rates.map((r) => (
        <option key={r.id} value={r.id}>
          {rateLabel(r)}
        </option>
      ))}
    </NativeSelect>
  );
}

function CurrencySelect({
  id,
  name,
  currencies,
  defaultValue,
}: {
  id: string;
  name: string;
  currencies: Currency[];
  defaultValue: string;
}) {
  return (
    <NativeSelect id={id} name={name} defaultValue={defaultValue}>
      {currencies
        .filter((c) => c.isActive || c.code === defaultValue)
        .map((c) => (
          <option key={c.code} value={c.code}>
            {c.code} · {c.name}
          </option>
        ))}
    </NativeSelect>
  );
}

/** FA-096 : ouverture ou mise à jour d'un dossier. */
export function ImportForm({
  importId,
  defaults,
  countries,
  currencies,
}: {
  importId?: string;
  defaults: ImportInput;
  countries: OriginCountry[];
  currencies: Currency[];
}) {
  const router = useRouter();
  const { feedback, pending, run } = useActionFeedback();
  const id = (n: string) => `imp-${n}`;
  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const input: ImportInput = {
          customerReference: field(data, "customerReference"),
          vehicleReference: field(data, "vehicleReference"),
          brand: field(data, "brand"),
          model: field(data, "model"),
          yearMin: field(data, "yearMin"),
          yearMax: field(data, "yearMax"),
          budget: field(data, "budget"),
          budgetCurrency: field(data, "budgetCurrency"),
          purchaseCountry: field(data, "purchaseCountry"),
          customerNotes: field(data, "customerNotes"),
        };
        run(async () => {
          if (importId) return updateImport(importId, input);
          const res = await createImport(input);
          if (res.ok && res.data) router.push(`/admin/importations/${res.data.id}`);
          return res;
        });
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-5 sm:grid-cols-2">
        <FormField id={id("customer")} label="Référence client (facultatif)" hint="CLI-…">
          <Input
            {...fieldAria(id("customer"), undefined, "hint")}
            name="customerReference"
            defaultValue={defaults.customerReference}
            className="uppercase"
          />
        </FormField>
        <FormField id={id("vehicle")} label="Fiche véhicule (exigée après l'achat)" hint="VEH-…">
          <Input
            {...fieldAria(id("vehicle"), undefined, "hint")}
            name="vehicleReference"
            defaultValue={defaults.vehicleReference}
            className="uppercase"
          />
        </FormField>
        <FormField id={id("brand")} label="Marque">
          <Input
            {...fieldAria(id("brand"))}
            name="brand"
            defaultValue={defaults.brand}
            maxLength={80}
          />
        </FormField>
        <FormField id={id("model")} label="Modèle">
          <Input
            {...fieldAria(id("model"))}
            name="model"
            defaultValue={defaults.model}
            maxLength={80}
          />
        </FormField>
        <FormField id={id("year-min")} label="Année minimale">
          <Input
            {...fieldAria(id("year-min"))}
            name="yearMin"
            inputMode="numeric"
            defaultValue={defaults.yearMin}
          />
        </FormField>
        <FormField id={id("year-max")} label="Année maximale">
          <Input
            {...fieldAria(id("year-max"))}
            name="yearMax"
            inputMode="numeric"
            defaultValue={defaults.yearMax}
          />
        </FormField>
        <FormField id={id("budget")} label="Budget du client">
          <Input
            {...fieldAria(id("budget"))}
            name="budget"
            inputMode="decimal"
            defaultValue={defaults.budget}
          />
        </FormField>
        <FormField id={id("budget-currency")} label="Devise du budget">
          <CurrencySelect
            id={id("budget-currency")}
            name="budgetCurrency"
            currencies={currencies}
            defaultValue={defaults.budgetCurrency || "XOF"}
          />
        </FormField>
        <FormField id={id("country")} label="Pays d'achat">
          <NativeSelect
            id={id("country")}
            name="purchaseCountry"
            defaultValue={defaults.purchaseCountry}
          >
            <option value="">Non défini</option>
            {countries
              .filter((c) => c.isActive || c.code === defaults.purchaseCountry)
              .map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
          </NativeSelect>
        </FormField>
        <div className="sm:col-span-2">
          <FormField id={id("notes")} label="Notes du client (visibles du client)">
            <textarea
              {...fieldAria(id("notes"))}
              name="customerNotes"
              rows={3}
              maxLength={2000}
              defaultValue={defaults.customerNotes}
              className={TEXTAREA}
            />
          </FormField>
        </div>
        <Button type="submit" className="justify-self-start">
          {pending ? "Enregistrement…" : importId ? "Enregistrer" : "Ouvrir le dossier"}
        </Button>
      </fieldset>
    </form>
  );
}

/** FA-100, FA-101 : passage à une étape suivante ; motif obligatoire pour annuler. */
export function ImportStatusPanel({
  importId,
  options,
}: {
  importId: string;
  options: ImportStatus[];
}) {
  const { feedback, pending, run } = useActionFeedback();
  const [target, setTarget] = useState<ImportStatus | "">("");
  const [comment, setComment] = useState("");
  if (options.length === 0) {
    return <p className="text-muted-foreground text-sm">Aucune action : dossier terminé.</p>;
  }
  const cancelling = target === "cancelled";
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!target) return;
        run(
          () => changeImportStatus({ importId, status: target, comment }),
          () => {
            setTarget("");
            setComment("");
          },
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <Label htmlFor="imp-next">Nouvelle étape</Label>
      <NativeSelect
        id="imp-next"
        value={target}
        onChange={(e) => setTarget(e.target.value as ImportStatus | "")}
        disabled={pending}
      >
        <option value="">Choisir…</option>
        {options.map((s) => (
          <option key={s} value={s}>
            {importStatusLabels[s]}
          </option>
        ))}
      </NativeSelect>
      <Label htmlFor="imp-status-comment">
        {cancelling ? "Motif (obligatoire)" : "Commentaire (facultatif, visible du client)"}
      </Label>
      <textarea
        id="imp-status-comment"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        rows={2}
        maxLength={500}
        required={cancelling}
        className={TEXTAREA}
      />
      <Button
        type="submit"
        variant={cancelling ? "destructive" : "default"}
        disabled={pending || !target || (cancelling && comment.trim() === "")}
        className="justify-self-start"
      >
        {pending ? "Enregistrement…" : "Valider l'étape"}
      </Button>
      <p className="text-muted-foreground text-xs">
        Le client est prévenu par e-mail de chaque étape.
      </p>
    </form>
  );
}

/** FA-098, FA-102, FA-189 : fournisseur, prix d'achat au taux figé, prix proposé. */
export function FinancialsForm({
  importId,
  defaults,
  suppliers,
  currencies,
  rates,
}: {
  importId: string;
  defaults: {
    supplierId: string;
    referenceCurrency: "XOF" | "EUR";
    purchaseAmount: string;
    purchaseCurrency: string;
    purchaseRateId: string;
    proposedAmount: string;
  };
  suppliers: Supplier[];
  currencies: Currency[];
  rates: RateOption[];
}) {
  const { feedback, pending, run } = useActionFeedback();
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(() =>
          saveImportFinancials({
            importId,
            supplierId: field(data, "supplierId"),
            referenceCurrency: field(data, "referenceCurrency") === "EUR" ? "EUR" : "XOF",
            purchaseAmount: field(data, "purchaseAmount"),
            purchaseCurrency: field(data, "purchaseCurrency"),
            purchaseRateId: field(data, "purchaseRateId"),
            proposedAmount: field(data, "proposedAmount"),
          }),
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
        <FormField id="fin-supplier" label="Fournisseur">
          <NativeSelect id="fin-supplier" name="supplierId" defaultValue={defaults.supplierId}>
            <option value="">Non défini</option>
            {suppliers
              .filter((s) => s.is_active || s.id === defaults.supplierId)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </NativeSelect>
        </FormField>
        <FormField id="fin-ref" label="Devise de référence du dossier">
          <NativeSelect
            id="fin-ref"
            name="referenceCurrency"
            defaultValue={defaults.referenceCurrency}
          >
            <option value="XOF">XOF</option>
            <option value="EUR">EUR</option>
          </NativeSelect>
        </FormField>
        <FormField id="fin-purchase" label="Prix d'achat">
          <Input
            {...fieldAria("fin-purchase")}
            name="purchaseAmount"
            inputMode="decimal"
            defaultValue={defaults.purchaseAmount}
          />
        </FormField>
        <FormField id="fin-purchase-currency" label="Devise d'achat">
          <CurrencySelect
            id="fin-purchase-currency"
            name="purchaseCurrency"
            currencies={currencies}
            defaultValue={defaults.purchaseCurrency || "EUR"}
          />
        </FormField>
        <div className="sm:col-span-2">
          <FormField id="fin-rate" label="Taux de conversion (figé au moment de l'achat)">
            <RateSelect
              id="fin-rate"
              name="purchaseRateId"
              rates={rates}
              defaultValue={defaults.purchaseRateId}
            />
          </FormField>
        </div>
        <FormField id="fin-proposed" label="Prix proposé au client (devise de référence)">
          <Input
            {...fieldAria("fin-proposed")}
            name="proposedAmount"
            inputMode="decimal"
            defaultValue={defaults.proposedAmount}
          />
        </FormField>
        <Button type="submit" variant="secondary" className="self-end justify-self-start">
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </fieldset>
    </form>
  );
}

/** FA-102 : dépense du dossier (transport, assurance, douane, transit, autre). */
export function ExpenseForm({
  importId,
  currencies,
  rates,
  today,
}: {
  importId: string;
  currencies: Currency[];
  rates: RateOption[];
  today: string;
}) {
  const { feedback, pending, run } = useActionFeedback();
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        run(
          () =>
            addImportExpense({
              importId,
              category: field(data, "category") as ExpenseCategory,
              amount: field(data, "amount"),
              currency: field(data, "currency"),
              rateId: field(data, "rateId"),
              incurredOn: field(data, "incurredOn"),
              description: field(data, "description"),
            }),
          () => form.reset(),
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
        <FormField id="exp-category" label="Catégorie">
          <NativeSelect id="exp-category" name="category" defaultValue="transport">
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {expenseCategoryLabels[c]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="exp-date" label="Date">
          <Input
            {...fieldAria("exp-date")}
            name="incurredOn"
            type="date"
            defaultValue={today}
            required
          />
        </FormField>
        <FormField id="exp-amount" label="Montant">
          <Input {...fieldAria("exp-amount")} name="amount" inputMode="decimal" required />
        </FormField>
        <FormField id="exp-currency" label="Devise">
          <CurrencySelect
            id="exp-currency"
            name="currency"
            currencies={currencies}
            defaultValue="XOF"
          />
        </FormField>
        <div className="sm:col-span-2">
          <FormField id="exp-rate" label="Taux de conversion (si autre devise que la référence)">
            <RateSelect id="exp-rate" name="rateId" rates={rates} />
          </FormField>
        </div>
        <div className="sm:col-span-2">
          <FormField id="exp-desc" label="Description (facultatif)">
            <Input {...fieldAria("exp-desc")} name="description" maxLength={500} />
          </FormField>
        </div>
        <Button type="submit" variant="secondary" className="justify-self-start">
          {pending ? "Enregistrement…" : "Ajouter la dépense"}
        </Button>
      </fieldset>
    </form>
  );
}

/** FA-104 : ajout d'un justificatif (PDF ou image, 4 Mo au plus). */
export function DocumentUploadForm({ importId }: { importId: string }) {
  const { feedback, pending, run } = useActionFeedback();
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        data.set("importId", importId);
        run(
          () => uploadImportDocument(data),
          () => form.reset(),
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
        <FormField id="doc-title" label="Titre">
          <Input {...fieldAria("doc-title")} name="title" maxLength={120} required />
        </FormField>
        <FormField id="doc-type" label="Type">
          <NativeSelect id="doc-type" name="documentType" defaultValue={IMPORT_DOCUMENT_TYPES[0]}>
            {IMPORT_DOCUMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="doc-file" label="Fichier (PDF, JPEG ou PNG, 4 Mo au plus)">
          <Input
            {...fieldAria("doc-file")}
            name="file"
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            required
          />
        </FormField>
        <label className="flex items-center gap-2 self-end text-sm">
          <input type="checkbox" name="visible" className="accent-brand-gold size-4" />
          Visible dans l&apos;espace client
        </label>
        <Button type="submit" variant="secondary" className="justify-self-start">
          {pending ? "Envoi…" : "Ajouter le document"}
        </Button>
      </fieldset>
    </form>
  );
}

export function DocumentVisibilityToggle({
  importId,
  documentId,
  visible,
}: {
  importId: string;
  documentId: string;
  visible: boolean;
}) {
  const { feedback, pending, run } = useActionFeedback();
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={pending}
        onClick={() =>
          run(() => setImportDocumentVisibility({ importId, documentId, visible: !visible }))
        }
      >
        {visible ? "Masquer au client" : "Montrer au client"}
      </Button>
      {feedback?.tone === "error" ? (
        <span className="text-destructive text-xs">{feedback.text}</span>
      ) : null}
    </span>
  );
}
