import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/admin/page-header";
import { BillingSettingsForm } from "@/components/admin/sales/sale-forms";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/features/auth/session";
import { getBillingSettings } from "@/features/sales/queries";

export const metadata: Metadata = { title: "Paramètres de facturation" };

/** FA-207, FA-208 : mentions légales et mention fiscale des documents (Super administrateur). */
export default async function BillingSettingsPage() {
  await requirePermission("/admin/ventes/parametres", "administration", "full");
  const settings = await getBillingSettings();
  const missing = [
    !settings.legalName && "raison sociale",
    !settings.ninea && "NINEA",
    !settings.rccm && "RCCM",
    !settings.address && "adresse",
  ].filter(Boolean);

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/ventes" className="underline underline-offset-4">
          ← Ventes
        </Link>
      </p>
      <PageHeader
        title="Paramètres de facturation"
        description="Imprimés sur les confirmations, reçus et factures au moment de leur émission. Un document émis ne change plus."
      />
      {missing.length > 0 || !settings.invoiceTaxMention ? (
        <p className="mb-4 rounded-lg border border-amber-600/40 bg-amber-50 p-4 text-sm text-amber-900">
          {missing.length > 0
            ? `À compléter avant toute émission de document : ${missing.join(", ")}.`
            : null}{" "}
          {!settings.invoiceTaxMention
            ? "Aucune facture ne peut être émise tant que la mention fiscale n'est pas définie avec le comptable."
            : null}
        </p>
      ) : null}
      <Card>
        <CardContent>
          <BillingSettingsForm defaults={settings} />
        </CardContent>
      </Card>
    </>
  );
}
