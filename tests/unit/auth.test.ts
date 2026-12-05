import { describe, expect, it } from "vitest";

import { homePathFor, loginPath, safeRedirectPath } from "@/features/auth/redirect";
import {
  changeRoleSchema,
  inviteStaffSchema,
  loginSchema,
  profileSchema,
  resetPasswordSchema,
} from "@/schemas/auth";

describe("safeRedirectPath (redirections ouvertes)", () => {
  const fallback = "/admin/dashboard";

  it.each(["/admin/vehicules", "/admin/vehicules?page=2", "/compte#reservations"])(
    "accepte le chemin interne %s",
    (path) => expect(safeRedirectPath(path, fallback)).toBe(path),
  );

  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "javascript:alert(1)",
    "/%0d%0aSet-Cookie:x",
    "/admin\n//evil.example",
    "/admin\t",
    "",
    "admin",
    undefined,
    42,
    `/${"a".repeat(600)}`,
  ])("refuse %j", (value) => expect(safeRedirectPath(value, fallback)).toBe(fallback));

  it("normalise les segments relatifs sans quitter le site", () => {
    expect(safeRedirectPath("/admin/../compte", fallback)).toBe("/compte");
  });

  it("construit le chemin de connexion avec le retour encodé", () => {
    expect(loginPath("/admin/utilisateurs?x=1")).toBe(
      "/connexion?suivant=%2Fadmin%2Futilisateurs%3Fx%3D1",
    );
    expect(loginPath("/compte/reservations/1")).toBe(
      "/inscription?suivant=%2Fcompte%2Freservations%2F1",
    );
    expect(loginPath("/compteur")).toBe("/connexion?suivant=%2Fcompteur");
    expect(homePathFor(true)).toBe("/admin/dashboard");
    expect(homePathFor(false)).toBe("/compte");
  });
});

describe("schémas d'authentification", () => {
  it("normalise l'e-mail de connexion", () => {
    const parsed = loginSchema.parse({ email: "  Admin@Fortuna.SN ", password: "x" });
    expect(parsed.email).toBe("admin@fortuna.sn");
  });

  it("impose 10 caractères, une lettre et un chiffre, et la confirmation", () => {
    const check = (password: string, confirmation = password) =>
      resetPasswordSchema.safeParse({ password, confirmation }).success;
    expect(check("court1")).toBe(false);
    expect(check("sanschiffreici")).toBe(false);
    expect(check("1234567890")).toBe(false);
    expect(check("Fortuna2026!")).toBe(true);
    expect(check("Fortuna2026!", "Fortuna2026?")).toBe(false);
  });

  it("normalise le téléphone du profil en E.164 ou l'accepte vide", () => {
    expect(profileSchema.parse({ fullName: "Awa Diop", phone: "78 181 30 43" }).phone).toBe(
      "+221781813043",
    );
    expect(profileSchema.parse({ fullName: "Awa Diop", phone: "" }).phone).toBeNull();
    expect(profileSchema.safeParse({ fullName: "Awa Diop", phone: "12" }).success).toBe(false);
  });

  it("n'autorise l'invitation qu'avec un rôle du personnel", () => {
    const base = { email: "a@b.sn", fullName: "Awa Diop" };
    expect(inviteStaffSchema.safeParse({ ...base, role: "sales" }).success).toBe(true);
    expect(inviteStaffSchema.safeParse({ ...base, role: "customer" }).success).toBe(false);
    expect(changeRoleSchema.safeParse({ userId: "not-a-uuid", role: "manager" }).success).toBe(
      false,
    );
  });
});
