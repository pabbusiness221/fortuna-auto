import { describe, expect, it } from "vitest";

import { changedFields, displayValue } from "@/features/activity/labels";
import { navFor } from "@/features/auth/navigation";
import type { PublicVehicle } from "@/features/catalogue/queries";
import { csvAmount, csvCell, isExportType, toCsv } from "@/features/dashboard/csv";
import {
  aggregateMargins,
  barPercent,
  monthlySeries,
  parseFigures,
} from "@/features/dashboard/figures";
import { isIsoDate, monthsOf, periodQuery, resolvePeriod } from "@/features/dashboard/period";
import type { SaleMargin } from "@/features/sales/margin";
import { buildRobots, buildSitemap } from "@/features/seo/crawl";
import {
  breadcrumbJsonLd,
  dealerJsonLd,
  serializeJsonLd,
  vehicleJsonLd,
} from "@/features/seo/structured-data";
import type { PublicSettings } from "@/features/site/settings";
import { activityListSchema } from "@/schemas/activity";
import { generalSettingsSchema } from "@/schemas/settings";
import { testimonialSchema } from "@/schemas/testimonial";

// Sprint 10 : tableau de bord et statistiques (EPIC 13), référencement (EPIC 15).

describe("période des indicateurs (FA-131)", () => {
  const today = "2026-12-05";

  it("calcule les préréglages à partir du jour de Dakar", () => {
    expect(resolvePeriod({}, today)).toMatchObject({ from: "2026-12-01", to: today });
    expect(resolvePeriod({ periode: "30j" }, today).from).toBe("2026-11-06");
    expect(resolvePeriod({ periode: "trimestre" }, today).from).toBe("2026-10-01");
    expect(resolvePeriod({ periode: "trimestre" }, "2026-02-10").from).toBe("2026-01-01");
    expect(resolvePeriod({ periode: "annee" }, today).from).toBe("2026-01-01");
  });

  it("accepte des dates libres valides et corrige les autres", () => {
    expect(
      resolvePeriod({ periode: "perso", du: "2026-01-15", au: "2026-03-31" }, today),
    ).toMatchObject({ preset: "perso", from: "2026-01-15", to: "2026-03-31", corrected: false });
    for (const bad of [
      { du: "2026-03-31", au: "2026-01-15" },
      { du: "2026-02-30", au: "2026-03-01" },
      { du: "2000-01-01", au: "2026-01-01" },
      { du: "<script>", au: "2026-01-01" },
    ]) {
      expect(resolvePeriod({ periode: "perso", ...bad }, today)).toMatchObject({
        preset: "mois",
        corrected: true,
      });
    }
  });

  it("valide les dates, liste les mois et construit la requête d'export", () => {
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(monthsOf("2026-11-20", "2027-02-01")).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
    ]);
    expect(periodQuery({ preset: "mois", from: "2026-12-01", to: today, corrected: false })).toBe(
      "periode=perso&du=2026-12-01&au=2026-12-05",
    );
  });
});

describe("indicateurs du tableau de bord (FA-125 à FA-130)", () => {
  it("lit les montants en bigint exact, par devise, et tolère les clés absentes", () => {
    const f = parseFigures({
      stock: { total: 12, sold: 3 },
      revenue: [
        { currency: "EUR", amount: "4950000" },
        { currency: "XOF", amount: "9007199254740993" },
      ],
      pending_payments: { count: 2, amounts: [{ currency: "XOF", amount: "500000" }] },
    });
    expect(f.stock).toMatchObject({ total: 12, sold: 3, available: 0 });
    expect(f.revenue[1]!.amountMinor).toBe(9007199254740993n);
    expect(f.pendingPayments.count).toBe(2);
    expect(f.expenses).toEqual([]);
    expect(parseFigures(null).sales).toEqual({ finalized: 0, drafts: 0 });
  });

  it("complète la série mensuelle de chaque devise et borne les barres", () => {
    const series = monthlySeries(
      [
        { month: "2026-10", currency: "XOF", amountMinor: 30_000_000n, count: 1 },
        { month: "2026-12", currency: "XOF", amountMinor: 60_000_000n, count: 2 },
        { month: "2026-12", currency: "EUR", amountMinor: 4_950_000n, count: 1 },
      ],
      "2026-10-01",
      "2026-12-31",
    );
    expect(series.map((s) => s.currency)).toEqual(["EUR", "XOF"]);
    const xof = series[1]!;
    expect(xof.points.map((p) => p.amountMinor)).toEqual([30_000_000n, 0n, 60_000_000n]);
    expect(xof.maxMinor).toBe(60_000_000n);
    expect(barPercent(30_000_000n, xof.maxMinor)).toBe(50);
    expect(barPercent(1n, 0n)).toBe(0);
  });

  it("totalise les marges complètes par devise et compte à part les incomplètes", () => {
    const margin = (cost: bigint, complete: boolean, price: bigint): SaleMargin => ({
      costMinor: cost,
      marginMinor: price - cost,
      marginRateBp: null,
      unconverted: 0,
      complete,
    });
    const totals = aggregateMargins([
      { currency: "XOF", priceMinor: 10_000_000n, margin: margin(7_000_000n, true, 10_000_000n) },
      { currency: "XOF", priceMinor: 20_000_000n, margin: margin(15_000_000n, true, 20_000_000n) },
      { currency: "XOF", priceMinor: 5_000_000n, margin: margin(0n, false, 5_000_000n) },
      { currency: "EUR", priceMinor: 1_000_000n, margin: margin(0n, false, 1_000_000n) },
    ]);
    expect(totals).toEqual([
      expect.objectContaining({ currency: "EUR", counted: 0, incomplete: 1, marginRateBp: null }),
      expect.objectContaining({
        currency: "XOF",
        counted: 2,
        incomplete: 1,
        revenueMinor: 30_000_000n,
        costMinor: 22_000_000n,
        marginMinor: 8_000_000n,
        marginRateBp: 2666,
      }),
    ]);
  });
});

describe("export tableur (FA-132)", () => {
  it("produit un CSV pour Excel en français, sans injection de formule", () => {
    expect(csvCell('Dupont; "Awa"')).toBe('"Dupont; ""Awa"""');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("+221770000001")).toBe("'+221770000001");
    expect(csvCell("-12,5")).toBe("-12,5");
    expect(csvCell(null)).toBe("");
    const csv = toCsv(["A", "B"], [["x", 1]]);
    expect(csv.startsWith("﻿A;B\r\n")).toBe(true);
    expect(csv.endsWith("x;1\r\n")).toBe(true);
  });

  it("écrit les montants exacts avec la virgule décimale de la devise", () => {
    expect(csvAmount(32_500_000, "XOF")).toBe("32500000");
    expect(csvAmount("4950000", "EUR")).toBe("49500,00");
    expect(csvAmount(null, "EUR")).toBe("");
    expect(isExportType("ventes")).toBe(true);
    expect(isExportType("clients")).toBe(false);
  });
});

describe("journal d'activité (FA-135)", () => {
  it("résume les champs modifiés sans les colonnes techniques", () => {
    expect(
      changedFields(
        { status: "draft", price: 1, updated_at: "a", notes: null },
        { status: "finalized", price: 1, updated_at: "b", notes: "x" },
      ),
    ).toEqual([
      { field: "status", before: "draft", after: "finalized" },
      { field: "notes", before: "∅", after: "x" },
    ]);
    expect(displayValue("x".repeat(100))).toHaveLength(80);
  });

  it("ignore les filtres inconnus", () => {
    expect(
      activityListSchema.parse({ table: "sales", action: "DROP", du: "2026-13-01", page: "2" }),
    ).toMatchObject({ table: "sales", action: undefined, du: undefined, page: 2 });
    expect(activityListSchema.parse({ table: "auth.users" }).table).toBeUndefined();
  });
});

describe("paramètres et témoignages (FA-134)", () => {
  it("normalise le téléphone en E.164 et les champs facultatifs", () => {
    const v = generalSettingsSchema.parse({
      companyName: "FORTUNA AUTO",
      slogan: "Roulez vers un avenir meilleur",
      phone: "78 181 30 43",
      phoneSecondary: "",
      contactEmail: " Contact@Fortuna.SN ",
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
    });
    expect(v).toMatchObject({
      phone: "+221781813043",
      contactEmail: "contact@fortuna.sn",
      openingHours: null,
    });
    expect(generalSettingsSchema.safeParse({ ...v, phone: "12", contactEmail: "" }).success).toBe(
      false,
    );
  });

  it("valide un témoignage réel", () => {
    const base = {
      id: "",
      authorName: "Awa D.",
      authorCity: "",
      body: "Service sérieux et rapide.",
      rating: "5",
      position: "",
      published: true,
    };
    expect(testimonialSchema.parse(base)).toMatchObject({
      id: null,
      authorCity: null,
      rating: 5,
      position: 0,
    });
    expect(testimonialSchema.safeParse({ ...base, rating: "6" }).success).toBe(false);
    expect(testimonialSchema.safeParse({ ...base, body: "court" }).success).toBe(false);
  });

  it("ouvre Paramètres au Super administrateur et Témoignages au Gestionnaire", () => {
    const hrefs = (role: Parameters<typeof navFor>[0]) => navFor(role).map((i) => i.href);
    expect(hrefs("super_admin")).toEqual(
      expect.arrayContaining(["/admin/parametres", "/admin/journal", "/admin/temoignages"]),
    );
    expect(hrefs("manager")).toContain("/admin/temoignages");
    expect(hrefs("manager")).not.toContain("/admin/parametres");
    expect(hrefs("sales")).not.toContain("/admin/temoignages");
    expect(hrefs("accountant")).not.toContain("/admin/temoignages");
  });
});

describe("référencement (FA-145 à FA-150)", () => {
  const site = "https://www.fortuna-auto.sn";

  it("n'autorise l'exploration qu'en production, sans les espaces privés", () => {
    expect(buildRobots(site, false)).toEqual({ rules: { userAgent: "*", disallow: "/" } });
    const prod = buildRobots(site, true);
    expect(prod.sitemap).toBe(`${site}/sitemap.xml`);
    expect(JSON.stringify(prod.rules)).toContain("/admin");
    expect(JSON.stringify(prod.rules)).toContain("/compte");
  });

  it("liste les pages publiques et les fiches publiées avec leur URL propre", () => {
    const map = buildSitemap(site, {
      vehicles: [
        {
          reference: "VEH-2026-00004",
          brand_name: "Toyota",
          model_name: "Hilux",
          version: "Double cabine 2.8 D-4D",
          year: 2022,
          condition: "used",
          published_at: "2026-12-01T10:00:00Z",
        },
      ],
      brands: [],
      guides: [],
    });
    expect(map[0]!.url).toBe(`${site}/`);
    expect(map.some((e) => e.url.includes("/admin"))).toBe(false);
    expect(map.at(-1)).toMatchObject({
      url: `${site}/vehicules/toyota-hilux-double-cabine-2-8-d-4d-2022-veh-2026-00004`,
      lastModified: "2026-12-01T10:00:00Z",
    });
  });

  const settings: PublicSettings = {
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

  it("décrit le concessionnaire sans inventer les données absentes", () => {
    const ld = dealerJsonLd(settings, site);
    expect(ld).toMatchObject({ "@type": "AutoDealer", telephone: "+221781813043" });
    expect(ld).not.toHaveProperty("email");
    expect(ld).not.toHaveProperty("legalName");
  });

  it("décrit un véhicule avec son offre exacte et échappe le HTML", () => {
    const vehicle = {
      reference: "VEH-2026-00004",
      brand_name: "Toyota",
      model_name: "Hilux",
      version: null,
      year: 2022,
      condition: "used",
      fuel: "diesel",
      transmission: "manual",
      mileage_km: 45000,
      price_minor: 4950000,
      currency_code: "EUR",
      currency_decimals: 2,
      commercial_status: "available",
      color: null,
      doors: 4,
      seats: null,
      engine_displacement_cc: null,
      power_hp: null,
      description: "</script><script>alert(1)</script>",
    } as unknown as PublicVehicle;
    const ld = vehicleJsonLd(vehicle, {
      title: "Toyota Hilux 2022",
      path: "/vehicules/toyota-hilux-2022-veh-2026-00004",
      images: [],
      siteUrl: site,
    });
    expect(ld.offers).toMatchObject({
      price: "49500.00",
      priceCurrency: "EUR",
      availability: "https://schema.org/InStock",
    });
    expect(ld).not.toHaveProperty("vehicleEngine");
    expect(ld).not.toHaveProperty("image");
    const json = serializeJsonLd([ld, breadcrumbJsonLd([{ name: "Accueil", path: "/" }], site)]);
    expect(json).not.toContain("</script>");
    expect(JSON.parse(json)[0].description).toBe("</script><script>alert(1)</script>");
  });
});
