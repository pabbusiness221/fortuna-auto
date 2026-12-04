import { expect, test } from "@playwright/test";

// Page interne de validation du Sprint 1 (EPIC 02) : rendu, non-indexation et montants.
test.describe("charte graphique", () => {
  test("affiche les maquettes et n'est pas indexable", async ({ page }) => {
    await page.goto("/charte");

    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.getByRole("heading", { name: "Couleurs" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Mercedes-Benz Classe E" })).toBeVisible();

    // Montants entiers affichés dans leur devise d'origine.
    await expect(page.getByText(/32\s500\s000\sF\sCFA/).first()).toBeVisible();
    await expect(page.getByText(/89\s500,00\s€/)).toBeVisible();

    // Tous les statuts commerciaux de la section 4.2 ont un badge.
    for (const label of [
      "Disponible",
      "Réservé",
      "Vendu",
      "En cours d'importation",
      "Indisponible",
    ]) {
      await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
    }

    // Document commercial : reste à payer = total – déjà réglé.
    const document = page.locator("[data-print-root]");
    await expect(
      document.getByRole("heading", { name: "Confirmation de réservation" }),
    ).toBeVisible();
    await expect(document.getByText(/31\s500\s000\sF\sCFA/)).toBeVisible();
  });

  test("ne déborde pas horizontalement", async ({ page }) => {
    await page.goto("/charte");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
