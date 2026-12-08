import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CallButtons } from "@/components/layout/call-buttons";
import { ContactButtons } from "@/components/layout/contact-buttons";

// Affichage du second numéro (FA-247, FA-249).
const MAIN = "+221781813043";
const SECOND = "+221775134272";

describe("boutons d'appel (FA-249)", () => {
  it("avec un seul numéro, propose « Appeler le … »", () => {
    const html = renderToStaticMarkup(<CallButtons phoneE164={MAIN} phoneSecondaryE164={null} />);
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toContain('href="tel:+221781813043"');
    expect(html.replace(/<!-- -->/g, "")).toContain("Appeler le 78 181 30 43");
    expect(html).not.toContain('role="group"');
  });

  it("avec le second numéro, propose les deux à égalité, nommés pour les lecteurs d'écran", () => {
    const html = renderToStaticMarkup(<CallButtons phoneE164={MAIN} phoneSecondaryE164={SECOND} />);
    expect(html).toContain('role="group" aria-label="Nous appeler"');
    expect(html.match(/<a /g)).toHaveLength(2);
    expect(html).toContain('href="tel:+221781813043" aria-label="Appeler le 78 181 30 43"');
    expect(html).toContain('href="tel:+221775134272" aria-label="Appeler le 77 513 42 72"');
    // Le principal vient en premier.
    expect(html.indexOf("78 181 30 43")).toBeLessThan(html.indexOf("77 513 42 72"));
  });

  it("les boutons de contact gardent WhatsApp sur le numéro principal", () => {
    const html = renderToStaticMarkup(
      <ContactButtons phoneE164={MAIN} phoneSecondaryE164={SECOND} />,
    );
    expect(html).toContain("https://wa.me/221781813043");
    expect(html).not.toContain("wa.me/221775134272");
    expect(html).toContain('href="tel:+221775134272"');
  });
});
