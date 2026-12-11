import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/admin/page-header";
import { CategoryManager } from "@/components/admin/parts/category-manager";
import { Card, CardContent } from "@/components/ui/card";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { getPartReferenceData } from "@/features/parts/admin-queries";

export const metadata: Metadata = { title: "Catégories de pièces" };

/** FA-255 : catégories proposées dans le catalogue des pièces. */
export default async function PartCategoriesPage() {
  const user = await requirePermission("/admin/pieces/categories", "vehicles", "read");
  const { categories } = await getPartReferenceData();

  return (
    <>
      <Link
        href="/admin/pieces"
        className="text-muted-foreground mb-4 inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4" /> Pièces détachées
      </Link>
      <PageHeader
        title="Catégories de pièces"
        description="Une catégorie désactivée n'est plus proposée, mais reste affichée sur les pièces qui l'utilisent."
      />
      <Card>
        <CardContent>
          <CategoryManager categories={categories} readOnly={!can(user.role, "vehicles", "full")} />
        </CardContent>
      </Card>
    </>
  );
}
