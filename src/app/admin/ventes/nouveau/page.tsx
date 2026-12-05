import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/admin/page-header";
import { SaleForm, type SaleFormDefaults } from "@/components/admin/sales/sale-forms";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/features/auth/session";
import { listSaleResponsibles } from "@/features/sales/queries";
import { CUSTOMER_REFERENCE, VEHICLE_REFERENCE } from "@/schemas/brokerage";
import { BROKERAGE_REFERENCE, IMPORT_REFERENCE, RESERVATION_REFERENCE } from "@/schemas/sale";
import { todayInDakar } from "@/utils/dates";

export const metadata: Metadata = { title: "Nouvelle vente" };

const pick = (value: string | string[] | undefined, pattern: RegExp) => {
  const v = typeof value === "string" ? value.trim().toUpperCase() : "";
  return pattern.test(v) ? v : undefined;
};

/** FA-115, FA-116 : création (Commercial, Comptable, Super administrateur). */
export default async function NewSalePage({ searchParams }: PageProps<"/admin/ventes/nouveau">) {
  await requirePermission("/admin/ventes/nouveau", "sales", "create");
  const params = await searchParams;
  const defaults: SaleFormDefaults = {
    customerReference: pick(params.client, CUSTOMER_REFERENCE),
    vehicleReference: pick(params.vehicule, VEHICLE_REFERENCE),
    reservationReference: pick(params.reservation, RESERVATION_REFERENCE),
    importReference: pick(params.importation, IMPORT_REFERENCE),
    brokerageReference: pick(params.courtage, BROKERAGE_REFERENCE),
    currency: params.devise === "EUR" ? "EUR" : "XOF",
  };
  const staff = await listSaleResponsibles();

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/ventes" className="underline underline-offset-4">
          ← Ventes
        </Link>
      </p>
      <PageHeader
        title="Nouvelle vente"
        description="La vente reste « En cours » jusqu'à sa finalisation par la comptabilité."
      />
      <Card>
        <CardContent>
          <SaleForm defaults={defaults} staff={staff} today={todayInDakar()} />
        </CardContent>
      </Card>
    </>
  );
}
