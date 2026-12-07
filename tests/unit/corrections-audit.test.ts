import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import nextConfig from "../../next.config";

import {
  VEHICLE_DESCRIPTION_MAX,
  VEHICLE_TITLE_MAX,
  vehicleSeoDescription,
  vehicleSeoTitle,
} from "@/features/catalogue/vehicle-title";
import { parseCatalogueSearch } from "@/features/catalogue/filters";
import { CONDITION_PAGES, catalogueSeo, conditionPageOf } from "@/features/seo/catalogue";
import { buildSitemap } from "@/features/seo/crawl";
import { aboutTitle, contactTitle, PAGE_TITLE_MAX } from "@/features/seo/metadata";
import { formatMoney, SALE_CURRENCIES } from "@/utils/money";

// Corrections relevées pendant l'audit du site en ligne (FA-220 à FA-226).

const hilux = {
  brand_name: "Toyota",
  model_name: "Hilux",
  year: 2022,
  condition: "used",
} as const;

describe("titre des fiches véhicules (FA-220)", () => {
  it("garde la version entière quand le titre tient en 60 caractères", () => {
    expect(vehicleSeoTitle({ ...hilux, version: "GR Sport" }, "Sébikotane")).toBe(
      "Toyota Hilux GR Sport 2022 d'occasion à vendre à Sébikotane",
    );
  });

  it("retire la version entière plutôt que de la couper", () => {
    const title = vehicleSeoTitle({ ...hilux, version: "Double cabine 2.8 D-4D" }, "Sébikotane");
    expect(title).toBe("Toyota Hilux 2022 d'occasion à vendre à Sébikotane");
    expect(title).not.toContain("Double");
  });

  it("retire la ville en dernier, seulement si le titre dépasse encore", () => {
    const title = vehicleSeoTitle(
      { ...hilux, brand_name: "Mercedes-Benz", model_name: "Classe G", version: "AMG 63" },
      "Une commune au nom particulièrement long",
    );
    expect(title).toBe("Mercedes-Benz Classe G 2022 d'occasion à vendre");
  });

  it("n'écrit jamais de ville quand elle n'est pas renseignée", () => {
    expect(vehicleSeoTitle({ ...hilux, version: null }, null)).toBe(
      "Toyota Hilux 2022 d'occasion à vendre",
    );
    expect(vehicleSeoTitle({ ...hilux, version: null }, "")).toBe(
      "Toyota Hilux 2022 d'occasion à vendre",
    );
  });

  it("reste sous 60 caractères dès que c'est possible", () => {
    const versions = [null, "GX", "Double cabine 2.8 D-4D Légende", "x".repeat(80)];
    for (const version of versions) {
      for (const city of [null, "Sébikotane", "Dakar"]) {
        expect(vehicleSeoTitle({ ...hilux, version }, city).length).toBeLessThanOrEqual(
          VEHICLE_TITLE_MAX,
        );
      }
    }
  });
});

describe("description des fiches véhicules (FA-221)", () => {
  const price = formatMoney(18_500_000, SALE_CURRENCIES.XOF);
  const parts = {
    name: "Toyota Hilux 2022",
    condition: "used",
    fuel: "diesel",
    transmission: "manuelle",
    price,
    companyName: "FORTUNA AUTO",
    city: "Sébikotane",
    reference: "VEH-2026-00004",
  } as const;

  it("donne tous les éléments, référence comprise, quand le nom est court", () => {
    expect(vehicleSeoDescription(parts)).toBe(
      `Voiture d'occasion Toyota Hilux 2022, diesel, manuelle : ${price}. ` +
        "À voir chez FORTUNA AUTO à Sébikotane. Réf. VEH-2026-00004.",
    );
  });

  it("omet la ville quand elle n'est pas renseignée", () => {
    expect(vehicleSeoDescription({ ...parts, city: null })).toContain(
      "À voir chez FORTUNA AUTO. Réf.",
    );
  });

  it("sacrifie d'abord la référence quand le nom est long", () => {
    const description = vehicleSeoDescription({
      ...parts,
      name: "Toyota Land Cruiser 300 VX 3.3 D Twin Turbo Platinum 2025",
      condition: "new",
    });
    expect(description).not.toContain("Réf.");
    expect(description).toContain(price);
    expect(description).toContain("À voir chez FORTUNA AUTO à Sébikotane.");
    expect(description.length).toBeLessThanOrEqual(VEHICLE_DESCRIPTION_MAX);
  });

  it("n'ajoute pas la référence quand la mention du point de vente n'a pas tenu", () => {
    const description = vehicleSeoDescription({
      ...parts,
      name: "Toyota Land Cruiser 300 VX 3.3 D Twin Turbo Platinum Edition Limitée 2025",
    });
    expect(description).not.toContain("À voir");
    expect(description).not.toContain("Réf.");
    expect(description.endsWith(`: ${price}.`)).toBe(true);
  });

  it("ne coupe jamais un mot ni un prix, quelle que soit la longueur du nom", () => {
    for (const length of [10, 40, 70, 100, 130, 150]) {
      const name = "Marque Modèle ".repeat(10).slice(0, length).trim();
      const description = vehicleSeoDescription({ ...parts, name });
      expect(description.startsWith(`Voiture d'occasion ${name}`)).toBe(true);
      if (description.includes(":")) expect(description).toContain(`: ${price}.`);
      expect(description.endsWith(".")).toBe(true);
      if (name.length < 100)
        expect(description.length).toBeLessThanOrEqual(VEHICLE_DESCRIPTION_MAX);
    }
  });
});

describe("pages voitures neuves et d'occasion (FA-222)", () => {
  const seo = (params: Record<string, string | undefined>, total?: number | null) =>
    catalogueSeo(parseCatalogueSearch(params), total);

  it("fait de /vehicules?etat=occasion une page indexable à part entière", () => {
    expect(seo({ etat: "occasion" }, 3)).toEqual({
      title: "Voitures d'occasion au Sénégal",
      description: CONDITION_PAGES.occasion.description,
      canonical: "/vehicules?etat=occasion",
      indexable: true,
      heading: "Voitures d'occasion",
      intro: CONDITION_PAGES.occasion.intro,
      breadcrumb: [
        { name: "Véhicules", path: "/vehicules" },
        { name: "Occasion", path: "/vehicules?etat=occasion" },
      ],
    });
  });

  it("fait de même pour /vehicules?etat=neuf", () => {
    expect(seo({ etat: "neuf" }, 1)).toMatchObject({
      title: "Voitures neuves au Sénégal",
      canonical: "/vehicules?etat=neuf",
      indexable: true,
      heading: "Voitures neuves",
      breadcrumb: [
        { name: "Véhicules", path: "/vehicules" },
        { name: "Neuf", path: "/vehicules?etat=neuf" },
      ],
    });
  });

  it("donne à la page 2 sa propre adresse canonique et son titre", () => {
    expect(seo({ etat: "occasion", page: "2" }, 12)).toMatchObject({
      title: "Voitures d'occasion au Sénégal – page 2",
      canonical: "/vehicules?etat=occasion&page=2",
      indexable: true,
    });
  });

  it("restreint toute autre combinaison de filtres, canonique vers /vehicules", () => {
    for (const params of [
      { etat: "occasion", marque: "toyota" },
      { etat: "neuf", carburant: "diesel" },
      { etat: "occasion", tri: "prix-croissant" },
    ]) {
      expect(conditionPageOf(parseCatalogueSearch(params))).toBeNull();
      expect(seo(params, 5)).toMatchObject({ canonical: "/vehicules", indexable: false });
    }
  });

  it("garde une page par état sans véhicule accessible mais non indexée", () => {
    expect(seo({ etat: "neuf" }, 0).indexable).toBe(false);
    // Nombre inconnu (lecture indisponible) : la page n'est pas désindexée pour autant.
    expect(seo({ etat: "neuf" }, null).indexable).toBe(true);
  });

  it("écrit des descriptions de 140 à 160 caractères, sans chiffre", () => {
    for (const page of Object.values(CONDITION_PAGES)) {
      expect(page.description.length).toBeGreaterThanOrEqual(140);
      expect(page.description.length).toBeLessThanOrEqual(160);
      expect(`${page.description} ${page.intro}`).not.toMatch(/\d/);
    }
  });

  it("n'ajoute au plan du site que les pages par état qui listent un véhicule", () => {
    const site = "https://www.fortuna-auto.sn";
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
    const urls = buildSitemap(site, { vehicles: [vehicle], brands: [], guides: [] });
    expect(urls.find((e) => e.url === `${site}/vehicules?etat=occasion`)?.lastModified).toBe(
      "2026-12-03T08:00:00Z",
    );
    expect(urls.some((e) => e.url.includes("etat=neuf"))).toBe(false);
    const empty = buildSitemap(site, { vehicles: [], brands: [], guides: [] });
    expect(empty.some((e) => e.url.includes("etat="))).toBe(false);
  });
});

describe("ville dans les titres Contact et À propos (FA-223)", () => {
  it("cite la ville renseignée, sans répéter la marque", () => {
    expect(contactTitle("Sébikotane")).toBe("Nous contacter à Sébikotane");
    expect(aboutTitle("Dakar")).toBe("Qui sommes-nous ? Vente et importation de voitures à Dakar");
    for (const title of [contactTitle("Sébikotane"), aboutTitle("Sébikotane")]) {
      expect(title).not.toContain("FORTUNA");
    }
  });

  it("revient aux titres actuels quand la ville est vide", () => {
    expect(contactTitle(null)).toBe("Contact");
    expect(contactTitle("")).toBe("Contact");
    expect(aboutTitle(null)).toBe("À propos");
  });

  it("ne dépasse jamais 60 caractères avant le suffixe", () => {
    // Forme complète trop longue (63 caractères) : forme courte, la ville reste citée.
    expect(aboutTitle("Sébikotane")).toBe("Vente et importation de voitures à Sébikotane");
    const longCity = "Une commune au nom vraiment très très long";
    expect(aboutTitle(longCity)).toBe("À propos");
    for (const city of [null, "Dakar", "Sébikotane", longCity]) {
      expect(contactTitle(city).length).toBeLessThanOrEqual(PAGE_TITLE_MAX);
      expect(aboutTitle(city).length).toBeLessThanOrEqual(PAGE_TITLE_MAX);
    }
  });
});

describe("image de l'accueil (FA-224)", () => {
  it("sert l'AVIF puis le WebP, avec des largeurs et une qualité adaptées au mobile", () => {
    expect(nextConfig.images?.formats).toEqual(["image/avif", "image/webp"]);
    expect(nextConfig.images?.qualities).toContain(60);
    expect(nextConfig.images?.deviceSizes).toContain(750);
    expect(Math.max(...(nextConfig.images?.deviceSizes ?? []))).toBeLessThanOrEqual(1920);
  });

  it("demande la photo principale une seule fois, en priorité haute", () => {
    const home = readFileSync("src/app/(public)/page.tsx", "utf8");
    const hero = home.slice(
      home.indexOf("src={heroBackground}"),
      home.indexOf("/>", home.indexOf("src={heroBackground}")),
    );
    expect(hero).toContain('fetchPriority="high"');
    expect(hero).toContain('loading="eager"');
    // `preload` en plus de fetchPriority ajouterait un second préchargement concurrent.
    expect(hero).not.toMatch(/preload/);
    expect(hero).toContain("quality={60}");
  });
});

describe("polices (FA-225)", () => {
  const layout = readFileSync("src/app/layout.tsx", "utf8");
  const call = (name: string) =>
    layout.slice(layout.indexOf(`${name}({`), layout.indexOf("});", layout.indexOf(`${name}({`)));

  it("ne précharge pas Great Vibes, réservée au slogan", () => {
    expect(call("Great_Vibes")).toContain("preload: false");
  });

  it("précharge les polices du premier écran : Archivo (titres, logotype) et Manrope (textes)", () => {
    expect(call("Archivo")).not.toContain("preload: false");
    expect(call("Manrope")).not.toContain("preload: false");
  });

  it("ne charge que le sous-ensemble latin", () => {
    for (const name of ["Archivo", "Manrope", "Great_Vibes"]) {
      expect(call(name)).toContain('subsets: ["latin"]');
    }
  });
});
