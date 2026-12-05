import Link from "next/link";
import { Suspense } from "react";

import { ClaimRecordsButton } from "@/components/account/claim-records-button";
import { ReservationStatusBadge } from "@/components/reservations/reservation-status-badge";
import { Card, CardContent } from "@/components/ui/card";
import { getMyCustomer, listMyReservations } from "@/features/account/queries";
import { requireCustomer } from "@/features/auth/session";
import { formatPaymentAmount } from "@/features/payments/format";
import { formatDate } from "@/utils/dates";

/** FA-199 : réservations du client, de la plus récente à la plus ancienne. */
export default function AccountPage() {
  return (
    <Suspense fallback={<div className="bg-muted h-64 animate-pulse rounded-2xl" />}>
      <AccountContent />
    </Suspense>
  );
}

async function AccountContent() {
  const user = await requireCustomer("/compte");
  const [customer, reservations] = await Promise.all([
    getMyCustomer(user.id),
    listMyReservations(),
  ]);

  return (
    <div className="grid gap-8">
      <header>
        <h1 className="font-display-wide text-brand-black text-3xl font-black tracking-tight">
          Bonjour{customer ? ` ${customer.first_name}` : ""}
        </h1>
        <p className="text-brand-gray-dark/70 mt-1 text-sm">
          {customer ? `Client ${customer.reference} · ` : ""}
          {user.email}
        </p>
      </header>

      {!customer ? (
        <Card className="border-brand-gold">
          <CardContent className="grid gap-2 text-sm">
            <p className="font-semibold">Complétez votre profil</p>
            <p>
              Indiquez vos nom et téléphone pour que nos équipes puissent vous recontacter au sujet
              de vos demandes.
            </p>
            <Link href="/compte/profil" className="font-medium underline underline-offset-4">
              Compléter mon profil
            </Link>
          </CardContent>
        </Card>
      ) : null}

      <section aria-labelledby="mes-reservations" className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="mes-reservations" className="text-brand-black text-xl font-bold">
            Mes réservations
          </h2>
          <ClaimRecordsButton />
        </div>
        {reservations.length === 0 ? (
          <Card>
            <CardContent className="text-brand-gray-dark/80 py-8 text-center text-sm">
              Aucune réservation pour le moment.{" "}
              <Link href="/vehicules" className="font-medium underline underline-offset-4">
                Découvrir nos véhicules
              </Link>
            </CardContent>
          </Card>
        ) : (
          <ul className="grid gap-3">
            {reservations.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/compte/reservations/${r.id}`}
                  className="hover:border-brand-gold focus-visible:ring-ring/50 grid gap-2 rounded-xl border bg-white p-4 outline-none focus-visible:ring-[3px] sm:grid-cols-[1fr_auto] sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{r.vehicle_label ?? "Véhicule"}</p>
                    <p className="text-brand-gray-dark/70 text-xs">
                      {r.reference} · demandée le {formatDate(r.created_at)} · acompte{" "}
                      {formatPaymentAmount(r.deposit_amount_minor, r.currency_code)}
                    </p>
                  </div>
                  <ReservationStatusBadge status={r.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-brand-gray-dark/70 text-xs">
        Le suivi de vos demandes d&apos;importation et de courtage arrivera prochainement dans cet
        espace.
      </p>
    </div>
  );
}
