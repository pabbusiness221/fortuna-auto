"use client";

import { useAdminNewCounts } from "@/components/admin/notifications/admin-new-counts";
import { badgeLabel, type AdminNewKind } from "@/features/notifications/admin-kinds";

/** Pastille du menu : nombre de nouvelles demandes de la rubrique (FA-242). */
export function NavNewBadge({ kind }: { kind: AdminNewKind }) {
  const count = useAdminNewCounts()?.[kind] ?? 0;
  if (count <= 0) return null;
  return (
    <span className="bg-brand-gold text-brand-black ml-auto inline-flex min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-xs leading-5 font-bold tabular-nums">
      {badgeLabel(count)}
      <span className="sr-only"> {count > 1 ? "nouvelles" : "nouvelle"}</span>
    </span>
  );
}
