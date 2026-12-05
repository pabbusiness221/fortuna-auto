import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { can, isStaffRole } from "@/features/auth/permissions";
import { getCurrentUser } from "@/features/auth/session";
import { EXPENSE_PROOFS_BUCKET } from "@/features/expenses/labels";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Ouverture du justificatif d'une dépense (FA-181) : compartiment privé, URL signée valable
 * 60 secondes après contrôle de la permission. La RLS de la dépense et du stockage s'applique.
 */
export async function GET(
  _request: NextRequest,
  { params }: RouteContext<"/admin/depenses/justificatifs/[id]">,
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user || !isStaffRole(user.role) || !can(user.role, "expenses", "read")) {
    return new NextResponse("Accès refusé", { status: 403 });
  }
  if (!z.uuid().safeParse(id).success) return new NextResponse("Introuvable", { status: 404 });

  const supabase = await createSupabaseServerClient();
  const { data: expense } = await supabase
    .from("expenses")
    .select("proof_path")
    .eq("id", id)
    .maybeSingle<{ proof_path: string | null }>();
  if (!expense?.proof_path) return new NextResponse("Introuvable", { status: 404 });

  const { data, error } = await supabase.storage
    .from(EXPENSE_PROOFS_BUCKET)
    .createSignedUrl(expense.proof_path, 60);
  if (error || !data) return new NextResponse("Justificatif indisponible", { status: 404 });

  const response = NextResponse.redirect(data.signedUrl);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
