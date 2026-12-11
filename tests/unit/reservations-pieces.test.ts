import { describe, expect, it } from "vitest";

import { navFor } from "@/features/auth/navigation";
import {
  deadlineFromDay,
  isOpenPartReservation,
  partReservationTotalMinor,
} from "@/features/parts/reservation-labels";
import {
  confirmPartReservationSchema,
  partReservationRequestSchema,
  partReservationStatusSchema,
} from "@/schemas/part-reservation";

// Réservation en ligne des pièces détachées (FA-256).
const valid = {
  partId: "5f0c6f7e-1b2a-4c3d-8e9f-0a1b2c3d4e5f",
  quantity: 2,
  fulfilment: "pickup" as const,
  deliveryAddress: "",
  deliveryCity: "",
  firstName: "Awa",
  lastName: "Diop",
  phone: "77 000 00 99",
  email: "",
  comment: "",
  termsAccepted: true as const,
  website: "",
  elapsedMs: 5000,
  captchaToken: "",
};

describe("formulaire de réservation de pièce (FA-256)", () => {
  it("accepte un retrait sans adresse et normalise le téléphone", () => {
    const parsed = partReservationRequestSchema.parse(valid);
    expect(parsed.phone).toBe("+221770000099");
    expect(parsed.deliveryAddress).toBeNull();
    expect(parsed.email).toBeNull();
  });

  it("exige l'adresse et la ville pour une livraison", () => {
    const res = partReservationRequestSchema.safeParse({ ...valid, fulfilment: "delivery" });
    expect(res.success).toBe(false);
    expect(res.error?.issues.map((i) => i.path[0])).toEqual(["deliveryAddress", "deliveryCity"]);
    const ok = partReservationRequestSchema.parse({
      ...valid,
      fulfilment: "delivery",
      deliveryAddress: "Rue 10, Médina",
      deliveryCity: "Dakar",
    });
    expect(ok.deliveryCity).toBe("Dakar");
  });

  it("n'envoie pas l'adresse saisie si le client choisit finalement le retrait", () => {
    const parsed = partReservationRequestSchema.parse({
      ...valid,
      deliveryAddress: "Rue 10, Médina",
      deliveryCity: "Dakar",
    });
    expect(parsed.deliveryAddress).toBeNull();
    expect(parsed.deliveryCity).toBeNull();
  });

  it("limite la quantité et exige les conditions", () => {
    expect(partReservationRequestSchema.safeParse({ ...valid, quantity: 11 }).success).toBe(false);
    expect(partReservationRequestSchema.safeParse({ ...valid, quantity: 0 }).success).toBe(false);
    expect(partReservationRequestSchema.parse({ ...valid, quantity: "3" }).quantity).toBe(3);
    expect(partReservationRequestSchema.safeParse({ ...valid, termsAccepted: false }).success).toBe(
      false,
    );
  });
});

describe("traitement par l'équipe (FA-256)", () => {
  it("la date limite est la fin de la journée choisie, à Dakar", () => {
    expect(deadlineFromDay("2026-12-15")).toBe("2026-12-15T23:59:59.000Z");
    expect(deadlineFromDay("2026-02-30")).toBeNull();
    expect(deadlineFromDay("15/12/2026")).toBeNull();
    expect(
      confirmPartReservationSchema.safeParse({
        reservationId: valid.partId,
        unitPrice: "25 000",
        deliveryFee: "",
        deadlineDay: "",
      }).success,
    ).toBe(false);
  });

  it("l'annulation exige un motif, pas la remise", () => {
    const base = { reservationId: valid.partId, reason: "" };
    expect(partReservationStatusSchema.safeParse({ ...base, status: "cancelled" }).success).toBe(
      false,
    );
    expect(partReservationStatusSchema.safeParse({ ...base, status: "fulfilled" }).success).toBe(
      true,
    );
    expect(partReservationStatusSchema.safeParse({ ...base, status: "expired" }).success).toBe(
      false,
    );
  });

  it("total : prix × quantité plus livraison ; inconnu sans prix", () => {
    expect(
      partReservationTotalMinor({ unit_price_minor: 25000, quantity: 2, delivery_fee_minor: 2000 }),
    ).toBe(52000n);
    expect(
      partReservationTotalMinor({ unit_price_minor: 25000, quantity: 2, delivery_fee_minor: null }),
    ).toBe(50000n);
    expect(
      partReservationTotalMinor({ unit_price_minor: null, quantity: 2, delivery_fee_minor: 0 }),
    ).toBeNull();
    expect(isOpenPartReservation("confirmed")).toBe(true);
    expect(isOpenPartReservation("fulfilled")).toBe(false);
  });

  it("le menu propose les réservations de pièces aux rôles « Réservations »", () => {
    const has = (role: Parameters<typeof navFor>[0]) =>
      navFor(role).some((i) => i.href === "/admin/reservations-pieces");
    expect(has("sales")).toBe(true);
    expect(has("accountant")).toBe(true);
    expect(has("customer")).toBe(false);
  });
});
