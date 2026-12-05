import type { Metadata } from "next";
import Link from "next/link";

import { StaffReservationForm } from "@/components/admin/reservations/staff-reservation-form";
import { PageHeader } from "@/components/admin/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/features/auth/session";

export const metadata: Metadata = { title: "Nouvelle réservation" };

const CUSTOMER_REF = /^CLI-\d{4}-\d{5}$/;
const VEHICLE_REF = /^VEH-\d{4}-\d{5}$/;

function pick(value: string | string[] | undefined, pattern: RegExp) {
  const v = typeof value === "string" ? value.trim().toUpperCase() : "";
  return pattern.test(v) ? v : undefined;
}

/** Réservation saisie par l'équipe (client au point de vente, par téléphone ou WhatsApp). */
export default async function NewReservationPage({
  searchParams,
}: PageProps<"/admin/reservations/nouveau">) {
  await requirePermission("/admin/reservations/nouveau", "reservations", "full");
  const { client, vehicule } = await searchParams;

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/reservations" className="underline underline-offset-4">
          ← Réservations
        </Link>
      </p>
      <PageHeader
        title="Nouvelle réservation"
        description="Pour un client déjà enregistré : créez d'abord sa fiche si besoin."
      />
      <Card className="max-w-3xl">
        <CardContent>
          <StaffReservationForm
            customerReference={pick(client, CUSTOMER_REF)}
            vehicleReference={pick(vehicule, VEHICLE_REF)}
          />
        </CardContent>
      </Card>
    </>
  );
}
