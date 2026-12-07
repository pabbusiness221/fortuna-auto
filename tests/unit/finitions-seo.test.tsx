import { readFileSync } from "node:fs";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Logo } from "@/components/layout/logo";
import { parseCatalogueSearch } from "@/features/catalogue/filters";
import { CATALOGUE_DESCRIPTION, CONDITION_PAGES, catalogueSeo } from "@/features/seo/catalogue";
import { GUIDES_DESCRIPTION, PAGE_DESCRIPTION_MAX } from "@/features/seo/metadata";

// Finitions SEO et performance (FA-227 à FA-230).

describe("logotype (FA-227, FA-235)", () => {
  it("se lit comme une seule image nommée FORTUNA AUTO", () => {
    const html = renderToStaticMarkup(<Logo variant="wordmark" tone="light" />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="FORTUNA AUTO"');
    // L'icône est décorative et le nom visible n'est pas relu une seconde fois.
    expect(html).toContain('alt=""');
    expect(html).toMatch(/<span class="flex flex-col" aria-hidden="true">/);
  });

  it("associe l'icône « FA » et le nom en police des titres, « AUTO » en or dégradé", () => {
    const html = renderToStaticMarkup(<Logo variant="wordmark" />);
    expect(html).toContain("fortuna-auto-icone.svg");
    expect(html).toContain("font-display");
    expect(html).toMatch(/<span class="text-gold-gradient">AUTO<\/span>/);
  });

  it("garde un nom lisible selon le fond", () => {
    expect(renderToStaticMarkup(<Logo variant="wordmark" tone="light" />)).toContain("text-white");
    expect(renderToStaticMarkup(<Logo variant="wordmark" />)).toContain("text-brand-black");
  });

  it("n'utilise que des polices déjà chargées (pas d'italique)", () => {
    const layout = readFileSync("src/app/layout.tsx", "utf8");
    const display = layout.slice(
      layout.indexOf("Playfair_Display({"),
      layout.indexOf("});", layout.indexOf("Playfair_Display({")),
    );
    expect(display).toContain('style: "normal"');
    expect(renderToStaticMarkup(<Logo variant="wordmark" />)).not.toContain("italic");
  });
});

describe("descriptions de 155 caractères au plus (FA-229)", () => {
  it.each([
    ["/vehicules", CATALOGUE_DESCRIPTION],
    ["/guides", GUIDES_DESCRIPTION],
    ["/vehicules?etat=neuf", CONDITION_PAGES.neuf.description],
    ["/vehicules?etat=occasion", CONDITION_PAGES.occasion.description],
  ])("%s", (_page, description) => {
    expect(description.length).toBeLessThanOrEqual(PAGE_DESCRIPTION_MAX);
    // Assez longue pour décrire la page, sans phrase coupée.
    expect(description.length).toBeGreaterThanOrEqual(140);
    expect(description).toMatch(/\.$/);
  });

  it("le catalogue utilise cette description, filtré ou non", () => {
    for (const query of [{}, { page: "2" }, { marque: "toyota" }]) {
      expect(catalogueSeo(parseCatalogueSearch(query)).description).toBe(CATALOGUE_DESCRIPTION);
    }
  });

  it("la page Guides utilise la description partagée", () => {
    const page = readFileSync("src/app/(public)/guides/page.tsx", "utf8");
    expect(page).toContain("description: GUIDES_DESCRIPTION");
  });
});
