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
    await expect(page.getByRole("link", { name: "Demander une recherche" })).toHaveAttribute(
      "href",
      "#demande",
    );
    const form = page.getByRole("form", { name: /courtage/i });
    await expect(form).toBeVisible();
    await expect(form.getByLabel(/marque souhaitée/i)).toBeVisible();
    await expect(form.getByLabel(/^téléphone/i)).toBeVisible();
    await expect(form.getByRole("radio", { name: /trouver une voiture/i })).toBeChecked();
  });

  test("propose un formulaire d'importation sur la page Importation (FA-246)", async ({ page }) => {
    await page.goto("/importation");
    await expect(page.getByRole("link", { name: "Demander une importation" })).toHaveAttribute(
      "href",
      "#demande",
    );
    const form = page.getByRole("form", { name: "Demande d'importation" });
    await expect(form).toBeVisible();
    await expect(form.getByRole("radio", { name: /importer une voiture/i })).toBeChecked();
    // Validation côté serveur avant tout envoi : sans marque ni description, rien n'est créé.
    await form.getByLabel("Prénom").fill("Awa");
    await form.getByLabel("Nom", { exact: true }).fill("Ndiaye");
    await form.getByLabel(/^téléphone/i).fill("78 181 30 43");
    await form.getByRole("button", { name: "Envoyer ma demande" }).click();
    await expect(form.getByLabel(/marque souhaitée/i)).toBeFocused();
  });
  test("signale toutes les erreurs d'un envoi vide sans appeler le serveur (FA-266)", async ({
    page,
  }) => {
    await page.goto("/courtage");
    const form = page.getByRole("form", { name: /courtage/i });
    await expect(form).toBeVisible();
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST") posts.push(request.url());
    });
    await form.getByRole("button", { name: "Envoyer ma demande" }).click();
    // Prénom, nom et téléphone signalés en une fois ; le focus va sur le premier champ fautif.
    await expect(form.getByLabel("Prénom")).toBeFocused();
    for (const label of ["Prénom", /^téléphone/i]) {
      await expect(form.getByLabel(label)).toHaveAttribute("aria-invalid", "true");
    }
    await expect(form.getByLabel("Nom", { exact: true })).toHaveAttribute("aria-invalid", "true");
    await expect(form.getByText("Indiquez votre prénom.")).toBeVisible();
    await expect(form.getByText("Indiquez votre nom.")).toBeVisible();
    expect(posts).toEqual([]);
  });
});
