import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/features/auth/session";
import { IMPORT_DOCUMENTS_BUCKET } from "@/features/imports/labels";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Ouverture d'un document d'importation (FA-104) : compartiment privé, URL signée valable
 * 60 secondes. La RLS décide : le personnel lit tous les documents, le client seulement les
 * documents visibles de ses propres dossiers.
 */
export async function GET(
  _request: NextRequest,
  { params }: RouteContext<"/documents/importations/[id]">,
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Connexion requise", { status: 401 });
  if (!z.uuid().safeParse(id).success) return new NextResponse("Introuvable", { status: 404 });

  const supabase = await createSupabaseServerClient();
  const { data: doc } = await supabase
    .from("import_documents")
    .select("storage_path")
    .eq("id", id)
    .maybeSingle<{ storage_path: string }>();
  if (!doc) return new NextResponse("Introuvable", { status: 404 });

  const { data, error } = await supabase.storage
    .from(IMPORT_DOCUMENTS_BUCKET)
    .createSignedUrl(doc.storage_path, 60);
  if (error || !data) return new NextResponse("Document indisponible", { status: 404 });

  const response = NextResponse.redirect(data.signedUrl);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
