import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { can, isStaffRole } from "@/features/auth/permissions";
import { getCurrentUser } from "@/features/auth/session";
import { PAYMENT_PROOFS_BUCKET } from "@/features/payments/labels";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Ouverture du justificatif d'un paiement (section 9) : compartiment privé, URL signée valable
 * 60 secondes après contrôle de la permission. La RLS du paiement et du stockage s'applique.
 */
export async function GET(
  _request: NextRequest,
  { params }: RouteContext<"/admin/paiements/justificatifs/[id]">,
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user || !isStaffRole(user.role) || !can(user.role, "payments_record", "read")) {
    return new NextResponse("Accès refusé", { status: 403 });
  }
  if (!z.uuid().safeParse(id).success) return new NextResponse("Introuvable", { status: 404 });

  const supabase = await createSupabaseServerClient();
  const { data: payment } = await supabase
    .from("payments")
    .select("proof_path")
    .eq("id", id)
    .maybeSingle<{ proof_path: string | null }>();
  if (!payment?.proof_path) return new NextResponse("Introuvable", { status: 404 });

  const { data, error } = await supabase.storage
    .from(PAYMENT_PROOFS_BUCKET)
    .createSignedUrl(payment.proof_path, 60);
  if (error || !data) return new NextResponse("Justificatif indisponible", { status: 404 });

  const response = NextResponse.redirect(data.signedUrl);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
