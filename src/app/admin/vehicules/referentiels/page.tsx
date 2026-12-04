import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/admin/page-header";
import { ReferenceManager } from "@/components/admin/vehicles/reference-manager";
import { requirePermission } from "@/features/auth/session";
import { getReferenceData } from "@/features/vehicles/queries";

export const metadata: Metadata = { title: "Marques, modèles et catégories" };

export default async function ReferencePage() {
  await requirePermission("/admin/vehicules/referentiels", "vehicles", "full");
  const { brands, categories } = await getReferenceData(false);

  return (
    <>
      <Link
        href="/admin/vehicules"
        className="text-muted-foreground mb-4 inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4" /> Véhicules
      </Link>
      <PageHeader
        title="Marques, modèles et catégories"
        description="Une marque ou un modèle utilisé n'est jamais supprimé : désactivé, il disparaît des formulaires."
      />
      <ReferenceManager brands={brands} categories={categories} />
    </>
  );
}
