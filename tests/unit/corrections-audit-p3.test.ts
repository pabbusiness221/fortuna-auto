import { describe, expect, it } from "vitest";

import { validateBrokerageRequest } from "@/components/brokerage/brokerage-request-form";
import { EMPTY_CRITERIA } from "@/schemas/brokerage";
import { buildSitemap } from "@/features/seo/crawl";
import { fittedTitle, pageMetadata, PAGE_TITLE_MAX, TITLE_SUFFIX } from "@/features/seo/metadata";

// Corrections P3 de l'audit (FA-266 à FA-268).

describe("titre affiché sans dépasser 60 caractères (BUG-009, FA-267)", () => {
  it("garde le suffixe « | AXIS AUTO » quand le titre complet tient", () => {
    expect(fittedTitle("Nous contacter à Sébikotane")).toBe("Nous contacter à Sébikotane");
    expect(`Nous contacter à Sébikotane${TITLE_SUFFIX}`.length).toBeLessThanOrEqual(PAGE_TITLE_MAX);
  });

  it("retire le suffixe d'un titre long plutôt que de dépasser", () => {
    const title = "Toyota Land Cruiser VX 3.3 D 2025 neuf à vendre à Sébikotane";
    expect(fittedTitle(title)).toEqual({ absolute: title });
  });

  it("la limite tient compte exactement du suffixe", () => {
    const fits = "x".repeat(PAGE_TITLE_MAX - TITLE_SUFFIX.length);
    expect(fittedTitle(fits)).toBe(fits);
    expect(fittedTitle(`${fits}x`)).toEqual({ absolute: `${fits}x` });
  });

  it("s'applique aux pages qui passent par pageMetadata, sans toucher au titre de partage", () => {
    const meta = pageMetadata({
      title: "Neuf ou occasion : bien choisir sa voiture au Sénégal",
      description: "…",
      path: "/guides/neuf-ou-occasion-comment-choisir",
    });
    expect(meta.title).toEqual({
      absolute: "Neuf ou occasion : bien choisir sa voiture au Sénégal",
    });
    expect(meta.openGraph?.title).toBe("Neuf ou occasion : bien choisir sa voiture au Sénégal");
  });
});

describe("dates du plan du site (BUG-010, FA-268)", () => {
  const site = "https://www.exemple.sn";
  const vehicle = {
    reference: "VEH-2026-00004",
    brand_name: "Toyota",
    model_name: "Hilux",
    version: null,
    year: 2022,
    condition: "used",
    published_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-03T08:00:00Z",
  } as const;
  const part = {
    reference: "PIE-2026-00001",
    name: "Filtre à huile",
    updated_at: "2026-12-05T09:00:00Z",
  };
  const at = (map: ReturnType<typeof buildSitemap>, path: string) =>
    map.find((e) => e.url === new URL(path, site).toString())?.lastModified;

  it("date les pages de liste avec leur contenu le plus récent", () => {
    const map = buildSitemap(site, {
      vehicles: [vehicle],
      brands: [{ slug: "toyota", lastModified: "2026-12-03T08:00:00Z" }],
      guides: [],
      parts: [part],
    });
    expect(at(map, "/vehicules")).toBe("2026-12-03T08:00:00Z");
    expect(at(map, "/marques")).toBe("2026-12-03T08:00:00Z");
    expect(at(map, "/pieces-detachees")).toBe("2026-12-05T09:00:00Z");
    expect(at(map, "/")).toBe("2026-12-05T09:00:00Z");
  });

  it("n'invente aucune date pour les pages rédactionnelles ou sans contenu", () => {
    const map = buildSitemap(site, { vehicles: [], brands: [], guides: [] });
    for (const path of [
      "/",
      "/vehicules",
      "/marques",
      "/pieces-detachees",
      "/services",
      "/contact",
    ]) {
      expect(at(map, path), path).toBeUndefined();
    }
  });
});

describe("contrôle du formulaire de courtage dans le navigateur (BUG-006, FA-266)", () => {
  const empty = {
    firstName: "",
    lastName: "",
    phone: "",
    email: "",
    criteria: { ...EMPTY_CRITERIA },
    website: "",
    elapsedMs: 10_000,
    captchaToken: "",
  };

  it("signale toutes les erreurs d'identité en une fois", () => {
    const errors = validateBrokerageRequest(empty);
    expect(errors.firstName).toBe("Indiquez votre prénom.");
    expect(errors.lastName).toBe("Indiquez votre nom.");
    expect(errors.phone).toMatch(/Numéro invalide/);
  });

  it("rattache les erreurs des critères à leur champ", () => {
    const errors = validateBrokerageRequest({
      ...empty,
      firstName: "Awa",
      lastName: "Ndiaye",
      phone: "78 181 30 43",
      email: "pas-une-adresse",
    });
    expect(errors.email).toBe("Adresse e-mail invalide.");
    expect(Object.keys(errors)).not.toContain("criteria");
  });
});
