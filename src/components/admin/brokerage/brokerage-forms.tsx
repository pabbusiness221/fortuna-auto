"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { CriteriaFields, TEXTAREA, criteriaFromForm } from "@/components/brokerage/criteria-fields";
import { ClosedPanel } from "@/components/forms/closed-panel";
import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import {
  addBrokerageProposal,
  answerBrokerageProposal,
  assignBrokerage,
  changeBrokerageStatus,
  convertBrokerageToImport,
  convertBrokerageToReservation,
  createStaffBrokerage,
  logBrokerageExchange,
  setBrokerageCommission,
} from "@/features/brokerage/actions";
import {
  MESSAGE_CHANNELS,
  MESSAGE_DIRECTIONS,
  brokerageActionLabels,
  channelLabels,
  directionLabels,
  manualBrokerageStatuses,
  type BrokerageStatus,
  type ExchangeChannel,
  type ExchangeDirection,
} from "@/features/brokerage/labels";
import type { Assignee } from "@/features/brokerage/queries";
import type { OriginCountry } from "@/features/imports/reference-queries";

/** Formulaires de l'administration du courtage (FA-091 à FA-097). La base revérifie tout. */

const NEEDS_REASON: BrokerageStatus[] = ["refused", "cancelled"];
const field = (data: FormData, key: string) => String(data.get(key) ?? "");

/** FA-091 : demande saisie par l'équipe pour un client enregistré. */
export function StaffBrokerageForm({
  countries,
  customerReference,
}: {
  countries: OriginCountry[];
  customerReference?: string;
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
          const res = await createStaffBrokerage({
            customerReference: field(data, "customerReference"),
            criteria: criteriaFromForm(data),
          });
          if (res.ok && res.data) router.push(`/admin/courtage/${res.data.id}`);
          return res;
        });
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-5">
        <FormField id="crt-customer" label="Référence client" hint="Ex. CLI-2026-00001">
          <Input
            {...fieldAria("crt-customer", undefined, "hint")}
            name="customerReference"
            defaultValue={customerReference}
            required
            className="max-w-xs uppercase"
          />
        </FormField>
        <CriteriaFields idPrefix="crt" countries={countries} />
        <Button type="submit" className="justify-self-start">
          {pending ? "Création…" : "Créer la demande"}
        </Button>
      </fieldset>
    </form>
  );
}

/** FA-092 : changement de statut manuel ; motif obligatoire pour refuser ou annuler. */
export function BrokerageStatusPanel({
  requestId,
  status,
}: {
  requestId: string;
  status: BrokerageStatus;
}) {
  const { feedback, pending, run } = useActionFeedback();
  const [target, setTarget] = useState<BrokerageStatus | null>(null);
  const [comment, setComment] = useState("");
  const options = manualBrokerageStatuses(status);
  if (options.length === 0) {
    return <ClosedPanel feedback={feedback}>Aucune action : statut final.</ClosedPanel>;
  }
  const needsReason = target !== null && NEEDS_REASON.includes(target);
  return (
    <div className="grid gap-4">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <div className="flex flex-wrap gap-2">
        {options.map((s) => (
          <Button
            key={s}
            type="button"
            variant={NEEDS_REASON.includes(s) ? "outline" : target === s ? "default" : "secondary"}
            disabled={pending}
            aria-pressed={target === s}
            onClick={() => {
              setTarget(s);
              setComment("");
            }}
          >
            {brokerageActionLabels[s] ?? s}
          </Button>
        ))}
      </div>
      {target ? (
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            run(
              () => changeBrokerageStatus({ requestId, status: target, comment }),
              () => setTarget(null),
            );
          }}
        >
          <Label htmlFor="crt-status-comment">
            {needsReason ? "Motif (obligatoire)" : "Commentaire (facultatif, visible du client)"}
          </Label>
          <textarea
            id="crt-status-comment"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={2}
            maxLength={500}
            required={needsReason}
            className={TEXTAREA}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              variant={needsReason ? "destructive" : "default"}
              disabled={pending || (needsReason && comment.trim().length === 0)}
            >
              {pending ? "Enregistrement…" : `Valider : ${brokerageActionLabels[target] ?? target}`}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => setTarget(null)}
            >
              Fermer
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

/** FA-091 : attribution à un commercial (ou retrait de l'attribution). */
export function AssignForm({
  requestId,
  assignedTo,
  assignees,
}: {
  requestId: string;
  assignedTo: string | null;
  assignees: Assignee[];
}) {
  const { feedback, pending, run } = useActionFeedback();
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(() => assignBrokerage({ requestId, assigneeId: field(data, "assigneeId") }));
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <Label htmlFor="crt-assignee">Responsable</Label>
      <div className="flex flex-wrap gap-2">
        <NativeSelect
          id="crt-assignee"
          name="assigneeId"
          defaultValue={assignedTo ?? ""}
          className="w-60"
          disabled={pending}
        >
          <option value="">Non attribuée</option>
          {assignees.map((a) => (
            <option key={a.id} value={a.id}>
              {a.full_name ?? "Sans nom"}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" variant="secondary" disabled={pending}>
          Attribuer
        </Button>
      </div>
    </form>
  );
}

/** FA-093 : commission (montant fixe ou pourcentage), visible du personnel seulement. */
export function CommissionForm({
  requestId,
  defaults,
}: {
  requestId: string;
  defaults: {
    type: "" | "fixed" | "percent";
    amount: string;
    percent: string;
    currency: "XOF" | "EUR";
  };
}) {
  const { feedback, pending, run } = useActionFeedback();
  const [type, setType] = useState(defaults.type);
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(() =>
          setBrokerageCommission({
            requestId,
            type,
            amount: field(data, "amount"),
            percent: field(data, "percent"),
            currency: field(data, "currency") === "EUR" ? "EUR" : "XOF",
          }),
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-3">
        <FormField id="crt-com-type" label="Type">
          <NativeSelect
            id="crt-com-type"
            value={type}
            onChange={(e) => setType(e.target.value as typeof type)}
          >
            <option value="">Aucune</option>
            <option value="fixed">Montant fixe</option>
            <option value="percent">Pourcentage</option>
          </NativeSelect>
        </FormField>
        {type === "fixed" ? (
          <FormField id="crt-com-amount" label="Montant">
            <Input
              {...fieldAria("crt-com-amount")}
              name="amount"
              inputMode="decimal"
              defaultValue={defaults.amount}
              required
            />
          </FormField>
        ) : null}
        {type === "percent" ? (
          <FormField id="crt-com-percent" label="Pourcentage (%)">
            <Input
              {...fieldAria("crt-com-percent")}
              name="percent"
              inputMode="decimal"
              defaultValue={defaults.percent}
              required
            />
          </FormField>
        ) : null}
        {type !== "" ? (
          <FormField id="crt-com-currency" label="Devise">
            <NativeSelect id="crt-com-currency" name="currency" defaultValue={defaults.currency}>
              <option value="XOF">XOF</option>
              <option value="EUR">EUR</option>
            </NativeSelect>
          </FormField>
        ) : null}
        <Button type="submit" variant="secondary" className="justify-self-start sm:col-span-3">
          {pending ? "Enregistrement…" : "Enregistrer la commission"}
        </Button>
      </fieldset>
    </form>
  );
}

/** FA-094 : nouvelle proposition de véhicule (la demande passe en « proposition envoyée »). */
export function ProposalForm({ requestId }: { requestId: string }) {
  const { feedback, pending, run } = useActionFeedback();
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        run(
          () =>
            addBrokerageProposal({
              requestId,
              description: field(data, "description"),
              price: field(data, "price"),
              currency: field(data, "currency") === "EUR" ? "EUR" : "XOF",
              vehicleReference: field(data, "vehicleReference"),
            }),
          () => form.reset(),
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-3">
          <FormField id="crt-prop-desc" label="Proposition (visible du client)">
            <textarea
              {...fieldAria("crt-prop-desc")}
              name="description"
              rows={3}
              maxLength={2000}
              required
              className={TEXTAREA}
            />
          </FormField>
        </div>
        <FormField id="crt-prop-price" label="Prix proposé (facultatif)">
          <Input {...fieldAria("crt-prop-price")} name="price" inputMode="decimal" />
        </FormField>
        <FormField id="crt-prop-currency" label="Devise">
          <NativeSelect id="crt-prop-currency" name="currency" defaultValue="XOF">
            <option value="XOF">XOF</option>
            <option value="EUR">EUR</option>
          </NativeSelect>
        </FormField>
        <FormField id="crt-prop-vehicle" label="Véhicule du stock (facultatif)" hint="VEH-…">
          <Input
            {...fieldAria("crt-prop-vehicle", undefined, "hint")}
            name="vehicleReference"
            className="uppercase"
          />
        </FormField>
        <Button type="submit" className="justify-self-start sm:col-span-3">
          {pending ? "Envoi…" : "Ajouter la proposition"}
        </Button>
      </fieldset>
    </form>
  );
}

/** FA-094 : réponse du client à une proposition, enregistrée par l'équipe. */
export function ProposalAnswer({
  requestId,
  proposalId,
}: {
  requestId: string;
  proposalId: string;
}) {
  const { feedback, pending, run } = useActionFeedback();
  return (
    <div className="grid gap-2">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={pending}
          onClick={() =>
            run(() => answerBrokerageProposal({ requestId, proposalId, accepted: true }))
          }
        >
          Acceptée par le client
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() =>
            run(() => answerBrokerageProposal({ requestId, proposalId, accepted: false }))
          }
        >
          Écarter
        </Button>
      </div>
    </div>
  );
}

/** FA-095 : journal des échanges avec le client (WhatsApp, appel, e-mail...). */
export function ExchangeForm({ requestId }: { requestId: string }) {
  const { feedback, pending, run } = useActionFeedback();
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        run(
          () =>
            logBrokerageExchange({
              requestId,
              channel: field(data, "channel") as ExchangeChannel,
              direction: field(data, "direction") as ExchangeDirection,
              body: field(data, "body"),
            }),
          () => form.reset(),
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
        <FormField id="crt-ex-channel" label="Canal">
          <NativeSelect id="crt-ex-channel" name="channel" defaultValue="whatsapp">
            {MESSAGE_CHANNELS.map((c) => (
              <option key={c} value={c}>
                {channelLabels[c]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="crt-ex-direction" label="Sens">
          <NativeSelect id="crt-ex-direction" name="direction" defaultValue="outbound">
            {MESSAGE_DIRECTIONS.map((d) => (
              <option key={d} value={d}>
                {directionLabels[d]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <div className="sm:col-span-2">
          <FormField id="crt-ex-body" label="Résumé de l'échange">
            <textarea
              {...fieldAria("crt-ex-body")}
              name="body"
              rows={3}
              maxLength={4000}
              required
              className={TEXTAREA}
            />
          </FormField>
        </div>
        <Button type="submit" variant="secondary" className="justify-self-start">
          {pending ? "Enregistrement…" : "Consigner l'échange"}
        </Button>
      </fieldset>
    </form>
  );
}

/** FA-096, FA-097 : transformation d'une demande acceptée en importation ou en réservation. */
export function ConvertPanel({ requestId }: { requestId: string }) {
  const router = useRouter();
  const { feedback, pending, run } = useActionFeedback();
  return (
    <div className="grid gap-4">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <Button
        type="button"
        disabled={pending}
        className="justify-self-start"
        onClick={() =>
          run(async () => {
            const res = await convertBrokerageToImport({ requestId });
            if (res.ok && res.data) router.push(`/admin/importations/${res.data.id}`);
            return res;
          })
        }
      >
        Transformer en importation
      </Button>
      <form
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          run(async () => {
            const res = await convertBrokerageToReservation({
              requestId,
              vehicleReference: field(data, "vehicleReference"),
            });
            if (res.ok && res.data) router.push(`/admin/reservations/${res.data.id}`);
            return res;
          });
        }}
      >
        <Label htmlFor="crt-conv-vehicle">Ou réserver un véhicule du stock</Label>
        <div className="flex flex-wrap gap-2">
          <Input
            id="crt-conv-vehicle"
            name="vehicleReference"
            placeholder="VEH-…"
            required
            disabled={pending}
            className="max-w-48 uppercase"
          />
          <Button type="submit" variant="secondary" disabled={pending}>
            Créer la réservation
          </Button>
        </div>
      </form>
    </div>
  );
}
