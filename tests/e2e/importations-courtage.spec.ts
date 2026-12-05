import { expect, test } from "@playwright/test";

// Sprint 8 : importation (EPIC 10) et courtage (EPIC 09).
const SAMPLE_ID = "6f1c1f4e-0b1a-4c43-9a51-2f2a7e7e0001";

test.describe("modules protégés de l'importation et du courtage (FA-050, FA-200)", () => {
  for (const path of [
    "/admin/courtage",
    "/admin/courtage/nouveau",
    `/admin/courtage/${SAMPLE_ID}`,
    "/admin/importations",
    "/admin/importations/nouveau",
    "/admin/importations/fournisseurs",
    "/admin/importations/parametres",
    `/admin/importations/${SAMPLE_ID}`,
    `/compte/importations/${SAMPLE_ID}`,
    `/compte/courtage/${SAMPLE_ID}`,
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

test.describe("documents d'importation (FA-104)", () => {
  test("exigent une session", async ({ request }) => {
    const res = await request.get(`/documents/importations/${SAMPLE_ID}`, { maxRedirects: 0 });
    expect(res.status()).toBe(401);
  });
});

test.describe("demande de courtage publique (FA-089)", () => {
  test("affiche le formulaire de demande", async ({ page }) => {
    await page.goto("/courtage");
    const form = page.getByRole("form", { name: /courtage/i });
    await expect(form).toBeVisible();
    await expect(form.getByLabel(/marque souhaitée/i)).toBeVisible();
    await expect(form.getByLabel(/^téléphone/i)).toBeVisible();
  });
});
