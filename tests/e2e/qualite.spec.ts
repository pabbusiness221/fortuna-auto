import { expect, test, type Page } from "@playwright/test";

// Sprint 11 : en-têtes de sécurité (FA-164), responsive (FA-162), accessibilité de base et
// non-régression (FA-165) sur toutes les pages publiques, en mobile et en bureau.
const PAGES = [
  "/",
  "/vehicules",
  "/importation",
  "/courtage",
  "/services",
  "/a-propos",
  "/contact",
  "/mentions-legales",
  "/confidentialite",
  "/conditions",
  "/connexion",
  "/inscription",
  "/mot-de-passe-oublie",
];

/** Champs de formulaire visibles sans nom accessible (étiquette, aria-label, aria-labelledby). */
async function unlabelledFields(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("input, select, textarea")]
      .filter((el) => {
        const type = el.getAttribute("type");
        if (type === "hidden" || el.offsetParent === null) return false;
        const id = el.id;
        const labelled =
          el.closest("label") !== null ||
          (id !== "" && document.querySelector(`label[for="${CSS.escape(id)}"]`) !== null) ||
          el.hasAttribute("aria-label") ||
          el.hasAttribute("aria-labelledby");
        return !labelled;
      })
      .map((el) => el.outerHTML.slice(0, 120)),
  );
}

test.describe("en-têtes de sécurité (FA-164)", () => {
  test("toutes les réponses portent la CSP et les protections anti-incrustation", async ({
    request,
  }) => {
    for (const path of ["/", "/vehicules", "/connexion", "/robots.txt"]) {
      const res = await request.get(path);
      const headers = res.headers();
      expect(headers["content-security-policy"], path).toContain("frame-ancestors 'none'");
      expect(headers["content-security-policy"], path).not.toContain("unsafe-eval");
      expect(headers["x-frame-options"], path).toBe("DENY");
      expect(headers["x-content-type-options"], path).toBe("nosniff");
      expect(headers["strict-transport-security"], path).toMatch(/max-age=/);
      expect(headers["x-powered-by"], path).toBeUndefined();
    }
  });
});

test.describe("pages publiques : responsive et accessibilité (FA-162, FA-165)", () => {
  for (const path of PAGES) {
    test(`${path} s'affiche sans débordement, sans erreur et reste accessible`, async ({
      page,
    }) => {
      const violations: string[] = [];
      page.on("console", (msg) => {
        if (/Content Security Policy|Refused to/i.test(msg.text())) violations.push(msg.text());
      });
      const response = await page.goto(path);
      expect(response?.status(), path).toBeLessThan(400);
      await page.waitForLoadState("networkidle");

      // Responsive : aucun défilement horizontal, quel que soit l'appareil.
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `débordement horizontal de ${overflow}px`).toBeLessThanOrEqual(0);

      // Accessibilité de base : langue, un seul titre principal, images décrites, champs nommés.
      await expect(page.locator("html")).toHaveAttribute("lang", "fr");
      await expect(page.locator("h1")).toHaveCount(1);
      expect(await page.locator("img:not([alt])").count()).toBe(0);
      expect(await unlabelledFields(page)).toEqual([]);
      expect(violations).toEqual([]);
    });
  }
});

test.describe("mise en production (FA-174, FA-175)", () => {
  test("le contrôle de mise en ligne est réservé au personnel connecté", async ({ page }) => {
    await page.goto("/admin/parametres/mise-en-ligne");
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === "/connexion" &&
        url.searchParams.get("suivant") === "/admin/parametres/mise-en-ligne",
    );
  });

  test("une adresse inconnue renvoie une vraie page 404, sans détail technique", async ({
    page,
  }) => {
    const response = await page.goto("/page-qui-n-existe-pas");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page introuvable");
  });
});
