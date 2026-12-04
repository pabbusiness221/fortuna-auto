import { expect, test } from "@playwright/test";

// Test de fumée du Sprint 0 : la page provisoire s'affiche et les liens de
// contact utilisent le numéro au format international (FA-177).
test("la page d'accueil provisoire affiche la marque et les contacts", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle(/FORTUNA AUTO/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("FORTUNA AUTO");
  await expect(page.getByText("Roulez vers un avenir meilleur")).toBeVisible();

  await expect(page.getByRole("link", { name: /WhatsApp/i })).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/221781813043/,
  );
  await expect(page.getByRole("link", { name: /Appeler/i })).toHaveAttribute(
    "href",
    "tel:+221781813043",
  );
});
