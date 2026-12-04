import type { Metadata } from "next";

import { PageHeader } from "@/components/admin/page-header";
import { VehicleForm } from "@/components/admin/vehicles/vehicle-form";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/features/auth/session";
import { EMPTY_VEHICLE_FORM } from "@/features/vehicles/form-values";
import { getReferenceData } from "@/features/vehicles/queries";

export const metadata: Metadata = { title: "Nouveau véhicule" };

/** FA-054 : un véhicule est créé en brouillon ; photos et publication se font ensuite. */
export default async function NewVehiclePage() {
  await requirePermission("/admin/vehicules/nouveau", "vehicles", "full");
  const { brands, categories } = await getReferenceData(true);

  return (
    <>
      <PageHeader
        title="Nouveau véhicule"
        description="Le véhicule est créé en brouillon : ajoutez ensuite les photos, puis publiez-le."
      />
      <Card>
        <CardContent>
          <VehicleForm defaultValues={EMPTY_VEHICLE_FORM} brands={brands} categories={categories} />
        </CardContent>
      </Card>
    </>
  );
}
