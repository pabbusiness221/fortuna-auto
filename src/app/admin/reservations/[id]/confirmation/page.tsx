import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { PrintButton } from "@/components/documents/print-button";
import { ReservationConfirmation } from "@/components/reservations/reservation-confirmation";
import { requirePermission } from "@/features/auth/session";
import { getReservation } from "@/features/reservations/queries";
import { getPublicSettings } from "@/features/site/settings";

export const metadata: Metadata = { title: "Confirmation de réservation" };

/** FA-088 : confirmation imprimable (réservation confirmée ou terminée). */
export default async function ReservationConfirmationPage({
  params,
}: PageProps<"/admin/reservations/[id]/confirmation">) {
  const { id } = await params;
  await requirePermission(`/admin/reservations/${id}/confirmation`, "reservations", "read");
  if (!z.uuid().safeParse(id).success) notFound();
  const [reservation, settings] = await Promise.all([getReservation(id), getPublicSettings()]);
  if (!reservation || !["confirmed", "completed"].includes(reservation.status)) notFound();
  const c = reservation.customer;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/admin/reservations/${id}`} className="text-sm underline underline-offset-4">
          ← Réservation {reservation.reference}
        </Link>
        <PrintButton />
      </div>
      <ReservationConfirmation
        reservation={reservation}
        settings={settings}
        customer={{
          name: c ? `${c.first_name} ${c.last_name}` : "Client",
          phoneE164: c?.phone_e164,
          email: c?.email ?? undefined,
        }}
      />
    </div>
  );
}
