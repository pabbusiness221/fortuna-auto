import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { PrintButton } from "@/components/documents/print-button";
import { ReservationConfirmation } from "@/components/reservations/reservation-confirmation";
import { getMyCustomer } from "@/features/account/queries";
import { requireCustomer } from "@/features/auth/session";
import { getReservation } from "@/features/reservations/queries";
import { getPublicSettings } from "@/features/site/settings";

export const metadata: Metadata = { title: "Confirmation de réservation" };

/** FA-088 : confirmation imprimable, disponible une fois la réservation confirmée. */
export default function MyConfirmationPage({
  params,
}: PageProps<"/compte/reservations/[id]/confirmation">) {
  return (
    <Suspense fallback={<div className="bg-muted h-[60vh] animate-pulse rounded-md" />}>
      <ConfirmationContent params={params} />
    </Suspense>
  );
}

async function ConfirmationContent({
  params,
}: Pick<PageProps<"/compte/reservations/[id]/confirmation">, "params">) {
  const { id } = await params;
  const user = await requireCustomer(`/compte/reservations/${id}/confirmation`);
  if (!z.uuid().safeParse(id).success) notFound();
  const [reservation, customer, settings] = await Promise.all([
    getReservation(id),
    getMyCustomer(user.id),
    getPublicSettings(),
  ]);
  if (!reservation || !["confirmed", "completed"].includes(reservation.status)) notFound();

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/compte/reservations/${id}`} className="text-sm underline underline-offset-4">
          ← Ma réservation
        </Link>
        <PrintButton />
      </div>
      <ReservationConfirmation
        reservation={reservation}
        settings={settings}
        customer={{
          name: customer
            ? `${customer.first_name} ${customer.last_name}`
            : (user.fullName ?? user.email ?? "Client"),
          phoneE164: customer?.phone_e164,
          email: customer?.email ?? user.email ?? undefined,
          address: [customer?.address, customer?.city].filter(Boolean).join(", ") || undefined,
        }}
      />
    </div>
  );
}
