import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Faq } from "@/components/site/faq";
import { buttonVariants } from "@/components/ui/button";
import { exportFilename } from "@/features/dashboard/csv";
import { ABOUT_FAQ, IMPORT_FAQ } from "@/features/site/service-content";
import { frenchSpaces } from "@/utils/typography";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

/** Contraste WCAG entre deux couleurs hexadécimales. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

// Défauts trouvés au test complet du site, le 28/12/2026 (FA-280).
describe("test complet du site (FA-280)", () => {
  it("le bouton à contour impose sa couleur : « Se déconnecter » était blanc sur blanc", () => {
    const classes = buttonVariants({ variant: "outline" }).split(" ");
    expect(classes).toContain("bg-background");
    expect(classes).toContain("text-foreground");
  });

  it("les boutons ne s'animent qu'au survol, pas à leur premier affichage", () => {
    expect(buttonVariants().split(" ")).not.toContain("transition-all");
  });

  it("les messages d'erreur sont lisibles sur leur fond rosé", () => {
    const red = /--destructive: (#[0-9a-f]{6});/.exec(read("src/app/globals.css"))![1]!;
    const tint = [1, 3, 5].map((i) =>
      Math.round(255 * 0.95 + parseInt(red.slice(i, i + 2), 16) * 0.05)
        .toString(16)
        .padStart(2, "0"),
    );
    expect(contrast(red, `#${tint.join("")}`)).toBeGreaterThanOrEqual(4.5);
  });

  it("l'ancien nom n'apparaît ni dans les guides ni dans les fichiers exportés", () => {
    for (const file of readdirSync(join(process.cwd(), "content/guides"))) {
      expect(read(`content/guides/${file}`), file).not.toMatch(/fortuna/i);
    }
    expect(exportFilename("ventes", "2026-12-01", "2026-12-31")).toBe(
      "axis-auto-ventes-2026-12-01-2026-12-31.csv",
    );
  });

  it("les zones d'importation prennent leur article après « depuis »", () => {
    for (const faq of [IMPORT_FAQ, ABOUT_FAQ]) {
      expect(faq.map((item) => item.answer).join(" ")).toContain(
        "depuis l'Europe, l'Asie, l'Amérique et les Émirats arabes unis",
      );
    }
  });

  it("aucune ligne ne peut commencer par un signe de ponctuation seul", () => {
    expect(frenchSpaces("Importer une voiture : les étapes")).toBe(
      "Importer une voiture\u00a0: les étapes",
    );
    expect(frenchSpaces("« Écouter » ?")).toBe("«\u00a0Écouter\u00a0»\u00a0?");
    const html = renderToStaticMarkup(<Faq items={IMPORT_FAQ} />);
    expect(html).not.toMatch(/<h3[^>]*>[^<]* \?<\/h3>/);
    expect(html).toMatch(/\u00a0\?<\/h3>/);
  });

  it("« à traiter » reste invariable dans le nombre de demandes", () => {
    expect(read("src/app/admin/demandes/page.tsx")).not.toContain(
      '"à traiter"}${total > 1 ? "s" : ""}',
    );
  });
});
