import { expect, test } from "@playwright/test";

// Sprint 5 (EPIC 03) : page d'accueil, en-tête, pied de page et contacts. Ces tests ne dépendent
// pas des données : en CI, la base est absente et le catalogue affiche son état d'indisponibilité.

test("la page d'accueil présente la marque, la recherche rapide et les contacts", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page).toHaveTitle(/FORTUNA AUTO/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Voitures neuves et d'occasion au Sénégal",
  );
  await expect(page.getByText("Roulez vers un avenir meilleur").first()).toBeVisible();
  await expect(page.getByRole("search", { name: "Trouvez votre véhicule" })).toBeVisible();

  // Numéro au format international, construit depuis les paramètres (FA-177).
  await expect(page.getByRole("link", { name: "Écrire sur WhatsApp" })).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/221781813043/,
  );
  await expect(page.getByRole("link", { name: /Appeler le/ }).first()).toHaveAttribute(
    "href",
    "tel:+221781813043",
  );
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
