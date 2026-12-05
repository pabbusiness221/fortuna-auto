import { NextResponse, type NextRequest } from "next/server";

import { can, isStaffRole } from "@/features/auth/permissions";
import { getCurrentUser } from "@/features/auth/session";
import { EXPORT_PERMISSIONS, exportFilename, isExportType, toCsv } from "@/features/dashboard/csv";
import { exportTable } from "@/features/dashboard/exports";
import { resolvePeriod } from "@/features/dashboard/period";
import { todayInDakar } from "@/utils/dates";

/**
 * Export tableur d'une période (FA-132) : ventes, dépenses ou paiements. Permission vérifiée
 * ici, puis RLS en base sur chaque ligne. Réponse jamais mise en cache.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/admin/exports/[type]">) {
  const { type } = await params;
  if (!isExportType(type)) return new NextResponse("Introuvable", { status: 404 });

  const user = await getCurrentUser();
  if (!user) {
    const login = new URL("/connexion", request.url);
    login.searchParams.set("suivant", "/admin/dashboard");
    return NextResponse.redirect(login);
  }
  if (!isStaffRole(user.role) || !can(user.role, EXPORT_PERMISSIONS[type], "read")) {
    return new NextResponse("Accès refusé", { status: 403 });
  }

  const period = resolvePeriod(Object.fromEntries(request.nextUrl.searchParams), todayInDakar());
  const table = await exportTable(type, period);
  if (table.truncated) {
    return new NextResponse(
      "Trop de lignes sur cette période pour un seul export : réduisez la période.",
      { status: 413, headers: { "Content-Type": "text/plain; charset=utf-8" } },
    );
  }

  return new NextResponse(toCsv(table.header, table.rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFilename(type, period.from, period.to)}"`,
      "Cache-Control": "no-store",
    },
  });
}
