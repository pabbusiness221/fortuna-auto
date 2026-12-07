import { NextResponse } from "next/server";

import { isStaffRole } from "@/features/auth/permissions";
import { getCurrentUser } from "@/features/auth/session";
import { getAdminNewCounts } from "@/features/notifications/admin-counts";

/**
 * Compteurs de nouvelles demandes (FA-242), interrogés régulièrement par la cloche et les
 * badges du menu de l'administration. Réservé au personnel ; jamais mis en cache.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || !isStaffRole(user.role)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  try {
    const counts = await getAdminNewCounts(user.role);
    return NextResponse.json(counts, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Compteurs administration :", (error as Error).message);
    return NextResponse.json({ error: "Indisponible" }, { status: 500 });
  }
}
