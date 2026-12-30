import { expect, test } from "@playwright/test";

// Sprint 5 (EPIC 03, EPIC 07) : pages publiques, catalogue, fiches et formulaire de contact.
// Indépendants des données : ils passent avec ou sans base.

const PAGES = [
  ["/vehicules", "Voitures neuves et d'occasion"],
  ["/importation", "Votre voiture importée"],
  ["/courtage", "Nous trouvons la voiture"],
  ["/services", "Vente, courtage, importation et pièces détachées"],
  ["/pieces-detachees", "La bonne pièce pour votre véhicule"],
  ["/a-propos", "AXIS AUTO"],
  ["/contact", "Parlons de votre projet"],
  ["/mentions-legales", "Mentions légales"],
  ["/conditions", "Conditions générales"],
  ["/confidentialite", "Politique de confidentialité"],
] as const;

for (const [path, heading] of PAGES) {
  test(`${path} s'affiche avec son titre et une adresse canonique`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(heading);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      new RegExp(`${path}$`),
    );
  });
}

test("la page Importation présente les 13 étapes de suivi", async ({ page }) => {
  await page.goto("/importation");
  await expect(page.getByRole("listitem").filter({ hasText: "Demande reçue" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Clôture du dossier" })).toBeVisible();
});

test("les mentions légales signalent les informations à compléter sans les inventer", async ({
  page,
}) => {
  await page.goto("/mentions-legales");
  await expect(page.getByText("NINEA", { exact: true })).toBeVisible();
  await expect(page.getByText("Version provisoire")).toBeVisible();
});

test.describe("catalogue (FA-067 à FA-076)", () => {
  test("retire les champs vides et les valeurs invalides de l'adresse", async ({ page }) => {
    await page.goto("/vehicules?marque=&etat=occasion&carburant=kerosene&page=1");
    await expect(page).toHaveURL(/\/vehicules\?etat=occasion$/);
  });

  test("redirige une adresse non canonique en 308, avant le rendu (FA-231)", async ({
    request,
  }) => {
    const response = await request.get("/vehicules?page=1&carburant=kerosene", {
      maxRedirects: 0,
    });
    expect(response.status()).toBe(308);
    // Next rend l'adresse relative quand elle reste sur le même site.
    const target = new URL(response.headers().location!, response.url());
    expect(`${target.pathname}${target.search}`).toBe("/vehicules");
    expect(response.headers()["cache-control"]).toBe("no-store");
  });

  test("propose les filtres de la section 4.3", async ({ page }) => {
    await page.goto("/vehicules");
    const panel = page.locator("details").filter({ hasText: "Filtrer et trier" });
    // Sur grand écran, le volet s'ouvre de lui-même après l'hydratation : un clic lancé juste
    // avant le refermerait. On ne clique que s'il est fermé, et on recommence jusqu'à l'ouverture.
    await expect(async () => {
      if (!(await panel.evaluate((el) => (el as HTMLDetailsElement).open))) {
        await panel.locator("summary").click();
      }
      await expect(panel).toHaveAttribute("open", "", { timeout: 1000 });
    }).toPass();
    for (const label of ["Marque", "Modèle", "Catégorie", "État", "Carburant", "Transmission"]) {
      await expect(panel.getByLabel(label, { exact: true })).toBeVisible();
    }
    await expect(panel.getByLabel("Prix maximum")).toBeVisible();
    await expect(panel.getByLabel("Trier par")).toBeVisible();
  });
});

test.describe("fiches véhicules (FA-069, FA-146)", () => {
  test("une adresse sans référence affiche la page introuvable", async ({ page }) => {
    await page.goto("/vehicules/vehicule-inexistant");
    await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
  });

  test("un document inconnu n'est pas servi", async ({ request }) => {
    const response = await request.get("/vehicules/documents/pas-un-identifiant", {
      maxRedirects: 0,
    });
    expect(response.status()).toBe(404);
  });
});

test.describe("formulaire de contact (FA-026, FA-188)", () => {
  test("signale les champs invalides sans rien envoyer", async ({ page }) => {
    await page.goto("/contact");
    await page.getByRole("button", { name: "Envoyer le message" }).click();
    await expect(page.getByText("Indiquez votre nom.")).toBeVisible();
    await expect(page.getByText(/Numéro invalide/)).toBeVisible();
    await expect(page.getByText(/au moins 10 caractères/)).toBeVisible();
  });

  test("préremplit l'objet depuis une fiche véhicule", async ({ page }) => {
    await page.goto("/contact?vehicule=VEH-2026-00004");
    await expect(page.getByLabel("Objet (facultatif)")).toHaveValue(
      "Réservation du véhicule VEH-2026-00004",
    );
  });

  test("présente le retrait au point de vente (section 4.10)", async ({ page }) => {
    await page.goto("/contact");
    await expect(page.getByRole("heading", { name: "Retrait au point de vente" })).toBeVisible();
  });
});

test.describe("demande de pièce détachée (FA-254)", () => {
  test("signale les champs invalides sans rien envoyer", async ({ page }) => {
    await page.goto("/pieces-detachees");
    await page.getByRole("button", { name: "Envoyer ma demande" }).click();
    await expect(
      page.getByText("Indiquez le véhicule concerné (marque, modèle, année)."),
    ).toBeVisible();
    await expect(page.getByText("Indiquez la pièce recherchée.")).toBeVisible();
    await expect(page.getByText("Indiquez votre nom.")).toBeVisible();
  });

  test("la page Services mène à la demande de pièce", async ({ page }) => {
    await page.goto("/services");
    await page.getByRole("link", { name: /Demander une pièce/ }).click();
    await expect(page).toHaveURL(/\/pieces-detachees$/);
  });
});

test.describe("catalogue des pièces détachées (FA-255)", () => {
  test("le catalogue précède le formulaire de demande", async ({ page }) => {
    await page.goto("/pieces-detachees");
    const catalogue = page.getByRole("heading", { level: 2, name: "Nos pièces détachées" });
    const demande = page.getByRole("heading", { level: 2, name: "Envoyez votre demande de pièce" });
    await expect(catalogue).toBeVisible();
    await expect(demande).toBeVisible();
    const [top1, top2] = await Promise.all([catalogue, demande].map((h) => h.boundingBox()));
    expect(top1!.y).toBeLessThan(top2!.y);
  });

  test("recherche et filtres comme pour les véhicules (FA-278)", async ({ page, isMobile }) => {
    await page.goto("/pieces-detachees?etat=occasion&disponibilite=en-stock&tri=nom#catalogue");
    // Le catalogue arrive en streaming : attendre le volet des filtres, ou l'un des deux messages
    // sans pièce à filtrer (aucune pièce publiée ; base absente, comme dans la CI).
    const filtres = page.getByRole("search", { name: "Rechercher une pièce" });
    const volet = page.locator("#catalogue details");
    const sansCatalogue = page
      .getByText(
        /Notre catalogue de pièces arrive bientôt|Le catalogue est momentanément indisponible/,
      )
      .first();
    await expect(volet.or(sansCatalogue)).toBeVisible();
    test.skip(await sansCatalogue.isVisible(), "Aucune pièce à filtrer dans cette base.");
    // Comme pour les véhicules : volet replié sur mobile (on l'ouvre), ouvert sur grand écran.
    if (isMobile) await volet.getByText("Filtrer et trier").click();
    await expect(volet).toHaveAttribute("open", "");
    await expect(filtres.getByLabel("Rechercher")).toBeVisible();
    await expect(filtres.getByLabel("État")).toHaveValue("occasion");
    await expect(filtres.getByLabel("Disponibilité")).toHaveValue("en-stock");
    await expect(filtres.getByLabel("Trier par")).toHaveValue("nom");
    await expect(page.getByText(/correspondant à votre recherche/)).toBeVisible();

    await filtres.getByRole("link", { name: "Effacer les filtres" }).click();
    await expect(page).toHaveURL(/\/pieces-detachees#catalogue$/);
    await expect(filtres.getByLabel("État")).toHaveValue("");
  });

  test("une fiche sans référence affiche la page introuvable", async ({ page }) => {
    await page.goto("/pieces-detachees/piece-inexistante");
    await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
  });

  test("une réservation sans référence de pièce affiche la page introuvable (FA-256)", async ({
    page,
  }) => {
    await page.goto("/pieces-detachees/piece-inexistante/reserver");
    await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
  });
});

test("le menu mobile n'est envoyé qu'une fois : ouvert tôt, il ne se referme pas (FA-284)", async ({
  request,
}) => {
  for (const path of ["/", "/vehicules", "/contact"]) {
    const html = await (await request.get(path)).text();
    expect(html.split('aria-label="Menu"').length - 1, path).toBe(1);
  }
});

test("le menu mobile ouvre la navigation principale", async ({ page, isMobile }) => {
  test.skip(!isMobile, "menu réservé aux petits écrans");
  await page.goto("/");
  await page.getByLabel("Menu").click();
  await page
    .getByRole("navigation", { name: "Navigation principale" })
    .getByRole("link", { name: "Courtage" })
    .click();
  await expect(page).toHaveURL(/\/courtage$/);
});
