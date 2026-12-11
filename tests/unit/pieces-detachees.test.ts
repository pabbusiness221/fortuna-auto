import { describe, expect, it } from "vitest";

import { MAIN_NAV } from "@/components/site/navigation";
import { PUBLIC_ROUTES } from "@/features/seo/crawl";
import { renderEmail } from "@/features/notifications/templates";
import { partsRequestSchema } from "@/schemas/parts";

// Pièces détachées (FA-254).
const valid = {
  name: "Moussa Ndiaye",
  phone: "77 000 00 11",
  email: "",
  vehicle: "Toyota Hilux 2022",
  part: "Plaquettes de frein avant",
  details: "",
  website: "",
  elapsedMs: 5000,
  captchaToken: "",
  partId: "",
};

describe("formulaire de demande de pièce (FA-254)", () => {
  it("normalise le téléphone et rend l'e-mail et les précisions facultatifs", () => {
    const parsed = partsRequestSchema.parse(valid);
    expect(parsed.phone).toBe("+221770000011");
    expect(parsed.email).toBeNull();
    expect(parsed.details).toBeNull();
  });

  it("exige le véhicule et la pièce", () => {
    const result = partsRequestSchema.safeParse({ ...valid, vehicle: " ", part: "" });
    expect(result.success).toBe(false);
    const messages = result.error?.issues.map((i) => i.message) ?? [];
    expect(messages).toContain("Indiquez le véhicule concerné (marque, modèle, année).");
    expect(messages).toContain("Indiquez la pièce recherchée.");
  });
});

describe("page Pièces détachées (FA-254)", () => {
  it("figure dans le menu principal et le plan du site", () => {
    expect(MAIN_NAV.map((l) => l.href)).toContain("/pieces-detachees");
    expect(PUBLIC_ROUTES.map((r) => r.path)).toContain("/pieces-detachees");
  });
});

describe("notification d'une demande de pièce (FA-254)", () => {
  const ctx = {
    siteUrl: "https://axis-auto.example",
    companyName: "AXIS AUTO",
    phoneE164: "+221781813043",
  };
  const payload = {
    message_id: "33333333-3333-4333-8333-333333333333",
    kind: "parts",
    name: "Moussa Ndiaye",
    phone: "+221770000011",
    email: null,
    subject: "Pièce : Plaquettes de frein avant",
    body: "Véhicule : Toyota Hilux 2022\nPièce recherchée : Plaquettes de frein avant",
  };

  it("annonce une demande de pièce détachée, pas un message de contact", () => {
    const email = renderEmail("contact_received", payload, "internal", ctx)!;
    expect(email.subject).toBe("Demande de pièce détachée : Plaquettes de frein avant");
    expect(email.html).toContain("Nouvelle demande de pièce détachée");
  });

  it("garde le libellé du contact pour les anciens messages sans type", () => {
    const legacy: Partial<typeof payload> = { ...payload };
    delete legacy.kind;
    const email = renderEmail(
      "contact_received",
      { ...legacy, subject: "Question" },
      "internal",
      ctx,
    )!;
    expect(email.subject).toBe("Nouveau message : Question");
  });
});
