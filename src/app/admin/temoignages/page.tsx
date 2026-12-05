import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/admin/page-header";
import {
  TestimonialActions,
  TestimonialForm,
} from "@/components/admin/testimonials/testimonial-forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/features/auth/session";
import { listStaffTestimonials } from "@/features/testimonials/queries";
import { formatDate } from "@/utils/dates";

export const metadata: Metadata = { title: "Témoignages" };

/**
 * Témoignages clients (section 4.1 point 12, v2.1) : Super administrateur et Gestionnaire.
 * Seuls les témoignages réels, publiés et non archivés apparaissent sur le site.
 */
export default async function TestimonialsPage({ searchParams }: PageProps<"/admin/temoignages">) {
  await requirePermission("/admin/temoignages", "vehicles", "full");
  const archived = (await searchParams).archives === "1";
  const testimonials = await listStaffTestimonials(archived);

  return (
    <>
      <PageHeader
        title="Témoignages"
        description="Avis réels de clients, publiés avec leur accord. Un témoignage n'est jamais supprimé : il est archivé."
      />

      {!archived ? (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Nouveau témoignage</CardTitle>
          </CardHeader>
          <CardContent>
            <TestimonialForm />
          </CardContent>
        </Card>
      ) : null}

      <p className="mb-4 text-sm">
        <Link
          href={archived ? "/admin/temoignages" : "/admin/temoignages?archives=1"}
          className="underline underline-offset-4"
        >
          {archived ? "← Témoignages actifs" : "Voir les témoignages archivés"}
        </Link>
      </p>

      {testimonials.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border bg-white p-4 text-sm">
          {archived ? "Aucun témoignage archivé." : "Aucun témoignage pour l'instant."}
        </p>
      ) : (
        <ul className="grid gap-3">
          {testimonials.map((t) => (
            <li key={t.id} className="grid gap-3 rounded-xl border bg-white p-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{t.author_name}</span>
                {t.author_city ? (
                  <span className="text-muted-foreground">· {t.author_city}</span>
                ) : null}
                {t.rating ? <span className="text-muted-foreground">· {t.rating} / 5</span> : null}
                <Badge variant={t.is_published ? "default" : "secondary"}>
                  {t.archived_at ? "Archivé" : t.is_published ? "Publié" : "Non publié"}
                </Badge>
                <span className="text-muted-foreground text-xs">
                  Ordre {t.position} · ajouté le {formatDate(t.created_at)}
                </span>
              </div>
              <blockquote className="border-brand-gold border-l-2 pl-3 whitespace-pre-line">
                {t.body}
              </blockquote>
              {!t.archived_at ? <TestimonialActions testimonial={t} /> : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
