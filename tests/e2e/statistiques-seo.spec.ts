import { expect, test } from "@playwright/test";

// Sprint 10 : tableau de bord, statistiques et administration (EPIC 13), référencement (EPIC 15).

test.describe("modules d'administration protégés (FA-125, FA-133 à FA-135)", () => {
  for (const path of [
    "/admin/dashboard",
    "/admin/journal",
    "/admin/parametres",
    "/admin/temoignages",
  ]) {
    test(`redirige ${path} vers la connexion`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(
        (url) => url.pathname === "/connexion" && url.searchParams.get("suivant") === path,
      );
    });
  }

  test("l'export tableur exige une session du personnel (FA-132)", async ({ request }) => {
    const res = await request.get("/admin/exports/ventes?periode=annee", { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(res.headers().location).toMatch(/\/connexion\?suivant=/);
  });
});

test.describe("référencement (FA-145 à FA-150)", () => {
  test("robots.txt refuse l'exploration hors production (FA-148)", async ({ request }) => {
    const res = await request.get("/robots.txt");
    expect(res.ok()).toBe(true);
    const body = await res.text();
    expect(body).toMatch(/User-Agent: \*/i);
    expect(body).toMatch(/Disallow: \/\s*$/m);
  });

  test("le plan du site liste les pages publiques, jamais l'administration (FA-147)", async ({
    request,
  }) => {
    const res = await request.get("/sitemap.xml");
    expect(res.ok()).toBe(true);
    const xml = await res.text();
    expect(xml).toContain("<urlset");
    expect(xml).toContain("/vehicules</loc>");
    expect(xml).toContain("/importation</loc>");
    expect(xml).not.toContain("/admin");
    expect(xml).not.toContain("/compte");
  });

  test("l'accueil a son adresse canonique, son aperçu et le concessionnaire en JSON-LD", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      /^https?:\/\/[^/]+\/?$/,
    );
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute(
      "content",
      "FORTUNA AUTO",
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
    expect(JSON.parse(ld ?? "{}")).toMatchObject({ "@type": "AutoDealer", name: "FORTUNA AUTO" });
  });
});
