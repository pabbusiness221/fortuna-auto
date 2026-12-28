import { expect, test } from "@playwright/test";

// Sprint 5 (EPIC 03) : page d'accueil, en-tête, pied de page et contacts. Ces tests ne dépendent
// pas des données : en CI, la base est absente et le catalogue affiche son état d'indisponibilité.

test("la page d'accueil présente la marque, la recherche rapide et les contacts", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page).toHaveTitle(/AXIS AUTO/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Voitures neuves et d'occasion au Sénégal",
  );
  await expect(page.getByText("Roulez vers un avenir meilleur").first()).toBeVisible();
  await expect(page.getByRole("search", { name: "Trouvez votre véhicule" })).toBeVisible();

  // Numéro au format international, construit depuis les paramètres (FA-177).
  await expect(
    page.getByRole("main").getByRole("link", { name: "WhatsApp" }).first(),
  ).toHaveAttribute("href", /^https:\/\/wa\.me\/221781813043/);
  await expect(page.getByRole("link", { name: /Appeler le/ }).first()).toHaveAttribute(
    "href",
    "tel:+221781813043",
  );
});

// FA-280 : sur téléphone, le bouton flottant recouvrait la recherche pour proposer la même action.
test("le bouton WhatsApp flottant s'efface quand un autre est à l'écran", async ({ page }) => {
  await page.goto("/");
  const floating = page.getByRole("link", { name: "Écrire sur WhatsApp" });
  await expect(floating).toBeHidden();
  await page.getByRole("img", { name: /Dakar/ }).scrollIntoViewIfNeeded();
  await expect(floating).toBeVisible();
  await expect(floating).toHaveAttribute("href", /^https:\/\/wa\.me\/221781813043/);
});

test("sur mobile, le titre et les boutons de contact tiennent dans le premier écran", async ({
  browser,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "tailles fixées par le test");
  // Partie visible d'un téléphone, barre d'adresse déduite.
  for (const viewport of [
    { width: 360, height: 640 },
    { width: 390, height: 664 },
    { width: 412, height: 780 },
  ]) {
    const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    await page.goto("/");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 1 });
    await expect(main.getByRole("link", { name: "WhatsApp" }).first()).toBeInViewport({ ratio: 1 });
    await expect(main.getByRole("link", { name: /Appeler le/ }).first()).toBeInViewport({
      ratio: 1,
    });
    await context.close();
  }
});

test("la recherche rapide mène au catalogue filtré, avec une adresse propre", async ({ page }) => {
  await page.goto("/");
  // Mobile : les critères sont repliés derrière le titre.
  const toggle = page.getByRole("button", { name: "Trouvez votre véhicule" });
  if (await toggle.isVisible()) await toggle.click();
  await page.getByRole("search").getByLabel("État").selectOption("occasion");
  await page.getByRole("search").getByRole("button", { name: "Rechercher" }).click();
  // Champs vides retirés de l'adresse (FA-146).
  await expect(page).toHaveURL(/\/vehicules\?etat=occasion$/);
});

test("sur mobile, la recherche rapide s'ouvre et se referme depuis son titre", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  const search = page.getByRole("search", { name: "Trouvez votre véhicule" });
  const toggle = search.getByRole("button", { name: "Trouvez votre véhicule" });
  if (!isMobile) {
    // Grand écran : critères toujours visibles, pas de bouton.
    await expect(toggle).toBeHidden();
    await expect(search.getByLabel("Marque")).toBeVisible();
    return;
  }
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(search.getByLabel("Marque")).toBeHidden();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(search.getByLabel("Marque")).toBeVisible();
  await toggle.click();
  await expect(search.getByLabel("Marque")).toBeHidden();
});

test("le pied de page donne accès aux pages légales", async ({ page }) => {
  await page.goto("/");
  const legal = page.getByRole("navigation", { name: "Informations légales" });
  for (const name of ["Mentions légales", /Conditions générales/, /Confidentialité/]) {
    await expect(legal.getByRole("link", { name })).toBeVisible();
  }
});

// FA-228 : la photo de l'accueil n'est téléchargée qu'une fois, quelle que soit la largeur.
// Le préchargement (fetchPriority="high") et l'image partagent srcset et sizes : le navigateur
// choisit la même largeur pour les deux.
for (const width of [375, 768, 1024, 1440]) {
  test(`la photo de l'accueil n'est demandée qu'une fois à ${width} px de large`, async ({
    browser,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "largeurs fixées par le test");
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    const requested: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("accueil-fond")) requested.push(request.url());
    });
    await page.goto("/", { waitUntil: "networkidle" });

    const preload = page.locator('link[rel="preload"][as="image"][imagesrcset*="accueil-fond"]');
    const hero = page.locator('img[srcset*="accueil-fond"]');
    await expect(preload).toHaveCount(1);
    await expect(preload).toHaveAttribute("imagesizes", (await hero.getAttribute("sizes")) ?? "");
    await expect(preload).toHaveAttribute("imagesrcset", (await hero.getAttribute("srcset")) ?? "");
    expect(requested).toHaveLength(1);
    expect(await hero.evaluate((img: HTMLImageElement) => img.currentSrc)).toBe(requested[0]);
    await context.close();
  });
}
