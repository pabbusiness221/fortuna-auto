import { expect, test } from "@playwright/test";

// Sprint 3 (EPIC 05) : protection des routes et formulaires d'authentification.
test.describe("protection des routes (FA-050)", () => {
  for (const path of ["/admin", "/admin/dashboard", "/admin/utilisateurs?filtre=1"]) {
    test(`redirige ${path} vers la connexion sans session`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(
        (url) =>
          url.pathname === "/connexion" &&
          url.searchParams.get("suivant") === (path === "/admin" ? "/admin" : path),
      );
      await expect(page.getByRole("heading", { name: "Connexion" })).toBeVisible();
    });
  }

  test("redirige l'espace client vers l'accès par code e-mail", async ({ page }) => {
    await page.goto("/compte/profil");
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === "/inscription" && url.searchParams.get("suivant") === "/compte/profil",
    );
    await expect(page.getByRole("heading", { name: "Espace client" })).toBeVisible();
    // FA-245 : la connexion Google garde la destination demandée.
    await expect(page.getByRole("link", { name: "Continuer avec Google" })).toHaveAttribute(
      "href",
      "/auth/google?suivant=%2Fcompte%2Fprofil",
    );
  });

  test("explique au personnel passé par Google qu'il doit utiliser son mot de passe", async ({
    page,
  }) => {
    await page.goto("/connexion?google=personnel");
    await expect(page.getByText("Membres de l'équipe : connectez-vous avec")).toBeVisible();
  });

  test("ignore un cookie de session falsifié", async ({ page, context, baseURL }) => {
    await context.addCookies([
      { name: "sb-127-auth-token", value: "base64-ZmF1eA", url: baseURL! },
    ]);
    await page.goto("/admin/dashboard");
    await expect(page).toHaveURL(/\/connexion\?suivant=/);
  });
});

test.describe("connexion (FA-045)", () => {
  test("n'est pas indexable et valide les champs avant envoi", async ({ page }) => {
    await page.goto("/connexion");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.getByText("Saisissez votre adresse e-mail.")).toBeVisible();
    await expect(page.getByText("Saisissez votre mot de passe.")).toBeVisible();
    await expect(page.getByLabel("Adresse e-mail")).toHaveAttribute("aria-invalid", "true");

    await page.getByLabel("Adresse e-mail").fill("pas-un-email");
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.getByText("Adresse e-mail invalide.")).toBeVisible();
  });

  test("mène au formulaire de mot de passe oublié", async ({ page }) => {
    await page.goto("/connexion");
    await page.getByRole("link", { name: "Mot de passe oublié ?" }).click();
    await expect(page.getByRole("heading", { name: "Mot de passe oublié" })).toBeVisible();
  });
});

test.describe("récupération du mot de passe (FA-047)", () => {
  test("refuse un lien sans jeton valide", async ({ page }) => {
    await page.goto("/auth/confirm?type=recovery&suivant=https://evil.example");
    await expect(page).toHaveURL(/\/mot-de-passe-oublie\?lien=invalide/);
    await expect(page.getByText("Ce lien est invalide ou a expiré.")).toBeVisible();
  });

  test("valide le nouveau mot de passe côté navigateur", async ({ page }) => {
    await page.goto("/reinitialiser-mot-de-passe");
    await page.getByLabel("Nouveau mot de passe").fill("court");
    await page.getByLabel("Confirmation").fill("autre");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Au moins 10 caractères.")).toBeVisible();
    await expect(page.getByText("Les deux mots de passe ne correspondent pas.")).toBeVisible();
  });
});
