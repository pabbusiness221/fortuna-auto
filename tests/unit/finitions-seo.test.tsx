import { readFileSync } from "node:fs";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Logo } from "@/components/layout/logo";
import { WORDMARK } from "@/components/layout/wordmark-paths";
import { parseCatalogueSearch } from "@/features/catalogue/filters";
import { CATALOGUE_DESCRIPTION, CONDITION_PAGES, catalogueSeo } from "@/features/seo/catalogue";
import { GUIDES_DESCRIPTION, PAGE_DESCRIPTION_MAX } from "@/features/seo/metadata";

// Finitions SEO et performance (FA-227 à FA-230).

describe("logotype en SVG (FA-227)", () => {
  it("dessine le logotype sans texte, donc sans police à télécharger", () => {
    const html = renderToStaticMarkup(<Logo variant="wordmark" tone="light" />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="FORTUNA AUTO"');
    expect(html).toContain(`viewBox="0 0 ${WORDMARK.width} ${WORDMARK.height}"`);
    expect(html).toContain(`d="${WORDMARK.fortuna}"`);
    expect(html).toContain(`d="${WORDMARK.auto}"`);
    // Plus de texte visible ni de classe de police dans le logotype.
    expect(html.replace(/<[^>]+>/g, "")).toBe("");
    expect(html).not.toMatch(/font-display|italic/);
  });

  it("garde les couleurs de la marque selon le fond", () => {
    expect(renderToStaticMarkup(<Logo variant="wordmark" tone="light" />)).toContain("fill-white");
    expect(renderToStaticMarkup(<Logo variant="wordmark" />)).toContain("fill-brand-black");
    expect(renderToStaticMarkup(<Logo variant="wordmark" />)).toContain("fill-brand-gold");
  });

  it("garde la boîte de l'ancien texte : 20 px puis 24 px de lettres, 4 px au-dessus et au-dessous", () => {
    const html = renderToStaticMarkup(<Logo variant="wordmark" />);
    expect(html).toMatch(/class="[^"]*\bh-5\b[^"]*\bpy-1\b[^"]*\bsm:h-6\b/);
    expect(html).toContain("align-top");
  });

  it("ne charge plus Archivo en italique", () => {
    const layout = readFileSync("src/app/layout.tsx", "utf8");
    const archivo = layout.slice(
      layout.indexOf("Archivo({"),
      layout.indexOf("});", layout.indexOf("Archivo({")),
    );
    expect(archivo).toContain('style: "normal"');
    expect(archivo).not.toContain("italic");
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
