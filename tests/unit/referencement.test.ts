import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { brandHeading, groupActiveBrands } from "@/features/catalogue/brands";
import { parseCatalogueSearch } from "@/features/catalogue/filters";
import {
  guideFrontmatterSchema,
  isListed,
  isReadable,
  parseFrontmatter,
  parseMarkdown,
  wordCount,
} from "@/features/guides/markdown";
import { IMPORT_STEPS } from "@/features/imports/labels";
import { evaluateReadiness, readServerConfig, type LaunchData } from "@/features/launch/readiness";
import {
  filledSocialLinks,
  parseOpeningHoursSpec,
  toCoordinate,
} from "@/features/site/business-profile";
import { vehicleDisplayName, vehicleSeoTitle } from "@/features/catalogue/vehicle-title";
import { catalogueSeo } from "@/features/seo/catalogue";
import { buildSitemap } from "@/features/seo/crawl";
import {
  isIndexable,
  pageMetadata,
  restrictedRobots,
  SITE_DESCRIPTION,
  SITE_TITLE,
  siteRobots,
} from "@/features/seo/metadata";
import { dealerJsonLd, faqJsonLd, vehicleListJsonLd } from "@/features/seo/structured-data";
import * as serviceContent from "@/features/site/service-content";
import type { PublicSettings } from "@/features/site/settings";
import { filterAudienceEvent, isPrivatePath, shouldMeasure } from "@/features/site/audience";
import { buildContentSecurityPolicy } from "@/lib/security-headers";
import { generalSettingsSchema } from "@/schemas/settings";

// Référencement avant la mise en production (FA-209 à FA-219).

describe("données de l'entreprise (FA-209)", () => {
  const base = {
    companyName: "FORTUNA AUTO",
    slogan: "Roulez vers un avenir meilleur",
    phone: "78 181 30 43",
    phoneSecondary: "",
    contactEmail: "",
    openingHours: "",
    publicationDirector: "",
    waveAccount: "",
    orangeMoneyAccount: "",
    city: "",
    latitude: "",
    longitude: "",
    openingHoursSpec: [],
    facebookUrl: "",
    instagramUrl: "",
    tiktokUrl: "",
    youtubeUrl: "",
  };

  it("accepte un second numéro facultatif, différent du principal (FA-247)", () => {
    expect(generalSettingsSchema.parse(base).phoneSecondary).toBeNull();
    expect(generalSettingsSchema.parse({ ...base, phoneSecondary: "77 513 42 72" })).toMatchObject({
      phone: "+221781813043",
      phoneSecondary: "+221775134272",
    });
    const same = generalSettingsSchema.safeParse({ ...base, phoneSecondary: "781813043" });
    expect(same.success).toBe(false);
    expect(same.error?.issues[0]?.path).toEqual(["phoneSecondary"]);
    expect(generalSettingsSchema.safeParse({ ...base, phoneSecondary: "12" }).success).toBe(false);
  });

  it("laisse chaque donnée SEO vide à null, sans valeur inventée", () => {
    expect(generalSettingsSchema.parse(base)).toMatchObject({
      city: null,
      latitude: null,
      longitude: null,
      openingHoursSpec: [],
      facebookUrl: null,
      youtubeUrl: null,
    });
  });

  it("n'accepte que des adresses https complètes pour les réseaux sociaux", () => {
    for (const bad of [
      "http://facebook.com/x",
      "facebook.com/x",
      "javascript:alert(1)",
      "https://x",
    ]) {
      expect(generalSettingsSchema.safeParse({ ...base, facebookUrl: bad }).success, bad).toBe(
        false,
      );
    }
    expect(
      generalSettingsSchema.parse({ ...base, instagramUrl: " https://www.instagram.com/x " })
        .instagramUrl,
    ).toBe("https://www.instagram.com/x");
  });

  it("exige les coordonnées GPS par paire et dans les bornes", () => {
    expect(generalSettingsSchema.safeParse({ ...base, latitude: "14,69" }).success).toBe(false);
    expect(
      generalSettingsSchema.safeParse({ ...base, latitude: "95", longitude: "-17" }).success,
    ).toBe(false);
    expect(
      generalSettingsSchema.parse({ ...base, latitude: "14,6928", longitude: "-17.4467" }),
    ).toMatchObject({ latitude: 14.6928, longitude: -17.4467 });
  });

  it("valide et trie les horaires, une plage par jour", () => {
    const parsed = generalSettingsSchema.parse({
      ...base,
      openingHoursSpec: [
        { day: "Saturday", opens: "09:00", closes: "13:00" },
        { day: "Monday", opens: "08:30", closes: "18:00" },
      ],
    });
    expect(parsed.openingHoursSpec.map((s) => s.day)).toEqual(["Monday", "Saturday"]);
    for (const bad of [
      [{ day: "Monday", opens: "18:00", closes: "08:00" }],
      [{ day: "Monday", opens: "8h", closes: "18:00" }],
      [{ day: "Lundi", opens: "08:00", closes: "18:00" }],
      [
        { day: "Monday", opens: "08:00", closes: "12:00" },
        { day: "Monday", opens: "14:00", closes: "18:00" },
      ],
    ]) {
      expect(generalSettingsSchema.safeParse({ ...base, openingHoursSpec: bad }).success).toBe(
        false,
      );
    }
  });

  it("lit prudemment les valeurs stockées en base", () => {
    expect(parseOpeningHoursSpec(null)).toBeNull();
    expect(parseOpeningHoursSpec([])).toBeNull();
    expect(parseOpeningHoursSpec({ day: "Monday" })).toBeNull();
    expect(
      parseOpeningHoursSpec([{ day: "Monday", opens: "08:00", closes: "18:00" }]),
    ).toHaveLength(1);
    expect(toCoordinate("14.692800")).toBe(14.6928);
    expect(toCoordinate(null)).toBeNull();
    expect(toCoordinate("abc")).toBeNull();
    expect(
      filledSocialLinks({
        facebook: null,
        instagram: "https://i.g/x",
        tiktok: null,
        youtube: null,
      }),
    ).toEqual([{ key: "instagram", label: "Instagram", url: "https://i.g/x" }]);
  });

  it("recommande la ville et les horaires dans la checklist de mise en ligne", () => {
    const data = {
      settings: { city: null, hasOpeningHoursSpec: false },
      depositTierCount: 0,
      publishedVehicleCount: 0,
      activeSuperAdminCount: 0,
      demoVehicleReferences: [],
      demoTestimonialCount: 0,
    } as unknown as LaunchData;
    const checks = evaluateReadiness(data, readServerConfig({})).flatMap((g) => g.checks);
    expect(checks.find((c) => c.id === "seo-city")?.status).toBe("warning");
    expect(checks.find((c) => c.id === "seo-hours")?.status).toBe("warning");
  });
});

describe("données structurées (FA-210)", () => {
  const site = "https://www.fortuna-auto.sn";
  const bare: PublicSettings = {
    companyName: "FORTUNA AUTO",
    slogan: "Roulez vers un avenir meilleur",
    phoneE164: "+221781813043",
    phoneSecondaryE164: null,
    contactEmail: null,
    legalName: null,
    legalForm: null,
    ninea: null,
    rccm: null,
    address: null,
    openingHours: null,
    publicationDirector: null,
    cancellationTerms: null,
    refundTerms: null,
    city: null,
    geo: null,
    openingHoursSpec: null,
    social: { facebook: null, instagram: null, tiktok: null, youtube: null },
  };

  it("omet ville, GPS, horaires et réseaux tant qu'ils ne sont pas renseignés", () => {
    const ld = dealerJsonLd(bare, site);
    expect(ld.address).toEqual({ "@type": "PostalAddress", addressCountry: "SN" });
    for (const key of ["geo", "openingHoursSpecification", "sameAs"]) {
      expect(ld).not.toHaveProperty(key);
    }
  });

  it("ajoute chaque donnée renseignée", () => {
    const ld = dealerJsonLd(
      {
        ...bare,
        address: "Rue 1",
        city: "Ville",
        geo: { latitude: 14.6928, longitude: -17.4467 },
        openingHoursSpec: [{ day: "Monday", opens: "08:30", closes: "18:00" }],
        social: { ...bare.social, facebook: "https://www.facebook.com/x" },
      },
      site,
    );
    expect(ld.address).toMatchObject({ streetAddress: "Rue 1", addressLocality: "Ville" });
    expect(ld.geo).toEqual({ "@type": "GeoCoordinates", latitude: 14.6928, longitude: -17.4467 });
    expect(ld.openingHoursSpecification).toEqual([
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: "https://schema.org/Monday",
        opens: "08:30",
        closes: "18:00",
      },
    ]);
    expect(ld.sameAs).toEqual(["https://www.facebook.com/x"]);
  });

  it("liste les véhicules affichés avec leur position sur la page", () => {
    expect(vehicleListJsonLd([], { name: "Catalogue", siteUrl: site })).toBeNull();
    const ld = vehicleListJsonLd(
      [
        {
          name: vehicleDisplayName({
            brand_name: "Toyota",
            model_name: "Hilux",
            version: null,
            year: 2022,
          }),
          path: "/vehicules/toyota-hilux-2022-veh-2026-00004",
        },
      ],
      { name: "Catalogue", siteUrl: site, offset: 10 },
    );
    expect(ld?.itemListElement).toEqual([
      {
        "@type": "ListItem",
        position: 11,
        name: "Toyota Hilux 2022",
        url: `${site}/vehicules/toyota-hilux-2022-veh-2026-00004`,
      },
    ]);
  });
});

describe("rien d'indexable avant la production", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  const robotsTxtFor = async (appEnv: string) => {
    vi.stubEnv("NEXT_PUBLIC_APP_ENV", appEnv);
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://www.fortuna-auto.sn");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "cle-de-test");
    vi.resetModules();
    const { default: robots } = await import("@/app/robots");
    return robots();
  };

  it.each(["development", "test"])("en %s, robots.txt refuse toute exploration", async (env) => {
    expect(await robotsTxtFor(env)).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });

  it("en production, robots.txt autorise l'exploration hors espaces privés", async () => {
    const robots = await robotsTxtFor("production");
    expect(robots.rules).toMatchObject({ userAgent: "*", allow: "/" });
    expect(robots.sitemap).toBe("https://www.fortuna-auto.sn/sitemap.xml");
  });

  it.each(["development", "test", undefined])(
    "en %s, chaque page porte noindex, nofollow",
    (env) => {
      expect(isIndexable(env)).toBe(false);
      expect(siteRobots(isIndexable(env))).toEqual({ index: false, follow: false });
      // Une restriction de page ne rouvre jamais le suivi des liens hors production.
      expect(restrictedRobots({ follow: true }, isIndexable(env))).toEqual({
        index: false,
        follow: false,
      });
    },
  );

  it("en production, le site est indexable et une page restreinte reste noindex", () => {
    expect(siteRobots(isIndexable("production"))).toEqual({ index: true, follow: true });
    expect(restrictedRobots({ follow: true }, true)).toEqual({ index: false, follow: true });
    expect(restrictedRobots({ follow: false }, true)).toEqual({ index: false, follow: false });
  });

  it("aucune page n'autorise elle-même l'indexation (index: true interdit)", () => {
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory()
          ? files(join(dir, e.name))
          : /\.(tsx?|mdx?)$/.test(e.name)
            ? [join(dir, e.name)]
            : [],
      );
    const offenders = files("src/app").filter((f) =>
      /index:\s*true|robots:\s*["'`]index/.test(readFileSync(f, "utf8")),
    );
    expect(offenders).toEqual([]);
  });
});

describe("titres et descriptions (FA-211)", () => {
  it("fixe un titre et une description par défaut optimisés", () => {
    expect(SITE_TITLE).toBe("FORTUNA AUTO – Vente et importation de voitures au Sénégal");
    expect(SITE_DESCRIPTION.length).toBeGreaterThanOrEqual(140);
    expect(SITE_DESCRIPTION.length).toBeLessThanOrEqual(160);
  });

  it("reprend les champs communs dans l'aperçu de partage de chaque page", () => {
    expect(
      pageMetadata({ title: "Importation", description: "Texte", path: "/importation" }),
    ).toMatchObject({
      alternates: { canonical: "/importation" },
      openGraph: { siteName: "FORTUNA AUTO", locale: "fr_SN", url: "/importation" },
    });
  });

  const hilux = {
    brand_name: "Toyota",
    model_name: "Hilux",
    year: 2022,
    condition: "used",
  } as const;

  it("titre une fiche : marque, modèle, année, état, à vendre, ville si renseignée", () => {
    expect(vehicleSeoTitle({ ...hilux, version: null }, null)).toBe(
      "Toyota Hilux 2022 d'occasion à vendre",
    );
    expect(vehicleSeoTitle({ ...hilux, version: null, condition: "new" }, "Ville")).toBe(
      "Toyota Hilux 2022 neuf à vendre à Ville",
    );
  });

  it("retire la version entière, puis la ville, au-delà de 60 caractères (FA-220)", () => {
    const long = { ...hilux, version: "Double cabine 2.8 D-4D Légende" };
    expect(vehicleSeoTitle(long, "Ville")).toBe("Toyota Hilux 2022 d'occasion à vendre à Ville");
    expect(vehicleSeoTitle(long, "Une ville au nom vraiment très long")).toBe(
      "Toyota Hilux 2022 d'occasion à vendre",
    );
  });
});

describe("catalogue et pages marques (FA-212)", () => {
  const seo = (params: Record<string, string | undefined>) =>
    catalogueSeo(parseCatalogueSearch(params));

  it("donne à chaque page du catalogue sans filtre son adresse canonique et son titre", () => {
    expect(seo({})).toMatchObject({
      title: "Voitures neuves et d'occasion au Sénégal",
      canonical: "/vehicules",
      indexable: true,
    });
    expect(seo({ page: "2" })).toMatchObject({
      title: "Voitures neuves et d'occasion au Sénégal – page 2",
      canonical: "/vehicules?page=2",
      indexable: true,
    });
  });

  it("n'indexe pas une recherche filtrée ou triée et renvoie vers /vehicules", () => {
    for (const params of [
      { marque: "toyota" },
      { etat: "occasion", marque: "toyota" },
      { etat: "neuf", tri: "annee" },
      { tri: "annee" },
    ]) {
      expect(seo(params)).toMatchObject({ canonical: "/vehicules", indexable: false });
    }
  });

  it("ne garde que les marques ayant un véhicule publié, avec leur dernière mise à jour", () => {
    const brands = groupActiveBrands([
      { brand_slug: "toyota", brand_name: "Toyota", published_at: "2026-11-01", updated_at: null },
      {
        brand_slug: "toyota",
        brand_name: "Toyota",
        published_at: "2026-10-01",
        updated_at: "2026-12-02",
      },
      { brand_slug: "audi", brand_name: "Audi", published_at: null, updated_at: null },
    ]);
    expect(brands).toEqual([
      { slug: "audi", name: "Audi", vehicleCount: 1, lastModified: null },
      { slug: "toyota", name: "Toyota", vehicleCount: 2, lastModified: "2026-12-02" },
    ]);
    expect(brandHeading("Toyota")).toBe("Voitures Toyota neuves et d'occasion au Sénégal");
  });

  it("ajoute /marques et les marques actives au plan du site, avec des dates réelles", () => {
    const site = "https://www.fortuna-auto.sn";
    const map = buildSitemap(site, {
      vehicles: [
        {
          reference: "VEH-2026-00004",
          brand_name: "Toyota",
          model_name: "Hilux",
          version: null,
          year: 2022,
          condition: "used",
          published_at: "2026-12-01T10:00:00Z",
          updated_at: "2026-12-03T08:00:00Z",
        },
      ],
      brands: [{ slug: "toyota", lastModified: "2026-12-03T08:00:00Z" }],
      guides: [],
    });
    expect(map.find((e) => e.url === `${site}/marques`)).toBeDefined();
    expect(map.find((e) => e.url === `${site}/marques/toyota`)?.lastModified).toBe(
      "2026-12-03T08:00:00Z",
    );
    expect(map.at(-1)?.lastModified).toBe("2026-12-03T08:00:00Z");
  });
});

describe("contenu des pages services (FA-213)", () => {
  const faqs = {
    importation: serviceContent.IMPORT_FAQ,
    courtage: serviceContent.BROKERAGE_FAQ,
    services: serviceContent.SERVICES_FAQ,
    "a-propos": serviceContent.ABOUT_FAQ,
  };

  it.each(Object.entries(faqs))("la FAQ %s compte 5 à 8 questions distinctes", (_, items) => {
    expect(items.length).toBeGreaterThanOrEqual(5);
    expect(items.length).toBeLessThanOrEqual(8);
    expect(new Set(items.map((i) => i.question)).size).toBe(items.length);
  });

  it("n'avance aucun chiffre absent du dépôt (seules les 13 étapes de suivi)", () => {
    const texts = JSON.stringify(Object.values(serviceContent));
    expect(texts.replace(/\b13\b/g, "")).not.toMatch(/\d/);
  });

  it("décrit la FAQ en FAQPage avec le texte affiché", () => {
    const ld = faqJsonLd(serviceContent.IMPORT_FAQ);
    expect(ld["@type"]).toBe("FAQPage");
    expect(ld.mainEntity).toHaveLength(serviceContent.IMPORT_FAQ.length);
    expect((ld.mainEntity as { acceptedAnswer: { text: string } }[])[0]!.acceptedAnswer.text).toBe(
      serviceContent.IMPORT_FAQ[0]!.answer,
    );
  });
});

describe("rubrique Guides (FA-214)", () => {
  const article = [
    "---",
    'title: "Un titre de guide assez long"',
    "description: Une description de guide qui dépasse largement les cinquante caractères requis.",
    "date: 2026-12-06",
    "draft: true",
    "---",
    "Intro avec **gras** et [catalogue](/vehicules).",
    "",
    "## Les étapes",
    "- premier point",
    "- second point [piège](javascript:alert(1))",
    "",
    "1. un",
    "2. deux",
  ].join("\n");

  it("lit l'en-tête et le valide", () => {
    const { data, body } = parseFrontmatter(article);
    expect(guideFrontmatterSchema.parse(data)).toMatchObject({
      title: "Un titre de guide assez long",
      date: "2026-12-06",
      draft: true,
    });
    expect(body.startsWith("Intro")).toBe(true);
    expect(() => parseFrontmatter("pas d'en-tête")).toThrow();
    expect(guideFrontmatterSchema.safeParse({ ...data, date: "06/12/2026" }).success).toBe(false);
  });

  it("convertit le Markdown en blocs sûrs, sans lien dangereux", () => {
    const blocks = parseMarkdown(parseFrontmatter(article).body);
    expect(blocks.map((b) => b.type)).toEqual(["paragraph", "heading", "list", "list"]);
    expect(blocks[0]).toEqual({
      type: "paragraph",
      content: [
        { type: "text", text: "Intro avec " },
        { type: "strong", text: "gras" },
        { type: "text", text: " et " },
        { type: "link", href: "/vehicules", text: "catalogue" },
        { type: "text", text: "." },
      ],
    });
    expect(blocks[1]).toMatchObject({ level: 2, id: "les-etapes" });
    expect(JSON.stringify(blocks)).not.toContain("javascript:");
    expect(blocks[3]).toMatchObject({ ordered: true });
  });

  it("n'affiche jamais un brouillon dans la liste et le refuse en production", () => {
    expect(isListed({ draft: true })).toBe(false);
    expect(isListed({ draft: false })).toBe(true);
    expect(isReadable({ draft: true }, true)).toBe(false);
    expect(isReadable({ draft: true }, false)).toBe(true);
    expect(isReadable({ draft: false }, true)).toBe(true);
  });

  it("ajoute au plan du site la rubrique et les seuls articles publiés", () => {
    const site = "https://www.fortuna-auto.sn";
    const empty = buildSitemap(site, { vehicles: [], brands: [], guides: [] });
    expect(empty.some((e) => e.url.includes("/guides"))).toBe(false);
    const map = buildSitemap(site, {
      vehicles: [],
      brands: [],
      guides: [{ slug: "un-guide", date: "2026-12-06", updated: "2026-12-10" }],
    });
    expect(map.find((e) => e.url === `${site}/guides`)?.lastModified).toBe("2026-12-10");
    expect(map.find((e) => e.url === `${site}/guides/un-guide`)?.lastModified).toBe("2026-12-10");
  });

  const dir = "content/guides";
  const guides = readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .map((f) => ({ file: f, ...parseFrontmatter(readFileSync(join(dir, f), "utf8")) }));

  it("publie trois articles valides, sans chiffre inventé (FA-233)", () => {
    expect(guides).toHaveLength(3);
    for (const g of guides) {
      expect(guideFrontmatterSchema.parse(g.data).draft, g.file).toBe(false);
      const text = g.body
        // Les numéros de liste Markdown (« 1. ») ne sont pas des données.
        .replace(/^\s*\d+\.\s/gm, "")
        // Seul chiffre admis : le nombre d'étapes du suivi d'importation, lu dans le code.
        .replaceAll(`${IMPORT_STEPS.length} étapes`, "");
      expect(text, g.file).not.toMatch(/\d/);
      expect(wordCount(g.body), g.file).toBeGreaterThan(400);
    }
  });

  it("ne relie les articles qu'à des pages existantes du site", () => {
    const pages = new Set([
      "/vehicules",
      "/vehicules?etat=neuf",
      "/vehicules?etat=occasion",
      "/importation",
      "/courtage",
      "/services",
      "/contact",
      ...guides.map((g) => `/guides/${g.file.slice(0, -3)}`),
    ]);
    for (const g of guides) {
      const links = parseMarkdown(g.body)
        .flatMap((b) => (b.type === "paragraph" ? [b.content] : b.type === "list" ? b.items : []))
        .flat()
        .filter((i) => i.type === "link");
      expect(links.length, g.file).toBeGreaterThan(0);
      for (const link of links) expect(pages.has(link.href), `${g.file} → ${link.href}`).toBe(true);
    }
  });
});

describe("mesure d'audience (FA-217)", () => {
  it("ne mesure qu'en production et jamais sous /admin ni /compte", () => {
    expect(shouldMeasure("production", "/vehicules")).toBe(true);
    for (const env of ["development", "test", undefined]) {
      expect(shouldMeasure(env, "/")).toBe(false);
    }
    for (const path of ["/admin", "/admin/ventes", "/compte", "/compte/reservations/1"]) {
      expect(shouldMeasure("production", path), path).toBe(false);
    }
    expect(isPrivatePath("/compteur")).toBe(false);
  });

  it("écarte les événements privés et retire les paramètres d'adresse", () => {
    expect(
      filterAudienceEvent({ type: "pageview", url: "https://www.fortuna-auto.sn/compte/profil" }),
    ).toBeNull();
    expect(
      filterAudienceEvent({
        type: "pageview",
        url: "https://www.fortuna-auto.sn/vehicules?marque=toyota&page=2",
      }),
    ).toEqual({ type: "pageview", url: "https://www.fortuna-auto.sn/vehicules" });
  });

  it("n'ouvre la CSP à aucune origine tierce : les scripts Vercel sont servis par le site", () => {
    const csp = buildContentSecurityPolicy({ isDev: false });
    const scriptSrc = /script-src ([^;]+)/.exec(csp)![1]!;
    const connectSrc = /connect-src ([^;]+)/.exec(csp)![1]!;
    expect(scriptSrc).not.toMatch(/https?:/);
    expect(connectSrc).not.toMatch(/vercel/);
  });
});
