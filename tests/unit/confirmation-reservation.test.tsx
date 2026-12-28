import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ReservationConfirmation } from "@/components/reservations/reservation-confirmation";
import type { ReservationDetail } from "@/features/reservations/queries";
import type { PublicSettings } from "@/features/site/settings";

const settings: PublicSettings = {
  companyName: "AXIS AUTO",
  slogan: "Roulez vers un avenir meilleur",
  phoneE164: "+221770000001",
  phoneSecondaryE164: "+221770000002",
  contactEmail: null,
  legalName: null,
  legalForm: null,
  ninea: null,
  rccm: null,
  address: "Quartier fictif, Sébikotane",
  openingHours: null,
  publicationDirector: null,
  cancellationTerms: null,
  refundTerms: null,
  city: "Sébikotane",
  geo: null,
  openingHoursSpec: null,
  social: { facebook: null, instagram: null, tiktok: null, youtube: null },
};

const reservation = {
  reference: "RES-2026-000001",
  confirmed_at: "2026-12-28T10:00:00Z",
  created_at: "2026-12-27T10:00:00Z",
  expires_at: null,
  currency_code: "XOF",
  deposit_amount_minor: 100000,
  vehicle_label: "Véhicule fictif",
  vehicle_reference: "VEH-TEST",
  payments: [],
} as unknown as ReservationDetail;

const text = (overrides: Partial<PublicSettings> = {}) =>
  renderToStaticMarkup(
    <ReservationConfirmation
      reservation={reservation}
      customer={{ name: "Client fictif" }}
      settings={{ ...settings, ...overrides }}
    />,
  ).replace(/<[^>]*>/g, "\n");

// Le client voyait « PROVISOIRE – à fournir par le propriétaire » cinq fois (FA-282).
describe("confirmation de réservation (FA-282)", () => {
  it("affiche les coordonnées des paramètres et omet les mentions non remplies", () => {
    const t = text();
    expect(t).toContain("Quartier fictif, Sébikotane");
    expect(t).toContain("77 000 00 01 / 77 000 00 02");
    expect(t).not.toMatch(/provisoire|à fournir|à compléter|NINEA|RCCM|null|undefined/i);
  });

  it("n'affiche rien à la place d'une adresse manquante", () => {
    expect(text({ address: null })).not.toMatch(/provisoire|null|undefined/i);
  });

  it("affiche les mentions légales dès qu'elles sont remplies", () => {
    const t = text({
      legalName: "Entreprise fictive",
      legalForm: "Entreprise individuelle",
      ninea: "NINEA-FICTIF",
      rccm: "RCCM-FICTIF",
    });
    expect(t).toContain("Entreprise fictive (Entreprise individuelle)");
    expect(t).toContain(
      "AXIS AUTO · Entreprise fictive · NINEA : NINEA-FICTIF · RCCM : RCCM-FICTIF",
    );
  });
});
