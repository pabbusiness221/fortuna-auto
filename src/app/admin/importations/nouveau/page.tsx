import type { Metadata } from "next";
import Link from "next/link";

import { ImportForm } from "@/components/admin/imports/import-forms";
import { PageHeader } from "@/components/admin/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/features/auth/session";
import { listCurrencies, listOriginCountries } from "@/features/imports/reference-queries";
import { CUSTOMER_REFERENCE } from "@/schemas/brokerage";
import { EMPTY_IMPORT } from "@/schemas/import";

export const metadata: Metadata = { title: "Nouveau dossier d'importation" };

/** FA-096 : ouverture d'un dossier d'importation. */
export default async function NewImportPage({
  searchParams,
}: PageProps<"/admin/importations/nouveau">) {
  await requirePermission("/admin/importations/nouveau", "imports", "full");
  const { client } = await searchParams;
  const reference = typeof client === "string" ? client.trim().toUpperCase() : "";
  const [countries, currencies] = await Promise.all([listOriginCountries(), listCurrencies()]);

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/importations" className="underline underline-offset-4">
          ← Importations
        </Link>
      </p>
      <PageHeader
        title="Nouveau dossier d'importation"
        description="Le client et la fiche véhicule peuvent être ajoutés plus tard."
      />
      <Card className="max-w-3xl">
        <CardContent>
          <ImportForm
            defaults={{
              ...EMPTY_IMPORT,
              customerReference: CUSTOMER_REFERENCE.test(reference) ? reference : "",
            }}
            countries={countries}
            currencies={currencies}
          />
        </CardContent>
      </Card>
    </>
  );
}
