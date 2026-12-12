import { describe, expect, it } from "vitest";

import { clientIp, clientKey, formKeySignature } from "@/features/contact/anti-spam";
import {
  contactSchema,
  looksAutomated,
  MIN_FILL_MS,
  subjectForVehicle,
  type ContactInput,
} from "@/schemas/contact";

// Sprint 5 : formulaire de contact (FA-026) et protection anti-spam (FA-188).

const valid: ContactInput = {
  name: "Awa Ndiaye",
  phone: "77 123 45 67",
  email: "",
  subject: "",
  message: "Bonjour, je cherche un SUV diesel.",
  website: "",
  elapsedMs: 8000,
  captchaToken: "",
};

describe("schéma du formulaire de contact", () => {
  it("normalise le téléphone en E.164 et les champs facultatifs vides en null", () => {
    const parsed = contactSchema.parse(valid);
    expect(parsed.phone).toBe("+221771234567");
    expect(parsed.email).toBeNull();
    expect(parsed.subject).toBeNull();
  });

  it("refuse les saisies invalides avec un message en français", () => {
    const cases: [Partial<ContactInput>, string][] = [
      [{ name: "A" }, "Indiquez votre nom."],
      [{ phone: "123" }, "Numéro invalide"],
      [{ email: "pas-une-adresse" }, "Adresse e-mail invalide."],
      [{ message: "Court" }, "au moins 10 caractères"],
      [{ subject: "x".repeat(151) }, "Objet trop long"],
    ];
    for (const [override, message] of cases) {
      const result = contactSchema.safeParse({ ...valid, ...override });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.message).toContain(message);
    }
  });

  it("préremplit l'objet depuis une référence de véhicule valide uniquement", () => {
    expect(subjectForVehicle("VEH-2026-00004")).toBe("Réservation du véhicule VEH-2026-00004");
    expect(subjectForVehicle("<script>")).toBe("");
    expect(subjectForVehicle(undefined)).toBe("");
  });
});

describe("détection des robots (FA-188)", () => {
  it("signale un champ piège rempli ou un envoi trop rapide", () => {
    expect(looksAutomated({ website: "", elapsedMs: MIN_FILL_MS })).toBe(false);
    expect(looksAutomated({ website: "http://spam", elapsedMs: 10_000 })).toBe(true);
    expect(looksAutomated({ website: "", elapsedMs: MIN_FILL_MS - 1 })).toBe(true);
  });
});

describe("clé client de la limitation de débit", () => {
  const secret = "s".repeat(32);

  it("produit une empreinte stable de 64 caractères, sans l'adresse IP en clair", () => {
    const key = clientKey("196.207.1.2", secret);
    expect(key).toMatch(/^[a-f0-9]{64}$/);
    expect(key).toBe(clientKey("196.207.1.2", secret));
    expect(key).not.toBe(clientKey("196.207.1.3", secret));
    expect(key).not.toContain("196");
  });

  it("signe l'empreinte : la moitié droite dépend du secret et de la moitié gauche (FA-263)", () => {
    const key = clientKey("196.207.1.2", secret)!;
    expect(key.slice(32)).toBe(formKeySignature(key.slice(0, 32), secret));
    expect(key.slice(32)).not.toBe(formKeySignature(key.slice(0, 32), "t".repeat(32)));
    expect(formKeySignature("0".repeat(32), secret)).toMatch(/^[a-f0-9]{32}$/);
  });

  it("refuse un secret absent ou trop court", () => {
    expect(clientKey("196.207.1.2", undefined)).toBeNull();
    expect(clientKey("196.207.1.2", "court")).toBeNull();
  });

  it("lit l'adresse IP transmise par l'hébergeur", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "41.82.1.1, 10.0.0.1" }))).toBe("41.82.1.1");
    expect(clientIp(new Headers({ "x-real-ip": "41.82.1.2" }))).toBe("41.82.1.2");
    expect(clientIp(new Headers())).toBe("inconnue");
  });
});
