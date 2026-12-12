import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { isMainNavActive } from "@/components/site/navigation";

// FA-271 : la mise en page publique entoure les fiches véhicule et pages marque pré-générées.
// Un composant client qui lit l'adresse (usePathname, useSearchParams, useParams) sans
// <Suspense> empêche Next.js (cacheComponents) de régénérer ces pages après une modification :
// elles répondaient en 500.
describe("navigation du site public (FA-271)", () => {
  it("signale la page courante et ses sous-pages", () => {
    expect(isMainNavActive("/vehicules", "/vehicules")).toBe(true);
    expect(isMainNavActive("/vehicules/toyota-hilux-veh-2026-00001", "/vehicules")).toBe(true);
    expect(isMainNavActive("/vehicules-anciens", "/vehicules")).toBe(false);
    expect(isMainNavActive("/contact", "/vehicules")).toBe(false);
  });

  it("ne signale aucun lien tant que l'adresse n'est pas connue (rendu d'attente)", () => {
    expect(isMainNavActive(null, "/vehicules")).toBe(false);
  });

  it("chaque composant du site public qui lit l'adresse se protège par <Suspense>", () => {
    const dir = join(process.cwd(), "src/components/site");
    const readers = readdirSync(dir)
      .filter((f) => f.endsWith(".tsx"))
      .map((f) => ({ f, src: readFileSync(join(dir, f), "utf8") }))
      .filter(({ src }) => /\buse(Pathname|SearchParams|Params)\(/.test(src));
    expect(readers.map(({ f }) => f).sort()).toEqual([
      "audience-measurement.tsx",
      "desktop-nav.tsx",
      "mobile-nav.tsx",
    ]);
    for (const { f, src } of readers) {
      expect(src, f).toMatch(/<Suspense fallback=/);
    }
  });
});
