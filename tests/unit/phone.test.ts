import { describe, expect, it } from "vitest";

import { formatSenegalDisplay, isE164, telLink, toE164, whatsappLink } from "@/utils/phone";

describe("toE164", () => {
  it.each([
    ["781813043", "+221781813043"],
    ["78 181 30 43", "+221781813043"],
    ["781 813 043", "+221781813043"],
    ["+221 78 181 30 43", "+221781813043"],
    ["00221781813043", "+221781813043"],
    ["338601234", "+221338601234"],
    ["+33 6 12 34 56 78", "+33612345678"],
  ])("normalise %s en %s", (input, expected) => {
    expect(toE164(input)).toBe(expected);
  });

  it.each(["", "   ", "12345", "681813043", "+0123456789", "abc"])("rejette %j", (input) => {
    expect(toE164(input)).toBeNull();
  });
});

describe("liens de contact", () => {
  it("construit un lien WhatsApp avec message encodé", () => {
    expect(whatsappLink("+221781813043", "Bonjour, véhicule FA-0001")).toBe(
      "https://wa.me/221781813043?text=Bonjour%2C%20v%C3%A9hicule%20FA-0001",
    );
  });

  it("construit un lien WhatsApp sans message", () => {
    expect(whatsappLink("+221781813043")).toBe("https://wa.me/221781813043");
  });

  it("construit un lien tel:", () => {
    expect(telLink("+221781813043")).toBe("tel:+221781813043");
  });

  it("refuse un numéro non E.164", () => {
    expect(() => whatsappLink("781813043")).toThrow();
    expect(isE164("781813043")).toBe(false);
  });
});

describe("formatSenegalDisplay", () => {
  it("formate un numéro sénégalais", () => {
    expect(formatSenegalDisplay("+221781813043")).toBe("78 181 30 43");
  });

  it("applique le même découpage 2-3-2-2 aux fixes (FA-239)", () => {
    expect(formatSenegalDisplay("+221338210000")).toBe("33 821 00 00");
  });

  it("laisse un numéro étranger inchangé", () => {
    expect(formatSenegalDisplay("+33612345678")).toBe("+33612345678");
  });
});
