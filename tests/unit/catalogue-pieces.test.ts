import { describe, expect, it } from "vitest";

import { navFor } from "@/features/auth/navigation";
import { partCatalogueHref } from "@/features/parts/catalogue-href";
import { partAvailability } from "@/features/parts/labels";
import { partPath, partReferenceFromSlug, partSlug } from "@/features/parts/url";
import { buildSitemap } from "@/features/seo/crawl";
import { partJsonLd } from "@/features/seo/structured-data";
import { partsRequestSchema } from "@/schemas/parts";
import {
  EMPTY_SPARE_PART_FORM,
  partCatalogueSearchSchema,
  sparePartSchema,
} from "@/schemas/spare-part";

// Catalogue des pièces détachées (FA-255).
const part = { reference: "PCE-2026-00012", name: "Plaquettes de frein avant" };

describe("adresses des fiches pièces (FA-255)", () => {
  it("nom puis référence, et la référence se relit", () => {
    expect(partSlug(part)).toBe("plaquettes-de-frein-avant-pce-2026-00012");
    expect(partPath(part)).toBe("/pieces-detachees/plaquettes-de-frein-avant-pce-2026-00012");
    expect(partReferenceFromSlug(partSlug(part))).toBe("PCE-2026-00012");
    expect(partReferenceFromSlug("pce-2026-00012")).toBe("PCE-2026-00012");
    expect(partReferenceFromSlug("toyota-veh-2026-00012")).toBeNull();
  });

  it("adresse du catalogue filtré : ordre stable, page 1 omise", () => {
    expect(partCatalogueHref({})).toBe("/pieces-detachees#catalogue");
    expect(
      partCatalogueHref({ q: "filtre", marque: "toyota", categorie: "filtration", page: 2 }),
    ).toBe("/pieces-detachees?q=filtre&categorie=filtration&marque=toyota&page=2#catalogue");
    expect(partCatalogueHref({ page: 1 }, "")).toBe("/pieces-detachees");
  });

  it("les paramètres invalides du catalogue sont ignorés", () => {
    expect(
      partCatalogueSearchSchema.parse({ categorie: "<script>", marque: "TOYOTA", page: "-3" }),
    ).toEqual({ q: undefined, categorie: undefined, marque: undefined, page: 1 });
  });
});

describe("disponibilité (FA-255)", () => {
  it("en stock, sur commande ou épuisée, sans jamais afficher la quantité", () => {
    expect(partAvailability(3, false)).toBe("in_stock");
    expect(partAvailability(0, true)).toBe("on_order");
    expect(partAvailability(0, false)).toBe("out_of_stock");
  });
});

describe("fiche pièce de l'administration (FA-255)", () => {
  const valid = { ...EMPTY_SPARE_PART_FORM, name: "Filtre à huile" };

  it("le prix est facultatif : vide, la pièce est « prix sur demande »", () => {
    const parsed = sparePartSchema.parse(valid);
    expect(parsed.priceMinor).toBeNull();
    expect(parsed.stockQuantity).toBe(0);
    expect(sparePartSchema.parse({ ...valid, price: "25 000" }).priceMinor).toBe("25000");
    expect(sparePartSchema.parse({ ...valid, price: "39,90", currency: "EUR" }).priceMinor).toBe(
      "3990",
    );
  });

  it("refuse un prix nul, un stock non entier et un nom vide", () => {
    expect(sparePartSchema.safeParse({ ...valid, price: "0" }).success).toBe(false);
    expect(sparePartSchema.safeParse({ ...valid, stockQuantity: "2,5" }).success).toBe(false);
    expect(sparePartSchema.safeParse({ ...valid, name: " " }).success).toBe(false);
  });
});

describe("demande rattachée à une pièce (FA-255)", () => {
  const request = {
    name: "Moussa Ndiaye",
    phone: "77 000 00 11",
    email: "",
    vehicle: "Toyota Hilux 2022",
    part: part.name,
    details: "",
    website: "",
    elapsedMs: 5000,
    captchaToken: "",
  };

  it("accepte l'identifiant d'une pièce, ou aucun", () => {
    const id = "5f0c6f7e-1b2a-4c3d-8e9f-0a1b2c3d4e5f";
    expect(partsRequestSchema.parse({ ...request, partId: id }).partId).toBe(id);
    expect(partsRequestSchema.parse({ ...request, partId: "" }).partId).toBeNull();
    expect(partsRequestSchema.safeParse({ ...request, partId: "1 or 1=1" }).success).toBe(false);
  });
});

describe("référencement des pièces (FA-255)", () => {
  const site = "https://exemple.test";
  const publicPart = {
    id: "5f0c6f7e-1b2a-4c3d-8e9f-0a1b2c3d4e5f",
    ...part,
    category_name: "Freinage",
    category_slug: "freinage",
    compatible_brand_name: "Toyota",
    compatible_brand_slug: "toyota",
    compatibility: "Hilux 2016-2022",
    manufacturer: null,
    part_number: null,
    description: null,
    condition: "new" as const,
    price_minor: null,
    currency_code: "XOF" as const,
    currency_decimals: 0,
    availability: "on_order" as const,
    cover_image_path: null,
    cover_image_alt: null,
    published_at: "2026-12-11T10:00:00Z",
    updated_at: "2026-12-11T10:00:00Z",
  };

  it("sans prix affiché, aucune offre n'est inventée", () => {
    const data = partJsonLd(publicPart, { path: partPath(part), images: [], siteUrl: site });
    expect(data["@type"]).toBe("Product");
    expect(data.offers).toBeUndefined();
    expect(data.brand).toBeUndefined();
    const priced = partJsonLd(
      { ...publicPart, price_minor: 25000, manufacturer: "Bosch" },
      { path: partPath(part), images: [], siteUrl: site },
    );
    expect(priced.offers).toMatchObject({
      price: "25000",
      priceCurrency: "XOF",
      availability: "https://schema.org/BackOrder",
    });
    expect(priced.brand).toEqual({ "@type": "Brand", name: "Bosch" });
  });

  it("le plan du site liste les fiches publiées", () => {
    const map = buildSitemap(site, {
      vehicles: [],
      brands: [],
      guides: [],
      parts: [{ ...part, updated_at: "2026-12-11T10:00:00Z" }],
    });
    expect(map.map((e) => e.url)).toContain(
      `${site}/pieces-detachees/plaquettes-de-frein-avant-pce-2026-00012`,
    );
  });
});

describe("navigation de l'administration (FA-255)", () => {
  it("les pièces suivent les droits du module véhicules", () => {
    expect(navFor("manager").some((i) => i.href === "/admin/pieces")).toBe(true);
    expect(navFor("accountant").some((i) => i.href === "/admin/pieces")).toBe(
      navFor("accountant").some((i) => i.href === "/admin/vehicules"),
    );
  });
});
