import { NextResponse } from "next/server";
import { z } from "zod";

import { VEHICLE_DOCUMENTS_BUCKET } from "@/features/vehicles/images";
import { createSupabasePublicClient } from "@/lib/supabase/public";

/**
 * Ouverture d'un document publiable d'une fiche (section 4.4). Rôle anonyme : la base ne
 * délivre un lien que si le document figure dans `vehicle_documents_public` (véhicule publié,
 * document marqué public). Lien signé valable 60 secondes, jamais mis en cache.
 */
const SIGNED_URL_SECONDS = 60;

export async function GET(_request: Request, ctx: RouteContext<"/vehicules/documents/[id]">) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return notFoundResponse();

  const supabase = createSupabasePublicClient();
  const { data: doc } = await supabase
    .from("vehicle_documents_public")
    .select("storage_path")
    .eq("id", id)
    .maybeSingle<{ storage_path: string }>();
  if (!doc) return notFoundResponse();

  const { data: signed } = await supabase.storage
    .from(VEHICLE_DOCUMENTS_BUCKET)
    .createSignedUrl(doc.storage_path, SIGNED_URL_SECONDS);
  if (!signed) return notFoundResponse();

  const response = NextResponse.redirect(signed.signedUrl, 307);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function notFoundResponse() {
  return new NextResponse("Document introuvable.", {
    status: 404,
    headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
  });
}
