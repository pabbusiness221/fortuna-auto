import { describe, expect, it } from "vitest";

import { evaluateReadiness, readServerConfig, type LaunchData } from "@/features/launch/readiness";
import {
  filledSocialLinks,
  parseOpeningHoursSpec,
  toCoordinate,
} from "@/features/site/business-profile";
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
