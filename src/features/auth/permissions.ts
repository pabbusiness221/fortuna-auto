/**
 * Rôles et matrice de permissions (section 10, FA-049, FA-051, FA-185).
 *
 * Copie TypeScript de la table `public.role_permissions` (migration fondations) : elle sert aux
 * vérifications serveur (Server Components, Server Actions) et au filtrage des menus. La base
 * applique de son côté les mêmes règles par la RLS : les deux niveaux sont nécessaires.
 * Un test (tests/db/permissions.test.ts) vérifie que cette copie et la table sont identiques.
 * ⚠ Matrice à valider (section 21, n° 6).
 */

export const ROLES = ["super_admin", "manager", "sales", "accountant", "customer"] as const;
export type Role = (typeof ROLES)[number];

export const STAFF_ROLES = ["super_admin", "manager", "sales", "accountant"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: "Super administrateur",
  manager: "Gestionnaire",
  sales: "Commercial",
  accountant: "Comptable",
  customer: "Client",
};

export const PERMISSIONS = [
  "vehicles",
  "vehicle_costs",
  "customers",
  "reservations",
  "brokerage",
  "imports",
  "expenses",
  "sales",
  "payments_record",
  "payments_confirm",
  "administration",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** Libellés identiques à `public.permissions.label`. */
export const PERMISSION_LABELS: Record<Permission, string> = {
  vehicles: "Véhicules (fiches, photos, publication)",
  vehicle_costs: "Prix d'achat, coûts, marges",
  customers: "Clients",
  reservations: "Réservations",
  brokerage: "Courtage (demandes, propositions)",
  imports: "Importations (dossiers, étapes)",
  expenses: "Dépenses",
  sales: "Ventes",
  payments_record: "Paiements : enregistrer",
  payments_confirm: "Paiements : confirmer et rembourser",
  administration: "Utilisateurs, paramètres, journal d'activité",
};

/**
 * Niveaux d'accès, du plus faible au plus fort. `own` (ses propres données) est propre au
 * client : il ne donne pas accès aux données des autres, donc ne vaut pas `read`.
 */
export const ACCESS_LEVELS = ["none", "own", "read", "create", "full"] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];

export const ACCESS_LEVEL_LABELS: Record<AccessLevel, string> = {
  none: "Aucun",
  own: "Ses propres données",
  read: "Lecture",
  create: "Création",
  full: "Total",
};

type Matrix = Record<Role, Record<Permission, AccessLevel>>;

export const PERMISSION_MATRIX: Matrix = {
  super_admin: {
    vehicles: "full",
    vehicle_costs: "full",
    customers: "full",
    reservations: "full",
    brokerage: "full",
    imports: "full",
    expenses: "full",
    sales: "full",
    payments_record: "full",
    payments_confirm: "full",
    administration: "full",
  },
  manager: {
    vehicles: "full",
    vehicle_costs: "read",
    customers: "read",
    reservations: "full",
    brokerage: "read",
    imports: "full",
    expenses: "read",
    sales: "read",
    payments_record: "none",
    payments_confirm: "none",
    administration: "none",
  },
  sales: {
    vehicles: "read",
    vehicle_costs: "none",
    customers: "full",
    reservations: "full",
    brokerage: "full",
    imports: "read",
    expenses: "none",
    sales: "create",
    payments_record: "create",
    payments_confirm: "none",
    administration: "none",
  },
  accountant: {
    vehicles: "read",
    vehicle_costs: "full",
    customers: "read",
    reservations: "read",
    brokerage: "read",
    imports: "read",
    expenses: "full",
    sales: "full",
    payments_record: "full",
    payments_confirm: "full",
    administration: "none",
  },
  customer: {
    vehicles: "read",
    vehicle_costs: "none",
    customers: "own",
    reservations: "own",
    brokerage: "own",
    imports: "own",
    expenses: "none",
    sales: "own",
    payments_record: "none",
    payments_confirm: "none",
    administration: "none",
  },
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function isStaffRole(role: Role | null | undefined): role is StaffRole {
  return role != null && (STAFF_ROLES as readonly string[]).includes(role);
}

export function accessLevel(role: Role | null | undefined, permission: Permission): AccessLevel {
  return role ? PERMISSION_MATRIX[role][permission] : "none";
}

/**
 * Le rôle a-t-il au moins le niveau demandé ? `own` n'est satisfait que par `own` exactement
 * (un client) : ce n'est pas un degré entre `none` et `read`.
 */
export function can(
  role: Role | null | undefined,
  permission: Permission,
  required: Exclude<AccessLevel, "none"> = "read",
): boolean {
  const granted = accessLevel(role, permission);
  if (granted === "none") return false;
  if (required === "own") return granted === "own";
  if (granted === "own") return false;
  return ACCESS_LEVELS.indexOf(granted) >= ACCESS_LEVELS.indexOf(required);
}

/** FA-185 : prix d'achat, coûts et marges ne sont visibles que de ces rôles. */
export function canSeeCosts(role: Role | null | undefined): boolean {
  return can(role, "vehicle_costs", "read");
}
