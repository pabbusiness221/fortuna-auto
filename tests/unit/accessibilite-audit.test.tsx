import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { WhatsAppFloat } from "@/components/site/whatsapp-float";

// Corrections de l'audit d'accessibilité (FA-252).
describe("audit d'accessibilité (FA-252)", () => {
  it("place le bouton WhatsApp flottant dans un repère nommé", () => {
    const html = renderToStaticMarkup(
      <WhatsAppFloat phoneE164="+221781813043" message="Bonjour" />,
    );
    expect(html.startsWith('<aside aria-label="Contact WhatsApp">')).toBe(true);
    expect(html).toContain('aria-label="Écrire sur WhatsApp"');
  });
});
