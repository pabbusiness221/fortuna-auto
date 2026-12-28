import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  VEHICLE_DESCRIPTION_MAX,
  VEHICLE_TITLE_MAX,
  vehicleSeoDescription,
  vehicleSeoTitle,
} from "@/features/catalogue/vehicle-title";
import { parseCatalogueSearch } from "@/features/catalogue/filters";
import { vehicleSlug } from "@/features/catalogue/vehicle-url";
import {
  DEMO_IMAGE,
  DEMO_TESTIMONIALS,
  DEMO_VEHICLES,
  findDemoTraces,
  isDemoTestimonial,
  isDemoVehicle,
} from "@/features/launch/demo-data.mjs";
import { evaluateReadiness, readServerConfig, type LaunchData } from "@/features/launch/readiness";
import { CONDITION_PAGES, catalogueSeo, conditionPageOf } from "@/features/seo/catalogue";
import { buildSitemap } from "@/features/seo/crawl";
import { aboutTitle, contactTitle, PAGE_TITLE_MAX } from "@/features/seo/metadata";
import { formatMoney, SALE_CURRENCIES } from "@/utils/money";

import nextConfig from "../../next.config";
import { runLaunchChecks } from "../../scripts/lib/launch-checks.mjs";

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
    companyName: "AXIS AUTO",
    city: "Sébikotane",
    reference: "VEH-2026-00004",
  } as const;

  it("donne tous les éléments, référence comprise, quand le nom est court", () => {
    expect(vehicleSeoDescription(parts)).toBe(
      `Voiture d'occasion Toyota Hilux 2022, diesel, manuelle : ${price}. ` +
        "À voir chez AXIS AUTO à Sébikotane. Réf. VEH-2026-00004.",
    );
  });

  it("omet la ville quand elle n'est pas renseignée", () => {
    expect(vehicleSeoDescription({ ...parts, city: null })).toContain(
      "À voir chez AXIS AUTO. Réf.",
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
    expect(description).toContain("À voir chez AXIS AUTO à Sébikotane.");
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
      expect(title).not.toContain("AXIS");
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

describe("polices (FA-225, FA-280)", () => {
  const layout = readFileSync("src/app/layout.tsx", "utf8");
  const css = readFileSync("src/app/globals.css", "utf8");
  const call = (name: string) =>
    layout.slice(layout.indexOf(`${name}({`), layout.indexOf("});", layout.indexOf(`${name}({`)));

  it("précharge Archivo, la police du logotype, avec son axe de largeur", () => {
    expect(call("Archivo")).not.toContain("preload: false");
    expect(call("Archivo")).toContain('axes: ["wdth"]');
  });

  it("ne précharge pas Great Vibes, réservée au slogan", () => {
    expect(call("Great_Vibes")).toContain("preload: false");
  });

  it("ne charge que le sous-ensemble latin", () => {
    for (const name of ["Archivo", "Great_Vibes"]) {
      expect(call(name)).toContain('subsets: ["latin"]');
    }
  });

  it("ne charge plus les polices de l'ancienne maquette", () => {
    expect(layout).not.toMatch(/Playfair|Inter\(|Manrope/);
  });

  it("élargit les titres du site, pas ceux de l'administration", () => {
    expect(css).toContain("font-stretch: var(--display-width)");
    expect(css).toMatch(/:root \{[^}]*--display-width: 120%/);
    expect(css).toMatch(/\.admin[^{]*\{[^}]*--display-width: 100%/);
  });
});

describe("carte des importations (FA-280)", () => {
  it("reste légère et sans contenu actif", () => {
    const map = readFileSync("public/images/carte-dakar.svg", "utf8");
    expect(map.length).toBeLessThan(20_000);
    expect(map).not.toMatch(/<script|\son\w+=|href=/i);
  });

  it("se lit sans l'image et respecte la réduction des animations", () => {
    const component = readFileSync("src/components/site/import-map.tsx", "utf8");
    expect(component).toContain('role="img"');
    expect(component).toMatch(/aria-label=/);
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toMatch(/prefers-reduced-motion: reduce\)[^@]*\.map-route/);
  });
});

describe("données de démonstration (FA-226)", () => {
  const seed = readFileSync("supabase/seed.sql", "utf8");
  const origin = "https://fortuna-auto.sn";

  it("recopie à l'identique les textes de supabase/seed.sql", () => {
    for (const v of DEMO_VEHICLES) expect(seed).toContain(`'${v.description}'`);
    for (const t of DEMO_TESTIMONIALS) {
      expect(seed).toContain(`'${t.authorName}'`);
      expect(seed).toContain(`'${t.body}'`);
    }
    expect(seed).toContain(`'${DEMO_IMAGE.pathPrefix}' || v.reference`);
    expect(seed).toContain(`'${DEMO_IMAGE.altText}'`);
  });

  it("connaît l'adresse publique de chaque véhicule du seed, dans l'ordre d'insertion", () => {
    const rows = [
      ...seed.matchAll(/\('([a-z-]+)', '([a-z-]+)', '[a-z0-9-]+', '([^']+)', (\d{4}),/g),
    ];
    const names: Record<string, string> = {
      "mercedes-benz": "Mercedes-Benz",
      "classe-e": "Classe E",
      toyota: "Toyota",
      "land-cruiser": "Land Cruiser",
      hilux: "Hilux",
      hyundai: "Hyundai",
      tucson: "Tucson",
      kia: "Kia",
      sportage: "Sportage",
      "land-rover": "Land Rover",
      "range-rover-sport": "Range Rover Sport",
    };
    expect(rows).toHaveLength(DEMO_VEHICLES.length);
    rows.forEach(([, brand, model, version, year], i) => {
      const slug = vehicleSlug({
        reference: `VEH-2026-${String(i + 1).padStart(5, "0")}`,
        brand_name: names[brand!]!,
        model_name: names[model!]!,
        version: version!,
        year: Number(year),
      });
      expect(slug).toBe(`${DEMO_VEHICLES[i]!.slugTitle}-veh-2026-0000${i + 1}`);
    });
  });

  describe("véhicules et témoignages", () => {
    const real = {
      slug: "toyota-hilux-double-cabine-2-8-d-4d-2022-veh-2027-00012",
      description: "Véhicule contrôlé, carnet d'entretien.",
      images: [{ storagePath: "vehicules/abc/1.webp", altText: "Toyota Hilux" }],
    };

    it("ne signale pas un vrai véhicule, même avec la référence d'un véhicule du seed", () => {
      expect(isDemoVehicle(real)).toBe(false);
      expect(isDemoVehicle({ ...real, slug: "peugeot-3008-gt-2024-veh-2026-00001" })).toBe(false);
    });

    it("signale un véhicule du seed par sa description, sa photo ou son adresse", () => {
      expect(isDemoVehicle({ ...real, description: DEMO_VEHICLES[3]!.description })).toBe(true);
      expect(
        isDemoVehicle({
          ...real,
          images: [{ storagePath: "demo/VEH-2026-00004/couverture.jpg", altText: null }],
        }),
      ).toBe(true);
      expect(
        isDemoVehicle({
          ...real,
          images: [{ storagePath: "x.jpg", altText: "Photo de démonstration" }],
        }),
      ).toBe(true);
      expect(
        isDemoVehicle({ ...real, slug: "toyota-hilux-double-cabine-2-8-d-4d-2022-veh-2026-00004" }),
      ).toBe(true);
    });

    it("signale les témoignages du seed, pas les vrais", () => {
      expect(isDemoTestimonial({ authorName: "Awa D.", body: "Très bon accueil." })).toBe(false);
      expect(isDemoTestimonial({ authorName: "Client de démonstration", body: "Modifié" })).toBe(
        true,
      );
      expect(isDemoTestimonial({ authorName: "X", body: DEMO_TESTIMONIALS[1]!.body })).toBe(true);
    });
  });

  describe("contrôle bloquant de l'administration", () => {
    const base = {
      settings: {} as LaunchData["settings"],
      depositTierCount: 0,
      publishedVehicleCount: 4,
      activeSuperAdminCount: 2,
    };
    const demoCheck = (data: LaunchData) =>
      evaluateReadiness(data, readServerConfig({}))
        .flatMap((g) => g.checks)
        .find((c) => c.id === "demo-data")!;

    it("est prêt sans donnée du seed", () => {
      expect(
        demoCheck({ ...base, demoVehicleReferences: [], demoTestimonialCount: 0 }).status,
      ).toBe("ok");
    });

    it("bloque la mise en ligne et liste ce qui a été trouvé, sans rien supprimer", () => {
      const check = demoCheck({
        ...base,
        demoVehicleReferences: ["VEH-2026-00001", "VEH-2026-00002"],
        demoTestimonialCount: 1,
      });
      expect(check.status).toBe("missing");
      expect(check.hint).toContain("VEH-2026-00001, VEH-2026-00002");
      expect(check.hint).toContain("1 témoignage(s)");
      expect(
        demoCheck({ ...base, demoVehicleReferences: [], demoTestimonialCount: 2 }).status,
      ).toBe("missing");
    });
  });

  describe("vérification du site en ligne", () => {
    it("ne trouve rien sur un site propre", () => {
      expect(
        findDemoTraces(`<loc>${origin}/vehicules/peugeot-3008-gt-2024-veh-2026-00001</loc>`),
      ).toEqual([]);
    });

    it("trouve les adresses des véhicules du seed et les mots « fictif » ou « démonstration »", () => {
      expect(
        findDemoTraces(
          `<loc>${origin}/vehicules/mercedes-benz-classe-e-e-300-amg-line-2023-veh-2026-00001</loc>`,
        ),
      ).toEqual(["mercedes-benz-classe-e-e-300-amg-line-2023-veh-2026-00001"]);
      expect(findDemoTraces("<p>Témoignage FICTIF</p>")).toEqual(["« fictif »"]);
      expect(findDemoTraces("<p>Photo de Démonstration</p>")).toEqual(["« démonstration »"]);
    });

    it("fait échouer verifier-lancement si l'accueil ou le plan du site en contient", async () => {
      const pages: Record<string, string> = {
        [`${origin}/`]: `<link rel="canonical" href="${origin}"/><p>${DEMO_TESTIMONIALS[0]!.body}</p>`,
        [`${origin}/sitemap.xml`]: `<loc>${origin}/vehicules/toyota-land-cruiser-vx-3-3-d-2025-veh-2026-00002</loc>`,
      };
      const fetchFn = async (url: string) => new Response(pages[url] ?? "ok", { status: 200 });
      const results = await runLaunchChecks(new URL(origin), fetchFn, () => 0);
      const demo = results.find((r) => r.id === "demo-data")!;
      expect(demo.status).toBe("fail");
      expect(demo.detail).toContain("accueil : « Témoignage fictif");
      expect(demo.detail).toContain(
        "plan du site : toyota-land-cruiser-vx-3-3-d-2025-veh-2026-00002",
      );
    });
  });
});
