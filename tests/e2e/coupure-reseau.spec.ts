import { expect, test, type Page } from "@playwright/test";

// FA-260 (audit BUG-003) : une coupure réseau pendant l'envoi d'un formulaire ne doit ni afficher
// la page d'erreur ni effacer la saisie. La requête d'envoi est annulée dans le navigateur :
// rien n'atteint le serveur, rien n'est écrit en base.
const CONNECTION_LOST = /La connexion a été interrompue avant la confirmation/;

async function cutNetworkOnSubmit(page: Page) {
  await page.route("**/*", (route) =>
    route.request().method() === "POST" ? route.abort("internetdisconnected") : route.continue(),
  );
}

async function expectNoErrorPage(page: Page) {
  await expect(page.getByText(CONNECTION_LOST)).toBeVisible();
  await expect(page.getByText("Un problème est survenu")).toHaveCount(0);
}

test.describe("coupure réseau pendant l'envoi (FA-260)", () => {
  test("le formulaire de contact garde la saisie et propose de réessayer", async ({ page }) => {
    await page.goto("/contact");
    await cutNetworkOnSubmit(page);
    await page.getByLabel("Nom et prénom").fill("Awa Diop");
    await page.getByLabel(/Téléphone/).fill("78 181 30 43");
    await page
      .getByLabel("Votre message")
      .fill("Je souhaite connaître la disponibilité du véhicule.");
    await page.getByRole("button", { name: "Envoyer le message" }).click();
    await expectNoErrorPage(page);
    await expect(page.getByLabel("Nom et prénom")).toHaveValue("Awa Diop");
    await expect(page.getByLabel("Votre message")).toHaveValue(
      "Je souhaite connaître la disponibilité du véhicule.",
    );
    await expect(page.getByRole("button", { name: "Envoyer le message" })).toBeEnabled();
  });

  test("la connexion du personnel garde l'adresse e-mail", async ({ page }) => {
    await page.goto("/connexion");
    await cutNetworkOnSubmit(page);
    await page.getByLabel("Adresse e-mail").fill("equipe@example.test");
    await page.getByLabel("Mot de passe", { exact: true }).fill("mot-de-passe-de-test");
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expectNoErrorPage(page);
    await expect(page.getByLabel("Adresse e-mail")).toHaveValue("equipe@example.test");
  });

  test("la demande d'importation garde la saisie", async ({ page }) => {
    await page.goto("/importation");
    await cutNetworkOnSubmit(page);
    await page.getByLabel("Prénom").fill("Awa");
    await page.getByLabel("Nom", { exact: true }).fill("Diop");
    // Saisie valide : depuis FA-266, une saisie incomplète est arrêtée dans le navigateur.
    await page.getByLabel(/^téléphone/i).fill("78 181 30 43");
    await page.getByLabel(/marque souhaitée/i).fill("Toyota");
    await page.getByRole("button", { name: "Envoyer ma demande" }).click();
    await expectNoErrorPage(page);
    await expect(page.getByLabel("Prénom")).toHaveValue("Awa");
  });
});
