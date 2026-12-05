"use client";

import { useState } from "react";

import { TEXTAREA } from "@/components/brokerage/criteria-fields";
import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { WORLD_REGIONS, worldRegionLabels } from "@/features/imports/labels";
import type { Currency, Supplier } from "@/features/imports/reference-queries";
import {
  addCurrency,
  addExchangeRate,
  addImportRule,
  addOriginCountry,
  endImportRule,
  saveSupplier,
  setCurrencyActive,
  setOriginCountryActive,
  setSupplierActive,
} from "@/features/imports/settings-actions";
import type { ActionResult } from "@/features/auth/session";

/** Référentiels de l'importation (FA-098, FA-099, FA-189, FA-190). */

const field = (data: FormData, key: string) => String(data.get(key) ?? "");

/** Bouton d'activation / désactivation (archivage, jamais de suppression). */
function ToggleButton({
  active,
  action,
}: {
  active: boolean;
  action: (active: boolean) => Promise<ActionResult>;
}) {
  const { feedback, pending, run } = useActionFeedback();
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={pending}
        onClick={() => run(() => action(!active))}
      >
        {active ? "Désactiver" : "Réactiver"}
      </Button>
      {feedback?.tone === "error" ? (
        <span className="text-destructive text-xs">{feedback.text}</span>
      ) : null}
    </span>
  );
}

export function SupplierToggle({ supplierId, active }: { supplierId: string; active: boolean }) {
  return (
    <ToggleButton active={active} action={(a) => setSupplierActive({ supplierId, active: a })} />
  );
}

export function CurrencyToggle({ code, active }: { code: string; active: boolean }) {
  return <ToggleButton active={active} action={(a) => setCurrencyActive({ code, active: a })} />;
}

export function CountryToggle({ code, active }: { code: string; active: boolean }) {
  return (
    <ToggleButton active={active} action={(a) => setOriginCountryActive({ code, active: a })} />
  );
}

/** FA-098 : fiche fournisseur (création ou modification). */
export function SupplierForm({ supplier }: { supplier?: Supplier }) {
  const { feedback, pending, run } = useActionFeedback();
  const prefix = `sup-${supplier?.id ?? "new"}`;
  const id = (n: string) => `${prefix}-${n}`;
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        run(
          () =>
            saveSupplier(supplier?.id ?? null, {
              name: field(data, "name"),
              countryCode: field(data, "countryCode"),
              contactName: field(data, "contactName"),
              phone: field(data, "phone"),
              email: field(data, "email"),
              notes: field(data, "notes"),
            }),
          supplier ? undefined : () => form.reset(),
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
        <FormField id={id("name")} label="Nom">
          <Input
            {...fieldAria(id("name"))}
            name="name"
            defaultValue={supplier?.name}
            required
            maxLength={120}
          />
        </FormField>
        <FormField id={id("country")} label="Pays (code ISO, ex. BE)">
          <Input
            {...fieldAria(id("country"))}
            name="countryCode"
            defaultValue={supplier?.country_code ?? ""}
            maxLength={2}
            className="uppercase"
          />
        </FormField>
        <FormField id={id("contact")} label="Contact">
          <Input
            {...fieldAria(id("contact"))}
            name="contactName"
            defaultValue={supplier?.contact_name ?? ""}
            maxLength={120}
          />
        </FormField>
        <FormField id={id("phone")} label="Téléphone">
          <Input
            {...fieldAria(id("phone"))}
            name="phone"
            type="tel"
            defaultValue={supplier?.phone_e164 ?? ""}
          />
        </FormField>
        <FormField id={id("email")} label="E-mail">
          <Input
            {...fieldAria(id("email"))}
            name="email"
            type="email"
            defaultValue={supplier?.email ?? ""}
          />
        </FormField>
        <div className="sm:col-span-2">
          <FormField id={id("notes")} label="Notes internes">
            <textarea
              {...fieldAria(id("notes"))}
              name="notes"
              rows={2}
              maxLength={2000}
              defaultValue={supplier?.notes ?? ""}
              className={TEXTAREA}
            />
          </FormField>
        </div>
        <Button
          type="submit"
          variant={supplier ? "secondary" : "default"}
          className="justify-self-start"
        >
          {pending ? "Enregistrement…" : supplier ? "Enregistrer" : "Ajouter le fournisseur"}
        </Button>
      </fieldset>
    </form>
  );
}

/** FA-189 : taux de change daté et sourcé ; immuable une fois enregistré. */
export function RateForm({ currencies, today }: { currencies: Currency[]; today: string }) {
  const { feedback, pending, run } = useActionFeedback();
  const active = currencies.filter((c) => c.isActive);
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        run(
          () =>
            addExchangeRate({
              base: field(data, "base"),
              quote: field(data, "quote"),
              rate: field(data, "rate"),
              rateDate: field(data, "rateDate"),
              source: field(data, "source"),
            }),
          () => form.reset(),
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-5">
        <FormField id="rate-base" label="1 unité de">
          <NativeSelect id="rate-base" name="base" defaultValue="EUR">
            {active.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="rate-value" label="vaut">
          <Input {...fieldAria("rate-value")} name="rate" inputMode="decimal" required />
        </FormField>
        <FormField id="rate-quote" label="unités de">
          <NativeSelect id="rate-quote" name="quote" defaultValue="XOF">
            {active.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="rate-date" label="Date du taux">
          <Input
            {...fieldAria("rate-date")}
            name="rateDate"
            type="date"
            defaultValue={today}
            required
          />
        </FormField>
        <FormField id="rate-source" label="Source">
          <Input {...fieldAria("rate-source")} name="source" maxLength={120} required />
        </FormField>
        <Button type="submit" variant="secondary" className="justify-self-start sm:col-span-5">
          {pending ? "Enregistrement…" : "Enregistrer le taux"}
        </Button>
      </fieldset>
    </form>
  );
}

/** FA-190 : règle d'importation datée, avec sa source officielle. */
export function RuleForm({ today }: { today: string }) {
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
            addImportRule({
              code: field(data, "code"),
              label: field(data, "label"),
              value: field(data, "value"),
              validFrom: field(data, "validFrom"),
              source: field(data, "source"),
              verifiedOn: field(data, "verifiedOn"),
              notes: field(data, "notes"),
            }),
          () => form.reset(),
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="rule-code"
          label="Code"
          hint="Ex. max_vehicle_age_years (âge maximal reconnu)"
        >
          <Input
            {...fieldAria("rule-code", undefined, "hint")}
            name="code"
            required
            maxLength={60}
          />
        </FormField>
        <FormField id="rule-label" label="Libellé">
          <Input {...fieldAria("rule-label")} name="label" required maxLength={120} />
        </FormField>
        <FormField id="rule-value" label="Valeur">
          <Input {...fieldAria("rule-value")} name="value" required maxLength={1000} />
        </FormField>
        <FormField id="rule-from" label="En vigueur à partir du">
          <Input
            {...fieldAria("rule-from")}
            name="validFrom"
            type="date"
            defaultValue={today}
            required
          />
        </FormField>
        <FormField id="rule-source" label="Source officielle">
          <Input {...fieldAria("rule-source")} name="source" required maxLength={300} />
        </FormField>
        <FormField id="rule-verified" label="Vérifiée le (facultatif)">
          <Input {...fieldAria("rule-verified")} name="verifiedOn" type="date" />
        </FormField>
        <div className="sm:col-span-2">
          <FormField id="rule-notes" label="Notes (facultatif)">
            <textarea
              {...fieldAria("rule-notes")}
              name="notes"
              rows={2}
              maxLength={1000}
              className={TEXTAREA}
            />
          </FormField>
        </div>
        <Button type="submit" variant="secondary" className="justify-self-start">
          {pending ? "Enregistrement…" : "Ajouter la règle"}
        </Button>
      </fieldset>
    </form>
  );
}

/** Fin de validité d'une règle (la règle reste dans l'historique). */
export function EndRuleForm({ ruleId, today }: { ruleId: string; today: string }) {
  const { feedback, pending, run } = useActionFeedback();
  const [date, setDate] = useState(today);
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        run(() => endImportRule({ ruleId, validTo: date }));
      }}
    >
      <label className="sr-only" htmlFor={`end-${ruleId}`}>
        Fin de validité
      </label>
      <Input
        id={`end-${ruleId}`}
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
        className="w-40"
        disabled={pending}
      />
      <Button type="submit" size="sm" variant="ghost" disabled={pending}>
        Terminer
      </Button>
      {feedback?.tone === "error" ? (
        <span className="text-destructive text-xs">{feedback.text}</span>
      ) : null}
    </form>
  );
}

/** FA-189 : devise d'achat supplémentaire. */
export function CurrencyForm() {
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
            addCurrency({
              code: field(data, "code"),
              name: field(data, "name"),
              decimals: field(data, "decimals"),
            }),
          () => form.reset(),
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-3">
        <FormField id="cur-code" label="Code ISO">
          <Input
            {...fieldAria("cur-code")}
            name="code"
            required
            maxLength={3}
            className="uppercase"
          />
        </FormField>
        <FormField id="cur-name" label="Nom">
          <Input {...fieldAria("cur-name")} name="name" required maxLength={60} />
        </FormField>
        <FormField id="cur-decimals" label="Décimales">
          <Input
            {...fieldAria("cur-decimals")}
            name="decimals"
            type="number"
            min={0}
            max={4}
            defaultValue={2}
            required
          />
        </FormField>
        <Button type="submit" variant="secondary" className="justify-self-start">
          {pending ? "Enregistrement…" : "Ajouter la devise"}
        </Button>
      </fieldset>
    </form>
  );
}

/** Pays d'origine proposés dans les formulaires, par zone. */
export function CountryForm() {
  const { feedback, pending, run } = useActionFeedback();
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        run(
          () => addOriginCountry({ code: field(data, "code"), region: field(data, "region") }),
          () => form.reset(),
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-3">
        <FormField id="country-code" label="Code pays ISO (2 lettres)">
          <Input
            {...fieldAria("country-code")}
            name="code"
            required
            maxLength={2}
            className="uppercase"
          />
        </FormField>
        <FormField id="country-region" label="Zone">
          <NativeSelect id="country-region" name="region" defaultValue="europe">
            {WORLD_REGIONS.map((r) => (
              <option key={r} value={r}>
                {worldRegionLabels[r]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <Button type="submit" variant="secondary" className="self-end justify-self-start">
          {pending ? "Enregistrement…" : "Ajouter le pays"}
        </Button>
      </fieldset>
    </form>
  );
}
