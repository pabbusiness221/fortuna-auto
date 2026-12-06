import { describe, expect, it } from "vitest";

import { VEHICLE_TITLE_MAX, vehicleSeoTitle } from "@/features/catalogue/vehicle-title";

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
