import { describe, expect, it } from "vitest";

import { isAccountNavActive } from "@/components/account/account-nav";

// Navigation de l'espace client (FA-250).
describe("navigation de l'espace client (FA-250)", () => {
  it("signale le tableau de bord sur l'accueil et les pages de détail", () => {
    for (const path of ["/compte", "/compte/reservations/1", "/compte/importations/2"]) {
      expect(isAccountNavActive(path, "/compte")).toBe(true);
      expect(isAccountNavActive(path, "/compte/profil")).toBe(false);
    }
  });

  it("signale seulement « Mon profil » sur la page du profil", () => {
    expect(isAccountNavActive("/compte/profil", "/compte/profil")).toBe(true);
    expect(isAccountNavActive("/compte/profil", "/compte")).toBe(false);
  });
});
