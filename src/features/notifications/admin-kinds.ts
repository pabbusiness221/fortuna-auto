import type { Permission } from "@/features/auth/permissions";

/**
 * Catégories de nouvelles demandes signalées dans l'administration (FA-242) : badge sur
 * l'entrée du menu (`navHref`) et ligne dans la cloche, qui mène à la liste filtrée (`href`).
 */
export const ADMIN_NEW_KINDS = [
  {
    kind: "messages",
    permission: "customers",
    navHref: "/admin/demandes",
    href: "/admin/demandes",
    label: "Demandes du site",
    unit: ["nouvelle demande", "nouvelles demandes"],
  },
  {
    kind: "brokerage",
    permission: "brokerage",
    navHref: "/admin/courtage",
    href: "/admin/courtage?statut=new",
    label: "Courtage",
    unit: ["nouvelle demande", "nouvelles demandes"],
  },
  {
    kind: "reservations",
    permission: "reservations",
    navHref: "/admin/reservations",
    href: "/admin/reservations?statut=pending",
    label: "Réservations",
    unit: ["réservation en attente", "réservations en attente"],
  },
  {
    kind: "part_reservations",
    permission: "reservations",
    navHref: "/admin/reservations-pieces",
    href: "/admin/reservations-pieces?statut=pending",
    label: "Réservations de pièces",
    unit: ["réservation en attente", "réservations en attente"],
  },
  {
    kind: "imports",
    permission: "imports",
    navHref: "/admin/importations",
    href: "/admin/importations?statut=request_received",
    label: "Importations",
    unit: ["demande reçue", "demandes reçues"],
  },
] as const satisfies readonly {
  kind: string;
  permission: Permission;
  navHref: string;
  href: string;
  label: string;
  unit: readonly [string, string];
}[];

export type AdminNewKind = (typeof ADMIN_NEW_KINDS)[number]["kind"];

/** Nombre de nouveautés par catégorie ; `null` si le rôle n'a pas accès à la liste. */
export type AdminNewCounts = Record<AdminNewKind, number | null>;

export function totalNew(counts: AdminNewCounts | null): number {
  if (!counts) return 0;
  return Object.values(counts).reduce<number>((sum, n) => sum + (n ?? 0), 0);
}

/** Libellé court d'un badge : au-delà de 99, « 99+ ». */
export function badgeLabel(n: number): string {
  return n > 99 ? "99+" : String(n);
}

export function kindForNavHref(href: string): AdminNewKind | null {
  return ADMIN_NEW_KINDS.find((k) => k.navHref === href)?.kind ?? null;
}
