import type { Metadata } from "next";

import { PageHeader } from "@/components/admin/page-header";
import { RecordPaymentForm } from "@/components/admin/payments/record-payment-form";
import { Card, CardContent } from "@/components/ui/card";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { listCurrencies, listExchangeRates } from "@/features/imports/reference-queries";
import { OPERATION_REFERENCE } from "@/schemas/payment";
import { todayInDakar } from "@/utils/dates";

export const metadata: Metadata = { title: "Enregistrer un paiement" };

/** FA-192 : enregistrement (Commercial, Comptable, Super administrateur). */
export default async function NewPaymentPage({
  searchParams,
}: PageProps<"/admin/paiements/nouveau">) {
  const user = await requirePermission("/admin/paiements/nouveau", "payments_record", "create");
  // FA-124 : les taux ne sont lisibles que des rôles ayant les coûts en lecture.
  const withRates = can(user.role, "vehicle_costs", "read");
  const [currencies, rates] = withRates
    ? await Promise.all([listCurrencies(), listExchangeRates()])
    : [[], []];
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
          <RecordPaymentForm
            operationReference={reference}
            today={todayInDakar()}
            currencies={currencies.filter((c) => c.isActive).map((c) => c.code)}
            rates={rates}
          />
        </CardContent>
      </Card>
    </>
  );
}
