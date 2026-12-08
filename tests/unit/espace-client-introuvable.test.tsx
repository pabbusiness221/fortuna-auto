import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import CustomerNotFound from "@/app/(customer)/compte/not-found";

// Dossier introuvable dans l'espace client (FA-251).
describe("dossier introuvable dans l'espace client (FA-251)", () => {
  const html = renderToStaticMarkup(<CustomerNotFound />).replace(/<!-- -->/g, "");

  it("parle d'un dossier, pas d'un véhicule du catalogue", () => {
    expect(html).toContain("Dossier introuvable");
    expect(html).not.toContain("trouvé preneur");
    expect(html).not.toContain('href="/vehicules"');
  });

  it("ramène au tableau de bord de l'espace client", () => {
    expect(html).toContain('href="/compte"');
    expect(html).toContain("Retour à mon espace");
    expect(html).toContain('href="/contact"');
  });

  it("ne crée pas de second repère principal dans le gabarit", () => {
    expect(html).not.toContain("<main");
    expect(html.match(/<h1/g)).toHaveLength(1);
  });
});
