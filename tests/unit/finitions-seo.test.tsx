import { readFileSync } from "node:fs";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Logo } from "@/components/layout/logo";
import { WORDMARK } from "@/components/layout/wordmark-paths";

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
