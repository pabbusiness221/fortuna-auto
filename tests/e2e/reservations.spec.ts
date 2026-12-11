import { expect, test } from "@playwright/test";

// Sprint 7 : réservations (EPIC 08) et espace client (EPIC 18).
const SAMPLE_ID = "6f1c1f4e-0b1a-4c43-9a51-2f2a7e7e0001";

test.describe("modules protégés des réservations (FA-050, FA-202)", () => {
  for (const path of [
    "/admin/reservations",
    "/admin/reservations/nouveau",
    "/admin/reservations/parametres",
    `/admin/reservations/${SAMPLE_ID}`,
    "/compte",
    "/compte/profil",
    `/compte/reservations/${SAMPLE_ID}`,
    "/admin/reservations-pieces",
    `/admin/reservations-pieces/${SAMPLE_ID}`,
    `/compte/pieces/${SAMPLE_ID}`,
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

test.describe("espace client (FA-195)", () => {
  test("propose la connexion par code reçu par e-mail", async ({ page }) => {
    await page.goto("/inscription");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByLabel(/adresse e-mail/i)).toBeVisible();
  });

  test("la page de connexion renvoie vers l'espace client", async ({ page }) => {
    await page.goto("/connexion");
    await page.getByRole("link", { name: /espace client/i }).click();
    await expect(page).toHaveURL(/\/inscription/);
  });
});

test.describe("tâche planifiée des réservations (FA-187)", () => {
  test("refuse un appel sans le secret", async ({ request }) => {
    const anonymous = await request.get("/api/cron/reservations");
    expect(anonymous.status()).toBe(401);
    const forged = await request.get("/api/cron/reservations", {
      headers: { Authorization: "Bearer mauvais-secret-de-test" },
    });
    expect(forged.status()).toBe(401);
  });
});
