import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { describeHistoryEvent } from "@/components/admin/vehicles/vehicle-history";
import {
  EMPTY_VEHICLE_FORM,
  privateToFormValues,
  vehicleToFormValues,
} from "@/features/vehicles/form-values";
import { PLACEHOLDER_IMAGE, vehicleImageUrl } from "@/features/vehicles/images";
import { detectDocumentType, processVehicleImage } from "@/features/vehicles/media";
import type { VehicleRow } from "@/features/vehicles/queries";
import { vehicleListFiltersSchema, vehiclePrivateSchema, vehicleSchema } from "@/schemas/vehicle";
import { decimalStringToMinor } from "@/utils/money";
import { slugify } from "@/utils/slug";

process.env.NEXT_PUBLIC_SUPABASE_URL ??= "http://127.0.0.1:54321";

const BRAND = "6f1c1f4e-0b1a-4c43-9a51-2f2a7e7e0001";
const MODEL = "6f1c1f4e-0b1a-4c43-9a51-2f2a7e7e0002";
const valid = {
  ...EMPTY_VEHICLE_FORM,
  brandId: BRAND,
  modelId: MODEL,
  year: "2021",
  mileageKm: "45 000",
  price: "32 500 000",
};

describe("saisie des montants (FA-062, jamais de flottant)", () => {
  it.each([
    ["32 500 000", 0, 32_500_000n],
    ["32\u202f500\u202f000", 0, 32_500_000n],
    ["89 500,50", 2, 8_950_050n],
    ["89500.5", 2, 8_950_050n],
    ["89500", 2, 8_950_000n],
    ["0", 0, 0n],
  ])("%s (%i décimales) → %s", (input, decimals, expected) => {
    expect(decimalStringToMinor(input, decimals)).toBe(expected);
  });

  it.each([
    ["1,5", 0],
    ["1.234", 2],
    ["-5", 0],
    ["12a", 0],
    ["", 0],
    ["1e6", 0],
  ])("refuse %s (%i décimales)", (input, decimals) => {
    expect(decimalStringToMinor(input, decimals)).toBeNull();
  });

  it("reste exact au-delà de Number.MAX_SAFE_INTEGER", () => {
    expect(decimalStringToMinor("123456789012345678", 0)).toBe(123456789012345678n);
  });
});

describe("schéma de la fiche véhicule", () => {
  it("convertit le prix et les nombres saisis", () => {
    const out = vehicleSchema.parse(valid);
    expect(out.priceMinor).toBe("32500000");
    expect(out.mileageKm).toBe(45_000);
    expect(out.version).toBeNull();
    expect(out.depositOverrideMinor).toBeNull();
  });

  it("respecte les décimales de l'euro", () => {
    expect(vehicleSchema.parse({ ...valid, currency: "EUR", price: "89 500,00" }).priceMinor).toBe(
      "8950000",
    );
    expect(vehicleSchema.safeParse({ ...valid, currency: "XOF", price: "89 500,50" }).success).toBe(
      false,
    );
  });

  it("exige le kilométrage d'une occasion, pas d'un neuf", () => {
    expect(vehicleSchema.safeParse({ ...valid, mileageKm: "" }).success).toBe(false);
    expect(vehicleSchema.safeParse({ ...valid, condition: "new", mileageKm: "" }).success).toBe(
      true,
    );
  });

  it("refuse un acompte supérieur au prix, une vidéo non https, une année hors bornes", () => {
    expect(vehicleSchema.safeParse({ ...valid, depositOverride: "40 000 000" }).success).toBe(
      false,
    );
    expect(vehicleSchema.safeParse({ ...valid, videoUrl: "http://exemple.com" }).success).toBe(
      false,
    );
    expect(vehicleSchema.safeParse({ ...valid, year: "1949" }).success).toBe(false);
  });

  it("restitue une fiche enregistrée sans perte (aller-retour formulaire)", () => {
    const row = {
      brand_id: BRAND,
      model_id: MODEL,
      version: "E 300",
      year: 2021,
      condition: "used",
      category_id: null,
      mileage_km: 45000,
      fuel: "diesel",
      transmission: "automatic",
      engine_displacement_cc: 1950,
      power_hp: null,
      color: null,
      seats: 5,
      doors: 4,
      origin_country: "FR",
      price_minor: 8950050,
      currency_code: "EUR",
      description: null,
      video_url: null,
      deposit_override_minor: 100000,
    } as unknown as VehicleRow;
    const out = vehicleSchema.parse(vehicleToFormValues(row));
    expect(out.priceMinor).toBe("8950050");
    expect(out.depositOverrideMinor).toBe("100000");
    expect(out.originCountry).toBe("FR");
  });

  it("valide les données internes : prix d'achat et devise vont ensemble", () => {
    const base = { commercialOrigin: "brokerage" as const, internalNotes: "", supplierName: "" };
    expect(
      vehiclePrivateSchema.safeParse({ ...base, purchasePrice: "1000", purchaseCurrency: "" })
        .success,
    ).toBe(false);
    expect(
      vehiclePrivateSchema.parse({ ...base, purchasePrice: "25 000,00", purchaseCurrency: "USD" })
        .purchasePriceMinor,
    ).toBe("2500000");
    expect(
      privateToFormValues({
        commercial_origin: "own_stock",
        supplier_name: null,
        purchase_price_minor: 2500000,
        purchase_currency_code: "AED",
        internal_notes: null,
      }).purchasePrice,
    ).toBe("25000.00");
  });

  it("ignore les filtres de liste invalides", () => {
    expect(
      vehicleListFiltersSchema.parse({ publication: "pirate", page: "-3", brand: "x" }),
    ).toEqual({
      q: "",
      publication: undefined,
      commercial: undefined,
      brand: undefined,
      page: 1,
    });
  });
});

describe("photos et documents (FA-057, FA-059, FA-149)", () => {
  it("réduit la photo, la convertit en WebP et supprime les métadonnées EXIF", async () => {
    const input = await sharp({
      create: { width: 3000, height: 2000, channels: 3, background: "#c99a32" },
    })
      .jpeg()
      .withExif({ IFD0: { Make: "TéléphoneTest", Copyright: "GPS 14.69,-17.44" } })
      .toBuffer();
    expect((await sharp(input).metadata()).exif).toBeDefined();

    const out = await processVehicleImage(new Uint8Array(input).buffer);
    const meta = await sharp(out.data).metadata();
    expect(meta.format).toBe("webp");
    expect([meta.width, meta.height]).toEqual([2000, 1333]);
    expect(meta.exif).toBeUndefined();
  });

  it("refuse un fichier qui n'est pas une image", async () => {
    await expect(
      processVehicleImage(new TextEncoder().encode("<svg>").buffer as ArrayBuffer),
    ).rejects.toThrow();
  });

  it("reconnaît le type réel d'un document, pas son extension", () => {
    const bytes = (...b: number[]) => new Uint8Array([...b, 0, 0, 0, 0, 0, 0, 0, 0]).buffer;
    expect(detectDocumentType(bytes(0x25, 0x50, 0x44, 0x46, 0x2d))?.mime).toBe("application/pdf");
    expect(detectDocumentType(bytes(0xff, 0xd8, 0xff))?.ext).toBe("jpg");
    expect(detectDocumentType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))?.mime).toBe(
      "image/png",
    );
    expect(
      detectDocumentType(new TextEncoder().encode("MZ exécutable").buffer as ArrayBuffer),
    ).toBeNull();
  });

  it("construit l'URL publique d'une photo et remplace les photos de démonstration", () => {
    expect(vehicleImageUrl("abc/photo 1.webp")).toMatch(
      /\/storage\/v1\/object\/public\/vehicle-images\/abc\/photo%201\.webp$/,
    );
    expect(vehicleImageUrl("demo/VEH-2026-00001/couverture.jpg")).toBe(PLACEHOLDER_IMAGE);
    expect(vehicleImageUrl(null)).toBe(PLACEHOLDER_IMAGE);
  });
});

describe("utilitaires", () => {
  it.each([
    ["Mercedes-Benz", "mercedes-benz"],
    ["Classe E  Coupé", "classe-e-coupe"],
    ["Citroën ë-C4", "citroen-e-c4"],
    ["  --SUV--  ", "suv"],
  ])("slugify(%j) = %j", (input, expected) => expect(slugify(input)).toBe(expected));

  it("décrit les événements de l'historique en français", () => {
    expect(
      describeHistoryEvent({
        event: "publication",
        old_value: "draft",
        new_value: "published",
        changed_fields: null,
      }),
    ).toBe("Publication : Brouillon → Publié");
    expect(
      describeHistoryEvent({
        event: "updated",
        old_value: null,
        new_value: null,
        changed_fields: ["price_minor", "color"],
      }),
    ).toBe("Modifié : prix, couleur");
  });
});
