import { describe, expect, it } from "vitest";

import { toVehicleCard } from "@/features/catalogue/card";
import {
  activeFilterCount,
  CATALOGUE_PAGE_SIZE,
  catalogueHref,
  catalogueQueryPlan,
  pageCount,
  paginationItems,
  parseCatalogueSearch,
  rawSearchQuery,
} from "@/features/catalogue/filters";
import type { PublicVehicleSummary } from "@/features/catalogue/queries";
import { referenceFromSlug, vehiclePath, vehicleSlug } from "@/features/catalogue/vehicle-url";
import { IMPORT_STEPS } from "@/features/site/content";

// Sprint 5 (EPIC 07) : recherche du catalogue, adresses propres et cartes.

describe("lecture des paramètres de recherche (section 4.3)", () => {
  it("accepte les valeurs valides et ignore silencieusement les autres", () => {
    const search = parseCatalogueSearch({
      marque: "toyota",
      modele: "Hilux!",
      etat: "occasion",
      carburant: "kerosene",
      origine: "fr",
      anneeMin: "2018",
      anneeMax: "1800",
      prixMax: "15 000 000",
      tri: "prix-croissant",
      page: ["3", "4"],
    });
    expect(search).toMatchObject({
      marque: "toyota",
      modele: undefined,
      etat: "occasion",
      carburant: undefined,
      origine: "FR",
      anneeMin: 2018,
      anneeMax: undefined,
      prixMax: "15000000",
      tri: "prix-croissant",
      page: 3,
    });
  });

  it("revient à la page 1 pour une page invalide", () => {
    expect(parseCatalogueSearch({ page: "0" }).page).toBe(1);
    expect(parseCatalogueSearch({ page: "abc" }).page).toBe(1);
    expect(parseCatalogueSearch({}).page).toBe(1);
  });
});

describe("plan de requête du catalogue (FA-070 à FA-076)", () => {
  it("traduit les filtres en conditions sur vehicles_public", () => {
    const plan = catalogueQueryPlan(
      parseCatalogueSearch({
        marque: "toyota",
        etat: "neuf",
        carburant: "hybride-rechargeable",
        transmission: "automatique",
        disponibilite: "en-importation",
        origine: "AE",
      }),
    );
    expect(plan.conditions).toEqual([
      { op: "eq", column: "brand_slug", value: "toyota" },
      { op: "eq", column: "condition", value: "new" },
      { op: "eq", column: "fuel", value: "plug_in_hybrid" },
      { op: "eq", column: "transmission", value: "automatic" },
      { op: "eq", column: "commercial_status", value: "in_import" },
      { op: "eq", column: "origin_country", value: "AE" },
    ]);
  });

  it("remet dans l'ordre des bornes d'année inversées", () => {
    const plan = catalogueQueryPlan(parseCatalogueSearch({ anneeMin: "2022", anneeMax: "2015" }));
    expect(plan.conditions).toEqual([
      { op: "gte", column: "year", value: 2015 },
      { op: "lte", column: "year", value: 2022 },
    ]);
  });

  it("filtre le prix dans une seule devise, en unités mineures et sans flottant", () => {
    const xof = catalogueQueryPlan(parseCatalogueSearch({ prixMin: "5000000" }));
    expect(xof.conditions).toEqual([
      { op: "eq", column: "currency_code", value: "XOF" },
      { op: "gte", column: "price_minor", value: "5000000" },
    ]);

    const eur = catalogueQueryPlan(
      parseCatalogueSearch({ prixMin: "30000", prixMax: "10000", devise: "EUR" }),
    );
    expect(eur.conditions).toEqual([
      { op: "eq", column: "currency_code", value: "EUR" },
      { op: "gte", column: "price_minor", value: "1000000" },
      { op: "lte", column: "price_minor", value: "3000000" },
    ]);
  });

  it("garantit un ordre total pour chaque tri", () => {
    for (const tri of [
      "recommandes",
      "nouveautes",
      "prix-croissant",
      "prix-decroissant",
      "annee",
    ]) {
      const plan = catalogueQueryPlan(parseCatalogueSearch({ tri }));
      expect(plan.order.at(-1)).toEqual({ column: "id", ascending: true });
    }
    expect(catalogueQueryPlan(parseCatalogueSearch({ tri: "prix-croissant" })).order[0]).toEqual({
      column: "price_minor",
      ascending: true,
    });
    // Le tri par défaut ne modifie pas l'objet partagé entre les appels.
    const a = catalogueQueryPlan(parseCatalogueSearch({}));
    const b = catalogueQueryPlan(parseCatalogueSearch({}));
    expect(b.order).toHaveLength(a.order.length);
  });

  it("pagine par pages de 12", () => {
    expect(catalogueQueryPlan(parseCatalogueSearch({ page: "3" })).range).toEqual({
      from: 2 * CATALOGUE_PAGE_SIZE,
      to: 3 * CATALOGUE_PAGE_SIZE - 1,
    });
  });
});

describe("adresses du catalogue (FA-146)", () => {
  it("omet les valeurs vides et la page 1", () => {
    expect(catalogueHref({})).toBe("/vehicules");
    expect(catalogueHref({ marque: "toyota", page: 1 })).toBe("/vehicules?marque=toyota");
    expect(catalogueHref({ marque: "toyota", page: 2 })).toBe("/vehicules?marque=toyota&page=2");
  });

  it("détecte les adresses non canoniques (champs vides du formulaire GET)", () => {
    const raw = { marque: "toyota", modele: "", tri: "" };
    expect(rawSearchQuery(raw)).not.toBe(catalogueHref(parseCatalogueSearch(raw)));
    const canonical = { marque: "toyota", page: "2" };
    expect(rawSearchQuery(canonical)).toBe(catalogueHref(parseCatalogueSearch(canonical)));
  });

  it("compte les filtres actifs, hors tri et page", () => {
    expect(activeFilterCount(parseCatalogueSearch({ tri: "annee", page: "2" }))).toBe(0);
    expect(activeFilterCount(parseCatalogueSearch({ marque: "kia", prixMax: "1000" }))).toBe(2);
  });
});

describe("pagination (FA-076)", () => {
  it("calcule le nombre de pages", () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(12)).toBe(1);
    expect(pageCount(13)).toBe(2);
  });

  it("affiche la première, la dernière et les voisines de la page courante", () => {
    expect(paginationItems(1, 1)).toEqual([1]);
    expect(paginationItems(2, 4)).toEqual([1, 2, 3, 4]);
    expect(paginationItems(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
    expect(paginationItems(3, 10)).toEqual([1, 2, 3, 4, null, 10]);
  });
});

describe("adresse d'une fiche véhicule (FA-146)", () => {
  const vehicle = {
    reference: "VEH-2026-00004",
    brand_name: "Toyota",
    model_name: "Hilux",
    version: "Double cabine 2.8 D-4D",
    year: 2022,
  };

  it("contient la marque, le modèle, la version, l'année et la référence", () => {
    expect(vehicleSlug(vehicle)).toBe("toyota-hilux-double-cabine-2-8-d-4d-2022-veh-2026-00004");
    expect(vehiclePath({ ...vehicle, version: null })).toBe(
      "/vehicules/toyota-hilux-2022-veh-2026-00004",
    );
  });

  it("retrouve la référence, même si le titre a changé", () => {
    expect(referenceFromSlug(vehicleSlug(vehicle))).toBe("VEH-2026-00004");
    expect(referenceFromSlug("ancien-titre-veh-2026-00004")).toBe("VEH-2026-00004");
    expect(referenceFromSlug("veh-2026-00004")).toBe("VEH-2026-00004");
    expect(referenceFromSlug("toyota-hilux-2022")).toBeNull();
    expect(referenceFromSlug("xveh-2026-00004")).toBeNull();
  });
});

describe("carte véhicule (FA-068)", () => {
  it("n'utilise que des champs publics et lie la carte à la fiche", () => {
    const row: PublicVehicleSummary = {
      id: "6f1c1f4e-0b1a-4c43-9a51-2f2a7e7e0001",
      reference: "VEH-2026-00001",
      brand_name: "Kia",
      brand_slug: "kia",
      model_name: "Sportage",
      model_slug: "sportage",
      version: null,
      year: 2024,
      condition: "new",
      category_name: "SUV",
      category_slug: "suv",
      mileage_km: null,
      fuel: "diesel",
      transmission: "automatic",
      price_minor: 25_000_000,
      currency_code: "XOF",
      currency_decimals: 0,
      commercial_status: "available",
      is_featured: true,
      published_at: "2026-12-01T10:00:00Z",
      cover_image_path: "demo/kia.jpg",
      cover_image_alt: null,
    };
    const card = toVehicleCard(row);
    expect(card.href).toBe("/vehicules/kia-sportage-2024-veh-2026-00001");
    expect(card.data).toMatchObject({
      brand: "Kia",
      fuel: "Diesel",
      transmission: "Automatique",
      currency: { code: "XOF", decimals: 0 },
      coverImageUrl: "/images/vehicule-placeholder.svg",
    });
    expect(card.data.version).toBeUndefined();
  });
});

describe("contenus du site (section 4.7)", () => {
  it("présente les 13 étapes de suivi d'une importation", () => {
    expect(IMPORT_STEPS).toHaveLength(13);
    expect(IMPORT_STEPS[0].label).toBe("Demande reçue");
    expect(IMPORT_STEPS.at(-1)?.label).toBe("Clôture du dossier");
  });
});
