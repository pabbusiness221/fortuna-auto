import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { VehicleCard, type VehicleCardData } from "@/components/vehicles/vehicle-card";
import { SALE_CURRENCIES } from "@/utils/money";

const vehicle: VehicleCardData = {
  reference: "FA-TEST-1",
  brand: "Toyota",
  model: "Corolla",
  year: 2020,
  condition: "used",
  fuel: "Essence",
  transmission: "Automatique",
  priceMinor: 1000,
  currency: SALE_CURRENCIES.XOF,
  commercialStatus: "available",
  // Image matricielle : next/image ne génère `sizes` que pour une image optimisée.
  coverImageUrl: "/images/photo-test.jpg",
};

describe("images prioritaires (FA-218)", () => {
  it("une carte visible au chargement n'est pas différée mais reste en priorité normale", () => {
    const html = renderToStaticMarkup(<VehicleCard vehicle={vehicle} eager />);
    expect(html).not.toMatch(/fetchpriority="high"/i);
    expect(html).not.toMatch(/loading="lazy"/);
  });

  it("les autres cartes sont différées", () => {
    const html = renderToStaticMarkup(<VehicleCard vehicle={vehicle} />);
    expect(html).toMatch(/loading="lazy"/);
  });

  it("la taille annoncée des cartes est plafonnée sur grand écran", () => {
    const html = renderToStaticMarkup(<VehicleCard vehicle={vehicle} />);
    expect(html).toContain('sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px"');
  });
});
