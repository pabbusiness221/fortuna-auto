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
  cancelSale,
  createSale,
  finalizeSale,
  saveBillingSettings,
  updateSale,
} from "@/features/sales/actions";
import { SALE_CURRENCY_CODES } from "@/features/sales/labels";
import type { BillingSettings, StaffMember } from "@/features/sales/queries";

/** Formulaires des ventes (section 8, FA-115 à FA-120). La base revérifie tout. */

const field = (data: FormData, key: string) => String(data.get(key) ?? "");

function ResponsibleSelect({
  id,
  staff,
  defaultValue,
}: {
  id: string;
  staff: StaffMember[];
  defaultValue?: string | null;
}) {
  return (
    <NativeSelect {...fieldAria(id)} name="responsibleId" defaultValue={defaultValue ?? ""}>
      <option value="">Moi-même</option>
      {staff.map((s) => (
        <option key={s.id} value={s.id}>
          {s.full_name ?? "Sans nom"}
        </option>
      ))}
    </NativeSelect>
  );
}

function CurrencySelect({ id, defaultValue }: { id: string; defaultValue?: string }) {
  return (
    <NativeSelect {...fieldAria(id)} name="currency" defaultValue={defaultValue ?? "XOF"}>
      {SALE_CURRENCY_CODES.map((c) => (
        <option key={c} value={c}>
          {c}
        </option>
      ))}
    </NativeSelect>
  );
}

export type SaleFormDefaults = {
  customerReference?: string;
  vehicleReference?: string;
  reservationReference?: string;
  importReference?: string;
  brokerageReference?: string;
  price?: string;
  currency?: string;
};

/** FA-115 à FA-117 : nouvelle vente liée au client et au véhicule. */
export function SaleForm({
  defaults,
  staff,
  today,
}: {
  defaults: SaleFormDefaults;
  staff: StaffMember[];
  today: string;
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
          const res = await createSale({
            customerReference: field(data, "customerReference"),
            vehicleReference: field(data, "vehicleReference"),
            price: field(data, "price"),
            currency: field(data, "currency"),
            saleDate: field(data, "saleDate"),
            reservationReference: field(data, "reservationReference"),
            importReference: field(data, "importReference"),
            brokerageReference: field(data, "brokerageReference"),
            responsibleId: field(data, "responsibleId"),
            notes: field(data, "notes"),
          });
          if (res.ok && res.data) router.push(`/admin/ventes/${res.data.id}`);
          return res;
        });
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-5 sm:grid-cols-2">
        <FormField id="vte-customer" label="Référence client" hint="Ex. CLI-2026-00001">
          <Input
            {...fieldAria("vte-customer", undefined, "hint")}
            name="customerReference"
            defaultValue={defaults.customerReference}
            required
            className="uppercase"
          />
        </FormField>
        <FormField id="vte-vehicle" label="Référence véhicule" hint="Ex. VEH-2026-00001">
          <Input
            {...fieldAria("vte-vehicle", undefined, "hint")}
            name="vehicleReference"
            defaultValue={defaults.vehicleReference}
            required
            className="uppercase"
          />
        </FormField>
        <FormField id="vte-price" label="Prix de vente" hint="Ex. 32500000 ou 49500,00">
          <Input
            {...fieldAria("vte-price", undefined, "hint")}
            name="price"
            inputMode="decimal"
            defaultValue={defaults.price}
            required
          />
        </FormField>
        <FormField id="vte-currency" label="Devise">
          <CurrencySelect id="vte-currency" defaultValue={defaults.currency} />
        </FormField>
        <FormField id="vte-date" label="Date de la vente">
          <Input
            {...fieldAria("vte-date")}
            name="saleDate"
            type="date"
            defaultValue={today}
            max={today}
            required
          />
        </FormField>
        <FormField id="vte-responsible" label="Responsable">
          <ResponsibleSelect id="vte-responsible" staff={staff} />
        </FormField>
        <FormField
          id="vte-reservation"
          label="Réservation d'origine (facultatif)"
          hint="Obligatoire si le véhicule est réservé : l'acompte est déduit du reste à payer."
        >
          <Input
            {...fieldAria("vte-reservation", undefined, "hint")}
            name="reservationReference"
            defaultValue={defaults.reservationReference}
            placeholder="RES-2026-00001"
            className="uppercase"
          />
        </FormField>
        <FormField id="vte-import" label="Dossier d'importation (facultatif)">
          <Input
            {...fieldAria("vte-import")}
            name="importReference"
            defaultValue={defaults.importReference}
            placeholder="IMP-2026-00001"
            className="uppercase"
          />
        </FormField>
        <FormField id="vte-brokerage" label="Demande de courtage (facultatif)">
          <Input
            {...fieldAria("vte-brokerage")}
            name="brokerageReference"
            defaultValue={defaults.brokerageReference}
            placeholder="CRT-2026-00001"
            className="uppercase"
          />
        </FormField>
        <div className="sm:col-span-2">
          <FormField id="vte-notes" label="Notes internes (facultatif)">
            <textarea
              {...fieldAria("vte-notes")}
              name="notes"
              rows={3}
              maxLength={1000}
              className={TEXTAREA}
            />
          </FormField>
        </div>
        <Button type="submit" className="justify-self-start">
          {pending ? "Création…" : "Créer la vente"}
        </Button>
      </fieldset>
    </form>
  );
}

/** Correction d'une vente en cours (Comptable, Super administrateur). */
export function SaleEditForm({
  saleId,
  defaults,
  staff,
  today,
}: {
  saleId: string;
  defaults: {
    price: string;
    currency: string;
    saleDate: string;
    responsibleId: string | null;
    notes: string | null;
  };
  staff: StaffMember[];
  today: string;
}) {
  const { feedback, pending, run } = useActionFeedback();
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(() =>
          updateSale({
            saleId,
            price: field(data, "price"),
            currency: field(data, "currency"),
            saleDate: field(data, "saleDate"),
            responsibleId: field(data, "responsibleId"),
            notes: field(data, "notes"),
          }),
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
        <FormField id="vte-edit-price" label="Prix de vente">
          <Input
            {...fieldAria("vte-edit-price")}
            name="price"
            inputMode="decimal"
            defaultValue={defaults.price}
            required
          />
        </FormField>
        <FormField id="vte-edit-currency" label="Devise">
          <CurrencySelect id="vte-edit-currency" defaultValue={defaults.currency} />
        </FormField>
        <FormField id="vte-edit-date" label="Date de la vente">
          <Input
            {...fieldAria("vte-edit-date")}
            name="saleDate"
            type="date"
            defaultValue={defaults.saleDate}
            max={today}
            required
          />
        </FormField>
        <FormField id="vte-edit-responsible" label="Responsable">
          <ResponsibleSelect
            id="vte-edit-responsible"
            staff={staff}
            defaultValue={defaults.responsibleId}
          />
        </FormField>
        <div className="sm:col-span-2">
          <FormField id="vte-edit-notes" label="Notes internes">
            <textarea
              {...fieldAria("vte-edit-notes")}
              name="notes"
              rows={2}
              maxLength={1000}
              defaultValue={defaults.notes ?? ""}
              className={TEXTAREA}
            />
          </FormField>
        </div>
        <Button type="submit" variant="secondary" className="justify-self-start">
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </fieldset>
    </form>
  );
}

/** Finalisation (véhicule « Vendu ») ou annulation motivée d'une vente en cours. */
export function SaleClosePanel({
  saleId,
  fullyPaid,
  requireFullPayment,
}: {
  saleId: string;
  fullyPaid: boolean;
  requireFullPayment: boolean;
}) {
  const { feedback, pending, run } = useActionFeedback();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const blocked = requireFullPayment && !fullyPaid;
  return (
    <div className="grid gap-4">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      {blocked ? (
        <p className="text-sm text-amber-900">
          Le prix n&apos;est pas intégralement encaissé : la finalisation sera possible une fois les
          paiements confirmés.
        </p>
      ) : (
        <p className="text-muted-foreground text-sm">
          La finalisation marque le véhicule « Vendu » et clôt la réservation d&apos;origine. Le
          prix, la devise, le client et le véhicule sont alors figés.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={pending || blocked}
          onClick={() => run(() => finalizeSale({ saleId }))}
        >
          Finaliser la vente
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          aria-expanded={cancelling}
          onClick={() => setCancelling((v) => !v)}
        >
          Annuler la vente
        </Button>
      </div>
      {cancelling ? (
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            run(() => cancelSale({ saleId, reason }));
          }}
        >
          <Label htmlFor="vte-cancel-reason">Motif de l&apos;annulation</Label>
          <textarea
            id="vte-cancel-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            maxLength={500}
            required
            className={TEXTAREA}
          />
          <Button
            type="submit"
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

/** FA-207, FA-208 : mentions légales et mention fiscale imprimées sur les documents. */
export function BillingSettingsForm({ defaults }: { defaults: BillingSettings }) {
  const { feedback, pending, run } = useActionFeedback();
  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(() =>
          saveBillingSettings({
            legalName: field(data, "legalName"),
            legalForm: field(data, "legalForm"),
            ninea: field(data, "ninea"),
            rccm: field(data, "rccm"),
            address: field(data, "address"),
            invoiceTaxMention: field(data, "invoiceTaxMention"),
            requireFullPayment: data.get("requireFullPayment") === "on",
          }),
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-5 sm:grid-cols-2">
        <FormField id="bill-legal-name" label="Raison sociale">
          <Input
            {...fieldAria("bill-legal-name")}
            name="legalName"
            maxLength={200}
            defaultValue={defaults.legalName ?? ""}
          />
        </FormField>
        <FormField id="bill-legal-form" label="Forme juridique" hint="Ex. SARL, SA, SUARL">
          <Input
            {...fieldAria("bill-legal-form", undefined, "hint")}
            name="legalForm"
            maxLength={80}
            defaultValue={defaults.legalForm ?? ""}
          />
        </FormField>
        <FormField id="bill-ninea" label="NINEA">
          <Input
            {...fieldAria("bill-ninea")}
            name="ninea"
            maxLength={40}
            defaultValue={defaults.ninea ?? ""}
          />
        </FormField>
        <FormField id="bill-rccm" label="RCCM">
          <Input
            {...fieldAria("bill-rccm")}
            name="rccm"
            maxLength={60}
            defaultValue={defaults.rccm ?? ""}
          />
        </FormField>
        <div className="sm:col-span-2">
          <FormField id="bill-address" label="Adresse du point de vente">
            <Input
              {...fieldAria("bill-address")}
              name="address"
              maxLength={300}
              defaultValue={defaults.address ?? ""}
            />
          </FormField>
        </div>
        <div className="sm:col-span-2">
          <FormField
            id="bill-tax"
            label="Mention fiscale des factures"
            hint="Régime de TVA et taxes, à définir avec le comptable (FA-207). Sans elle, aucune facture n'est émise."
          >
            <textarea
              {...fieldAria("bill-tax", undefined, "hint")}
              name="invoiceTaxMention"
              rows={3}
              maxLength={1000}
              defaultValue={defaults.invoiceTaxMention ?? ""}
              className={TEXTAREA}
            />
          </FormField>
        </div>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            name="requireFullPayment"
            defaultChecked={defaults.requireFullPayment}
            className="accent-brand-gold size-4"
          />
          Finaliser une vente seulement une fois le prix intégralement encaissé
        </label>
        <Button type="submit" className="justify-self-start">
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </fieldset>
    </form>
  );
}
