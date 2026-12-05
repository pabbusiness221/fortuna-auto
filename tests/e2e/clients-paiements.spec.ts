import { expect, test } from "@playwright/test";

// Sprint 6 (EPIC 11, paiements manuels) : modules protégés et tâche planifiée des e-mails.
const SAMPLE_ID = "6f1c1f4e-0b1a-4c43-9a51-2f2a7e7e0001";

test.describe("clients, demandes et paiements (FA-050)", () => {
  for (const path of [
    "/admin/clients",
    "/admin/clients/nouveau",
    `/admin/clients/${SAMPLE_ID}`,
    "/admin/demandes",
    "/admin/paiements",
    "/admin/paiements/nouveau",
    `/admin/paiements/${SAMPLE_ID}`,
  ]) {
    test(`redirige ${path} vers la connexion`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(
        (url) => url.pathname === "/connexion" && url.searchParams.get("suivant") === path,
      );
    });
  }

  test("ne sert aucun justificatif sans session", async ({ request }) => {
    const response = await request.get(`/admin/paiements/justificatifs/${SAMPLE_ID}`, {
      maxRedirects: 0,
    });
    expect(response.status()).toBe(307);
    expect(response.headers().location).toMatch(/\/connexion\?suivant=/);
  });
});

test.describe("tâche planifiée des e-mails (FA-136)", () => {
  test("refuse un appel sans le secret", async ({ request }) => {
    const anonymous = await request.get("/api/cron/emails");
    expect(anonymous.status()).toBe(401);
    const forged = await request.get("/api/cron/emails", {
      headers: { Authorization: "Bearer mauvais-secret-de-test" },
    });
    expect(forged.status()).toBe(401);
  });
});
