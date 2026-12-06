import { describe, expect, it } from "vitest";

import {
  VEHICLE_DESCRIPTION_MAX,
  VEHICLE_TITLE_MAX,
  vehicleSeoDescription,
  vehicleSeoTitle,
} from "@/features/catalogue/vehicle-title";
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
