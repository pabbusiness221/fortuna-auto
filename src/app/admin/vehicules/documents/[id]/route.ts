import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { can, isStaffRole } from "@/features/auth/permissions";
import { getCurrentUser } from "@/features/auth/session";
import { VEHICLE_DOCUMENTS_BUCKET } from "@/features/vehicles/images";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Ouverture d'un document de véhicule (FA-059) : le compartiment est privé. Après contrôle de
 * la permission, redirection vers une URL signée valable 60 secondes. La RLS décide si la
 * fiche du document est visible (la facture d'achat reste cachée du Commercial).
 */
export async function GET(
  _request: NextRequest,
  { params }: RouteContext<"/admin/vehicules/documents/[id]">,
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user || !isStaffRole(user.role) || !can(user.role, "vehicles", "read")) {
    return new NextResponse("Accès refusé", { status: 403 });
  }
  if (!z.uuid().safeParse(id).success) return new NextResponse("Introuvable", { status: 404 });

  const supabase = await createSupabaseServerClient();
  const { data: document } = await supabase
    .from("vehicle_documents")
    .select("storage_path")
    .eq("id", id)
    .maybeSingle<{ storage_path: string }>();
  if (!document) return new NextResponse("Introuvable", { status: 404 });

  const { data, error } = await supabase.storage
    .from(VEHICLE_DOCUMENTS_BUCKET)
    .createSignedUrl(document.storage_path, 60);
  if (error || !data) return new NextResponse("Document indisponible", { status: 404 });

  const response = NextResponse.redirect(data.signedUrl);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
