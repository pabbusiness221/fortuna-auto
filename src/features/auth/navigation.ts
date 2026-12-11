import { can, type AccessLevel, type Permission, type Role } from "@/features/auth/permissions";

/**
 * Menu de l'administration (FA-050) : chaque entrée est filtrée selon la matrice. Le filtrage
 * n'est qu'ergonomique ; chaque page vérifie elle-même la permission (requirePermission).
 * `level` : niveau exigé (lecture par défaut).
 */
export type AdminNavItem = {
  href: string;
  label: string;
  permission: Permission | null;
  level?: Exclude<AccessLevel, "none" | "own">;
};

export const ADMIN_NAV: readonly AdminNavItem[] = [
  { href: "/admin/dashboard", label: "Tableau de bord", permission: null },
  { href: "/admin/vehicules", label: "Véhicules", permission: "vehicles" },
  { href: "/admin/pieces", label: "Pièces détachées", permission: "vehicles" },
  { href: "/admin/demandes", label: "Demandes du site", permission: "customers" },
  { href: "/admin/clients", label: "Clients", permission: "customers" },
  { href: "/admin/paiements", label: "Paiements", permission: "payments_record" },
  { href: "/admin/reservations", label: "Réservations", permission: "reservations" },
  {
    href: "/admin/reservations-pieces",
    label: "Réservations de pièces",
    permission: "reservations",
  },
  { href: "/admin/importations", label: "Importations", permission: "imports" },
  { href: "/admin/courtage", label: "Courtage", permission: "brokerage" },
  { href: "/admin/ventes", label: "Ventes", permission: "sales" },
  { href: "/admin/depenses", label: "Dépenses", permission: "expenses" },
  { href: "/admin/documents", label: "Documents", permission: "sales" },
  { href: "/admin/temoignages", label: "Témoignages", permission: "vehicles", level: "full" },
  { href: "/admin/utilisateurs", label: "Utilisateurs", permission: "administration" },
  { href: "/admin/parametres", label: "Paramètres", permission: "administration" },
  { href: "/admin/journal", label: "Journal d'activité", permission: "administration" },
  { href: "/admin/profil", label: "Mon profil", permission: null },
];

export function navFor(role: Role): AdminNavItem[] {
  return ADMIN_NAV.filter(
    (item) => item.permission === null || can(role, item.permission, item.level),
  );
}
