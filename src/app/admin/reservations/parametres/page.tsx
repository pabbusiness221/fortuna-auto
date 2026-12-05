import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/admin/page-header";
import { DepositTiersManager } from "@/components/admin/reservations/deposit-tiers";
import { ReservationSettingsForm } from "@/components/admin/reservations/settings-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/features/auth/session";
import { getReservationSettings } from "@/features/reservations/queries";
import { SALE_CURRENCIES, formatMoney, minorToDecimalString } from "@/utils/money";

export const metadata: Metadata = { title: "Paramètres des réservations" };

const toInput = (minor: number | null, currency: "XOF" | "EUR") =>
  minor === null ? "" : minorToDecimalString(minor, SALE_CURRENCIES[currency].decimals);

/** FA-079, FA-080 : acomptes, paliers, durées et conditions (Super administrateur). */
export default async function ReservationSettingsPage() {
  await requirePermission("/admin/reservations/parametres", "administration", "full");
  const settings = await getReservationSettings();
  if (!settings) notFound();

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/reservations" className="underline underline-offset-4">
          ← Réservations
        </Link>
      </p>
      <PageHeader
        title="Paramètres des réservations"
        description="Tant qu'aucun acompte ni durée de validité n'est défini, la réservation en ligne reste fermée."
      />
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Card>
          <CardHeader>
            <CardTitle>Acomptes, durées et conditions</CardTitle>
          </CardHeader>
          <CardContent>
            <ReservationSettingsForm
              defaults={{
                depositXof: toInput(settings.depositDefaultXofMinor, "XOF"),
                depositEur: toInput(settings.depositDefaultEurMinor, "EUR"),
                validityHours: settings.validityHours?.toString() ?? "",
                paymentDelayHours: settings.paymentDelayHours?.toString() ?? "",
                cancellationTerms: settings.cancellationTerms ?? "",
                refundTerms: settings.refundTerms ?? "",
              }}
            />
          </CardContent>
        </Card>
        <Card className="content-start">
          <CardHeader>
            <CardTitle>Paliers selon le prix</CardTitle>
          </CardHeader>
          <CardContent>
            <DepositTiersManager
              tiers={settings.tiers.map((t) => ({
                id: t.id,
                currency: t.currency_code,
                minPriceLabel: formatMoney(t.min_price_minor, SALE_CURRENCIES[t.currency_code]),
                depositLabel: formatMoney(t.deposit_minor, SALE_CURRENCIES[t.currency_code]),
              }))}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
