import { expect, test } from "@playwright/test";

// Sprint 4 (EPIC 06) : l'administration des véhicules est inaccessible sans session.
test.describe("administration des véhicules (FA-050)", () => {
  for (const path of [
    "/admin/vehicules",
    "/admin/vehicules/nouveau",
    "/admin/vehicules/referentiels",
    "/admin/vehicules/6f1c1f4e-0b1a-4c43-9a51-2f2a7e7e0001",
  ]) {
    test(`redirige ${path} vers la connexion`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(
        (url) => url.pathname === "/connexion" && url.searchParams.get("suivant") === path,
      );
    });
  }

  test("ne sert aucun document sans session", async ({ request }) => {
    const response = await request.get(
      "/admin/vehicules/documents/6f1c1f4e-0b1a-4c43-9a51-2f2a7e7e0001",
      {
        maxRedirects: 0,
      },
    );
    expect(response.status()).toBe(307);
    expect(response.headers().location).toMatch(/\/connexion\?suivant=/);
  });
});
