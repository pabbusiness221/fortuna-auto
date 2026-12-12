import { expect, test, type Browser } from "@playwright/test";

// Audit P2 : stabilité de la mise en page (BUG-005, FA-264) et rendu différé hors écran de
// l'accueil (BUG-008, FA-265).

/** Somme des décalages de mise en page (CLS) pendant le chargement, processeur ralenti ×4. */
async function layoutShift(browser: Browser, path: string, width: number) {
  const context = await browser.newContext({
    viewport: { width, height: 850 },
    isMobile: width < 768,
    hasTouch: width < 768,
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.addInitScript(() => {
    (window as unknown as { __cls: number }).__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[]) {
        if (!entry.hadRecentInput) (window as unknown as { __cls: number }).__cls += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto(path, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
  await context.close();
  return cls;
}

for (const width of [390, 1366]) {
  test(`un guide s'affiche sans décalage du pied de page à ${width} px (FA-264)`, async ({
    browser,
    browserName,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "largeurs fixées par le test");
    test.skip(browserName !== "chromium", "mesure du CLS propre à Chromium");
    const cls = await layoutShift(browser, "/guides/importer-une-voiture-au-senegal", width);
    // Seuil « bon » des Core Web Vitals.
    expect(cls).toBeLessThanOrEqual(0.1);
  });
}

test("l'accueil diffère le rendu des sections hors écran puis les affiche (FA-265)", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const modes = await page.evaluate(() =>
    [...document.querySelectorAll("main > section, footer")].map(
      (el) => getComputedStyle(el).contentVisibility,
    ),
  );
  // La bannière est rendue tout de suite ; les sections suivantes et le pied de page attendent.
  expect(modes[0]).toBe("visible");
  expect(modes.slice(1).length).toBeGreaterThan(3);
  expect(modes.slice(1).every((mode) => mode === "auto")).toBe(true);

  // En faisant défiler, le contenu différé s'affiche normalement.
  const contact = page.getByRole("heading", { name: "Parlons de votre projet" });
  await contact.scrollIntoViewIfNeeded();
  await expect(contact).toBeVisible();
  const legal = page.getByRole("navigation", { name: "Informations légales" });
  await legal.scrollIntoViewIfNeeded();
  await expect(legal.getByRole("link", { name: "Mentions légales" })).toBeVisible();
});
