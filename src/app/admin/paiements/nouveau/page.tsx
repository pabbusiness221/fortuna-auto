import type { Metadata } from "next";

import { PageHeader } from "@/components/admin/page-header";
import { RecordPaymentForm } from "@/components/admin/payments/record-payment-form";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/features/auth/session";
import { OPERATION_REFERENCE } from "@/schemas/payment";
import { todayInDakar } from "@/utils/dates";

export const metadata: Metadata = { title: "Enregistrer un paiement" };

/** FA-192 : enregistrement (Commercial, Comptable, Super administrateur). */
export default async function NewPaymentPage({
  searchParams,
}: PageProps<"/admin/paiements/nouveau">) {
  await requirePermission("/admin/paiements/nouveau", "payments_record", "create");
  const { operation } = await searchParams;
  const reference =
    typeof operation === "string" && OPERATION_REFERENCE.test(operation.toUpperCase())
      ? operation.toUpperCase()
      : undefined;

  return (
    <>
      <PageHeader
        title="Enregistrer un paiement"
        description="Le paiement reste « En attente » jusqu'à sa confirmation par la comptabilité."
      />
      <Card>
        <CardContent>
          <RecordPaymentForm operationReference={reference} today={todayInDakar()} />
        </CardContent>
      </Card>
    </>
  );
}
