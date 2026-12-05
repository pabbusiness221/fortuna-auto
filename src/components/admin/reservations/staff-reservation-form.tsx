"use client";

import { useRouter } from "next/navigation";

import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createStaffReservation } from "@/features/reservations/actions";

const TEXTAREA =
  "border-input focus-visible:border-ring focus-visible:ring-ring/50 w-full rounded-md border bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm";

/** Réservation saisie par l'équipe pour un client enregistré (acompte calculé en base). */
export function StaffReservationForm({
  customerReference,
  vehicleReference,
}: {
  customerReference?: string;
  vehicleReference?: string;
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
          const res = await createStaffReservation({
            customerReference: String(data.get("customerReference") ?? ""),
            vehicleReference: String(data.get("vehicleReference") ?? ""),
            comment: String(data.get("comment") ?? ""),
          });
          if (res.ok && res.data) router.push(`/admin/reservations/${res.data.id}`);
          return res;
        });
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-5 sm:grid-cols-2">
        <FormField id="res-customer" label="Référence client" hint="Ex. CLI-2026-00001">
          <Input
            {...fieldAria("res-customer", undefined, "hint")}
            name="customerReference"
            defaultValue={customerReference}
            required
            className="uppercase"
          />
        </FormField>
        <FormField
          id="res-vehicle"
          label="Référence véhicule"
          hint="Véhicule publié et disponible, ex. VEH-2026-00001"
        >
          <Input
            {...fieldAria("res-vehicle", undefined, "hint")}
            name="vehicleReference"
            defaultValue={vehicleReference}
            required
            className="uppercase"
          />
        </FormField>
        <div className="sm:col-span-2">
          <FormField id="res-comment" label="Commentaire (facultatif)">
            <textarea
              {...fieldAria("res-comment")}
              name="comment"
              rows={3}
              maxLength={1000}
              className={TEXTAREA}
            />
          </FormField>
        </div>
        <p className="text-muted-foreground text-xs sm:col-span-2">
          La demande est créée « En attente » avec l&apos;acompte configuré pour ce véhicule ; le
          client a accepté les conditions de réservation auprès de l&apos;équipe.
        </p>
        <Button type="submit" className="justify-self-start">
          {pending ? "Création…" : "Créer la réservation"}
        </Button>
      </fieldset>
    </form>
  );
}
