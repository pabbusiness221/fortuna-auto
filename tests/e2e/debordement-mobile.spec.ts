import { expect, test, type Browser } from "@playwright/test";

// FA-262 (audit BUG-004) : aucune page publique ne doit défiler horizontalement sur un petit
// téléphone. Le formulaire de réservation débordait de 41 px à 360 px (montant de l'acompte et
// bouton d'envoi insécables).
const WIDTHS = [360, 390];
const PAGES = ["/", "/vehicules", "/contact", "/importation", "/courtage", "/pieces-detachees"];

async function horizontalOverflow(browser: Browser, width: number, path: string) {
  const context = await browser.newContext({
    viewport: { width, height: 800 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const response = await page.goto(path, { waitUntil: "networkidle" });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  await context.close();
  return { status: response?.status() ?? 0, overflow };
}

for (const width of WIDTHS) {
  test(`aucun débordement horizontal à ${width} px sur les pages publiques`, async ({
    browser,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "largeurs fixées par le test");
    for (const path of PAGES) {
      const { overflow } = await horizontalOverflow(browser, width, path);
      expect(overflow, `${path} à ${width} px`).toBeLessThanOrEqual(0);
    }
  });

  test(`le formulaire de réservation d'un véhicule tient dans ${width} px`, async ({
    browser,
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "largeurs fixées par le test");
    // Un véhicule publié et disponible est nécessaire : sans données (CI), le test est ignoré.
    await page.goto("/vehicules");
    const link = page.locator('a[href^="/reservation/"]').first();
    let href = (await link.count()) ? await link.getAttribute("href") : null;
    if (!href) {
      const sheet = page.locator('a[href^="/vehicules/"][href*="-veh-"]').first();
      if (await sheet.count()) {
        await page.goto((await sheet.getAttribute("href")) ?? "/vehicules");
        const reserve = page.locator('a[href^="/reservation/"]').first();
        href = (await reserve.count()) ? await reserve.getAttribute("href") : null;
      }
    }
    test.skip(!href, "aucun véhicule réservable dans la base de test");
    const { status, overflow } = await horizontalOverflow(browser, width, href!);
    expect(status).toBe(200);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
