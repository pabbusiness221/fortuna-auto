import type { Metadata } from "next";
import Link from "next/link";

import { StaffBrokerageForm } from "@/components/admin/brokerage/brokerage-forms";
import { PageHeader } from "@/components/admin/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/features/auth/session";
import { listOriginCountries } from "@/features/imports/reference-queries";
import { CUSTOMER_REFERENCE } from "@/schemas/brokerage";

export const metadata: Metadata = { title: "Nouvelle demande de courtage" };

/** FA-091 : demande saisie par l'équipe (téléphone, WhatsApp, agence). */
export default async function NewBrokeragePage({
  searchParams,
}: PageProps<"/admin/courtage/nouveau">) {
  await requirePermission("/admin/courtage/nouveau", "brokerage", "full");
  const { client } = await searchParams;
  const reference = typeof client === "string" ? client.trim().toUpperCase() : "";
  const countries = await listOriginCountries();

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/courtage" className="underline underline-offset-4">
          ← Courtage
        </Link>
      </p>
      <PageHeader
        title="Nouvelle demande de courtage"
        description="Pour un client déjà enregistré : créez d'abord sa fiche si besoin."
      />
      <Card className="max-w-3xl">
        <CardContent>
          <StaffBrokerageForm
            countries={countries}
            customerReference={CUSTOMER_REFERENCE.test(reference) ? reference : undefined}
          />
        </CardContent>
      </Card>
    </>
  );
}
