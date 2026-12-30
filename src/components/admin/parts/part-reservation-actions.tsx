"use client";

import { useState } from "react";

import { ClosedPanel } from "@/components/forms/closed-panel";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  changePartReservationStatus,
  confirmPartReservation,
} from "@/features/parts/reservation-actions";
import type { PartFulfilment, PartReservationStatus } from "@/features/parts/reservation-labels";

const TEXTAREA =
  "border-input focus-visible:border-ring focus-visible:ring-ring/50 w-full rounded-md border bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm";

/**
 * FA-256 : traitement d'une réservation de pièce. En attente : confirmer (prix, frais de
 * livraison, date limite ; le stock est déduit) ou annuler. Confirmée : remise ou annulation
 * (stock rendu). La base revérifie chaque transition et le stock disponible.
 */
export function PartReservationActions({
  reservationId,
  status,
  fulfilment,
  currency,
  defaultUnitPrice,
  stock,
  quantity,
}: {
  reservationId: string;
  status: PartReservationStatus;
  fulfilment: PartFulfilment;
  currency: string;
  /** Prix affiché lors de la demande, en saisie décimale (vide : prix sur demande). */
  defaultUnitPrice: string;
  stock: number;
  quantity: number;
}) {
  const { feedback, pending, run } = useActionFeedback();
  const [unitPrice, setUnitPrice] = useState(defaultUnitPrice);
  const [deliveryFee, setDeliveryFee] = useState("");
  const [deadlineDay, setDeadlineDay] = useState("");
  const [reason, setReason] = useState("");
  const [cancelling, setCancelling] = useState(false);

  if (status !== "pending" && status !== "confirmed") {
    return <ClosedPanel feedback={feedback}>Aucune action : réservation close.</ClosedPanel>;
  }

  return (
    <div className="grid gap-5">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}

      {status === "pending" ? (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() =>
              confirmPartReservation({
                reservationId,
                unitPrice,
                deliveryFee: fulfilment === "delivery" ? deliveryFee : "",
                deadlineDay,
                currency,
              }),
            );
          }}
        >
          {stock < quantity ? (
            <p className="text-sm text-amber-900">
              Stock actuel : {stock} pour {quantity} demandée(s). Mettez le stock à jour à réception
              de la pièce avant de confirmer.
            </p>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField id="rp-unit" label={`Prix unitaire (${currency})`}>
              <Input
                id="rp-unit"
                inputMode="decimal"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                required
              />
            </FormField>
            {fulfilment === "delivery" ? (
              <FormField
                id="rp-fee"
                label={`Frais de livraison (${currency})`}
                hint="0 s'ils sont offerts."
              >
                <Input
                  id="rp-fee"
                  inputMode="decimal"
                  value={deliveryFee}
                  onChange={(e) => setDeliveryFee(e.target.value)}
                  required
                  aria-describedby="rp-fee-aide"
                />
              </FormField>
            ) : null}
            <FormField
              id="rp-deadline"
              label={fulfilment === "delivery" ? "Livraison au plus tard le" : "À retirer avant le"}
            >
              <Input
                id="rp-deadline"
                type="date"
                value={deadlineDay}
                onChange={(e) => setDeadlineDay(e.target.value)}
                required
              />
            </FormField>
          </div>
          <div>
            <Button type="submit" disabled={pending}>
              Confirmer la réservation
            </Button>
          </div>
        </form>
      ) : (
        <div>
          <Button
            type="button"
            disabled={pending}
            onClick={() =>
              run(() =>
                changePartReservationStatus({ reservationId, status: "fulfilled", reason: "" }),
              )
            }
          >
            Pièce remise au client
          </Button>
        </div>
      )}

      <div className="grid gap-2 border-t pt-4">
        {cancelling ? (
          <form
            className="grid gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () => changePartReservationStatus({ reservationId, status: "cancelled", reason }),
                () => setCancelling(false),
              );
            }}
          >
            <Label htmlFor="rp-reason">Motif de l&apos;annulation</Label>
            <textarea
              id="rp-reason"
              className={TEXTAREA}
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
            <div className="flex gap-2">
              <Button type="submit" variant="destructive" disabled={pending}>
                Annuler la réservation
              </Button>
              <Button type="button" variant="ghost" onClick={() => setCancelling(false)}>
                Retour
              </Button>
            </div>
          </form>
        ) : (
          <div>
            <Button type="button" variant="outline" onClick={() => setCancelling(true)}>
              Annuler la réservation…
            </Button>
          </div>
        )}
        {status === "confirmed" ? (
          <p className="text-muted-foreground text-xs">
            Annuler une réservation confirmée remet la quantité réservée en stock.
          </p>
        ) : null}
      </div>
    </div>
  );
}
