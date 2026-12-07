import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

import { describe, expect, it } from "vitest";

import { DEFAULT_OG_IMAGE, OG_ALT, pageMetadata, vehicleShareImage } from "@/features/seo/metadata";
import { PLACEHOLDER_IMAGE } from "@/features/vehicles/images";

// FA-232 : chaque page partagée (WhatsApp, Facebook) affiche une image.

const page = { title: "Contact", description: "Texte", path: "/contact" };

/** Fichiers page.tsx sous src/app. */
function pageFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return pageFiles(path);
    return name === "page.tsx" ? [path] : [];
  });
}

describe("image de partage par défaut", () => {
  it("est citée par chaque page sans image propre", () => {
    expect(pageMetadata(page).openGraph).toMatchObject({ images: [DEFAULT_OG_IMAGE] });
    expect(DEFAULT_OG_IMAGE).toMatchObject({
      url: "/opengraph-image",
      width: 1200,
      height: 630,
      alt: OG_ALT,
    });
  });

  it("n'écrase pas le fichier opengraph-image d'une page qui a le sien", () => {
    expect(pageMetadata(page, { ownImage: true }).openGraph).not.toHaveProperty("images");
  });

  it("correspond au fichier de l'image du site", () => {
    expect(existsSync("src/app/opengraph-image.tsx")).toBe(true);
  });

  it("ownImage est déclaré exactement par les pages qui ont leur propre image", () => {
    const pages = pageFiles("src/app").filter((f) =>
      readFileSync(f, "utf8").includes("pageMetadata("),
    );
    expect(pages.length).toBeGreaterThan(10);
    for (const file of pages) {
      const hasOwnFile = readdirSync(dirname(file)).some((n) => n.startsWith("opengraph-image."));
      expect(readFileSync(file, "utf8").includes("ownImage: true"), file).toBe(hasOwnFile);
    }
  });
});

describe("image de partage d'une fiche véhicule", () => {
  it("montre la photo du véhicule", () => {
    const url = "https://exemple.supabase.co/storage/v1/object/public/vehicle-images/a/1.jpg";
    expect(vehicleShareImage(url, "Toyota Hilux 2022")).toEqual({ url, alt: "Toyota Hilux 2022" });
  });

  it("revient à l'image du site sans photo", () => {
    expect(vehicleShareImage(PLACEHOLDER_IMAGE, "Toyota Hilux 2022")).toBe(DEFAULT_OG_IMAGE);
  });
});
