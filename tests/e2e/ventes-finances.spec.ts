import { expect, test } from "@playwright/test";

// Sprint 9 : ventes, finances et documents (EPIC 12, FA-206, FA-207).
const SAMPLE_ID = "6f1c1f4e-0b1a-4c43-9a51-2f2a7e7e0009";

test.describe("modules protégés des ventes, dépenses et documents (FA-050, FA-200)", () => {
  for (const path of [
    "/admin/ventes",
    "/admin/ventes/nouveau",
    "/admin/ventes/parametres",
    `/admin/ventes/${SAMPLE_ID}`,
    "/admin/depenses",
    "/admin/documents",
    `/admin/documents/${SAMPLE_ID}`,
    `/compte/documents/${SAMPLE_ID}`,
  ]) {
    test(`redirige ${path} vers la connexion`, async ({ page }) => {
      await page.goto(path);
      // Espace client : accès par code e-mail ; administration : connexion par mot de passe.
      const login = path.startsWith("/compte") ? "/inscription" : "/connexion";
      await expect(page).toHaveURL(
        (url) => url.pathname === login && url.searchParams.get("suivant") === path,
      );
    });
  }
});

test.describe("justificatifs de dépense (FA-181)", () => {
  test("exigent une session du personnel", async ({ request }) => {
    const res = await request.get(`/admin/depenses/justificatifs/${SAMPLE_ID}`, {
      maxRedirects: 0,
    });
    expect(res.status()).toBe(307);
    expect(res.headers().location).toMatch(/\/connexion\?suivant=/);
  });
});
