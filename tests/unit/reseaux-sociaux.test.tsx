import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SocialLinksList } from "@/components/site/social-links";

// Réseaux sociaux du pied de page (FA-215).
const none = { facebook: null, instagram: null, tiktok: null, youtube: null };

describe("réseaux sociaux (FA-215)", () => {
  it("n'affiche rien quand aucun réseau n'est renseigné", () => {
    expect(renderToStaticMarkup(<SocialLinksList links={none} companyName="FORTUNA AUTO" />)).toBe(
      "",
    );
  });

  it("affiche seulement les réseaux renseignés, en lien externe sûr", () => {
    const html = renderToStaticMarkup(
      <SocialLinksList
        links={{
          ...none,
          instagram: "https://www.instagram.com/x",
          youtube: "https://youtube.com/@x",
        }}
        companyName="FORTUNA AUTO"
      />,
    );
    expect(html.match(/<a /g)).toHaveLength(2);
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('aria-label="FORTUNA AUTO sur Instagram (nouvel onglet)"');
    expect(html).not.toContain("Facebook");
  });
});
