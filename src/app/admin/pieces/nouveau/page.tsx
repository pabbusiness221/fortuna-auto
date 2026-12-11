import type { Metadata } from "next";

import { PageHeader } from "@/components/admin/page-header";
import { PartForm } from "@/components/admin/parts/part-form";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/features/auth/session";
import { getPartReferenceData } from "@/features/parts/admin-queries";
import { EMPTY_SPARE_PART_FORM } from "@/schemas/spare-part";

export const metadata: Metadata = { title: "Nouvelle pièce" };

/** FA-255 : une pièce est créée en brouillon ; photos et publication se font ensuite. */
export default async function NewSparePartPage() {
  await requirePermission("/admin/pieces/nouveau", "vehicles", "full");
  const { categories, brands } = await getPartReferenceData();

  return (
    <>
      <PageHeader
        title="Nouvelle pièce"
        description="La pièce est créée en brouillon : ajoutez ensuite les photos, puis publiez-la au catalogue."
      />
      <Card>
        <CardContent>
          <PartForm defaultValues={EMPTY_SPARE_PART_FORM} categories={categories} brands={brands} />
        </CardContent>
      </Card>
    </>
  );
}
