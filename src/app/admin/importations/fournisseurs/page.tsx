import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";

import { SupplierForm, SupplierToggle } from "@/components/admin/imports/import-settings-forms";
import { PageHeader } from "@/components/admin/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/features/auth/permissions";
import { requireStaff } from "@/features/auth/session";
import { listSuppliers } from "@/features/imports/reference-queries";
import { countryLabel } from "@/features/vehicles/countries";

export const metadata: Metadata = { title: "Fournisseurs" };

/** FA-098 : fournisseurs (désactivés plutôt que supprimés). */
export default async function SuppliersPage() {
  const user = await requireStaff("/admin/importations/fournisseurs");
  if (!can(user.role, "imports", "full") && !can(user.role, "vehicle_costs", "full")) forbidden();
  const suppliers = await listSuppliers();

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/importations" className="underline underline-offset-4">
          ← Importations
        </Link>
      </p>
      <PageHeader
        title="Fournisseurs"
        description={`${suppliers.length} fournisseur${suppliers.length > 1 ? "s" : ""}`}
      />
      <div className="grid max-w-4xl gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Nouveau fournisseur</CardTitle>
          </CardHeader>
          <CardContent>
            <SupplierForm />
          </CardContent>
        </Card>
        {suppliers.map((s) => (
          <Card key={s.id} className={s.is_active ? undefined : "opacity-70"}>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle>
                {s.name}
                <span className="text-muted-foreground ml-2 text-sm font-normal">
                  {s.country_code ? countryLabel(s.country_code) : ""}
                  {s.is_active ? "" : " · désactivé"}
                </span>
              </CardTitle>
              <SupplierToggle supplierId={s.id} active={s.is_active} />
            </CardHeader>
            <CardContent>
              <SupplierForm supplier={s} />
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
