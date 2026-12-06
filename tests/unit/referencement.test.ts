import { describe, expect, it } from "vitest";

import { evaluateReadiness, readServerConfig, type LaunchData } from "@/features/launch/readiness";
import {
  filledSocialLinks,
  parseOpeningHoursSpec,
  toCoordinate,
} from "@/features/site/business-profile";
import { vehicleDisplayName } from "@/features/catalogue/vehicle-title";
import { dealerJsonLd, vehicleListJsonLd } from "@/features/seo/structured-data";
import type { PublicSettings } from "@/features/site/settings";
import { generalSettingsSchema } from "@/schemas/settings";

// Référencement avant la mise en production (FA-209 à FA-219).

describe("données de l'entreprise (FA-209)", () => {
  const base = {
    companyName: "FORTUNA AUTO",
    slogan: "Roulez vers un avenir meilleur",
    phone: "78 181 30 43",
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
