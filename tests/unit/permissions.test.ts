import { describe, expect, it } from "vitest";

import { navFor } from "@/features/auth/navigation";
import {
  PERMISSIONS,
  PERMISSION_MATRIX,
  ROLES,
  STAFF_ROLES,
  can,
  canSeeCosts,
  isRole,
  isStaffRole,
} from "@/features/auth/permissions";

// FA-049, FA-051, FA-185 : sémantique de la matrice de la section 10.
describe("matrice de permissions", () => {
  it("définit un niveau pour chaque rôle et chaque domaine", () => {
    for (const role of ROLES) {
      expect(Object.keys(PERMISSION_MATRIX[role]).sort()).toEqual([...PERMISSIONS].sort());
    }
  });

  it("donne l'accès complet au super administrateur", () => {
    for (const permission of PERMISSIONS) expect(can("super_admin", permission, "full")).toBe(true);
  });

  it("réserve l'administration au super administrateur", () => {
    expect(ROLES.filter((r) => can(r, "administration"))).toEqual(["super_admin"]);
  });

  it("masque coûts et marges au Commercial et au client (FA-185)", () => {
    expect(ROLES.filter(canSeeCosts)).toEqual(["super_admin", "manager", "accountant"]);
    expect(can("manager", "vehicle_costs", "full")).toBe(false);
  });

  it("sépare l'enregistrement et la confirmation des paiements", () => {
    expect(can("sales", "payments_record", "create")).toBe(true);
    expect(can("sales", "payments_confirm", "read")).toBe(false);
    expect(ROLES.filter((r) => can(r, "payments_confirm", "full"))).toEqual([
      "super_admin",
      "accountant",
    ]);
  });

  it("traite « ses propres données » à part : le client ne lit pas les dossiers des autres", () => {
    expect(can("customer", "reservations", "own")).toBe(true);
    expect(can("customer", "reservations", "read")).toBe(false);
    expect(can("sales", "reservations", "own")).toBe(false);
  });

  it("ordonne les niveaux : création ⊃ lecture, total ⊃ création", () => {
    expect(can("sales", "sales", "read")).toBe(true);
    expect(can("sales", "sales", "create")).toBe(true);
    expect(can("sales", "sales", "full")).toBe(false);
  });

  it("refuse tout à un utilisateur sans rôle", () => {
    expect(can(null, "vehicles")).toBe(false);
    expect(canSeeCosts(undefined)).toBe(false);
  });

  it("reconnaît les rôles et le personnel", () => {
    expect(isRole("manager")).toBe(true);
    expect(isRole("admin")).toBe(false);
    expect(isStaffRole("customer")).toBe(false);
    expect(STAFF_ROLES.every(isStaffRole)).toBe(true);
  });
});

describe("menu de l'administration", () => {
  const hrefs = (role: Parameters<typeof navFor>[0]) => navFor(role).map((i) => i.href);

  it("montre Utilisateurs et Journal au seul super administrateur", () => {
    expect(hrefs("super_admin")).toContain("/admin/utilisateurs");
    for (const role of ["manager", "sales", "accountant"] as const) {
      expect(hrefs(role)).not.toContain("/admin/utilisateurs");
      expect(hrefs(role)).not.toContain("/admin/journal");
    }
  });

  it("cache Dépenses et Paiements au Gestionnaire et au Commercial selon la matrice", () => {
    expect(hrefs("manager")).not.toContain("/admin/paiements");
    expect(hrefs("sales")).not.toContain("/admin/depenses");
    expect(hrefs("accountant")).toContain("/admin/depenses");
  });

  it("donne toujours accès au tableau de bord et au profil", () => {
    for (const role of STAFF_ROLES) {
      expect(hrefs(role)).toEqual(expect.arrayContaining(["/admin/dashboard", "/admin/profil"]));
    }
  });
});
