import { describe, expect, it } from "vitest";

import {
  RESERVATION_STATUSES,
  customerCanCancel,
  isActiveReservation,
  isReservationStatus,
  nextStatuses,
  reservationStatusLabels,
  statusActionLabels,
} from "@/features/reservations/labels";
import {
  depositRemainingMinor,
  formatHours,
  looksAutomatedReservation,
} from "@/features/reservations/rules";
import {
  cancelReservationSchema,
  customerProfileSchema,
  requestCodeSchema,
  verifyCodeSchema,
} from "@/schemas/account";
import { MIN_FILL_MS } from "@/schemas/contact";
import {
  MANUAL_STATUSES,
  depositTierSchema,
  reservationListSchema,
  reservationRequestSchema,
  reservationSettingsSchema,
  staffReservationSchema,
  statusChangeSchema,
} from "@/schemas/reservation";

// Sprint 7 : réservations (FA-078 à FA-088, FA-186, FA-187) et espace client (EPIC 18).

const VEHICLE = "6f1c1f4e-0b1a-4c43-9a51-2f2a7e7e0001";
const request = {
  vehicleId: VEHICLE,
  firstName: " Awa ",
  lastName: "Ndiaye",
  phone: "77 123 45 67",
  email: " Awa@Exemple.SN ",
  comment: "",
  termsAccepted: true as const,
  website: "",
  elapsedMs: 8000,
  captchaToken: "",
};

describe("demande de réservation (FA-078)", () => {
  it("normalise le téléphone en E.164 et l'e-mail en minuscules", () => {
    const out = reservationRequestSchema.parse(request);
    expect(out).toMatchObject({
      firstName: "Awa",
      phone: "+221771234567",
      email: "awa@exemple.sn",
      comment: null,
    });
  });

  it("accepte une demande sans e-mail", () => {
    expect(reservationRequestSchema.parse({ ...request, email: "" }).email).toBeNull();
  });

  it("exige l'acceptation des conditions", () => {
    const res = reservationRequestSchema.safeParse({ ...request, termsAccepted: false });
    expect(res.success).toBe(false);
  });

  it("refuse un téléphone ou un e-mail invalide", () => {
    expect(reservationRequestSchema.safeParse({ ...request, phone: "12" }).success).toBe(false);
    expect(reservationRequestSchema.safeParse({ ...request, email: "pas-un-mail" }).success).toBe(
      false,
    );
    expect(reservationRequestSchema.safeParse({ ...request, vehicleId: "x" }).success).toBe(false);
  });

  it("repère les robots : champ piège ou envoi trop rapide (FA-188)", () => {
    expect(looksAutomatedReservation({ website: "", elapsedMs: MIN_FILL_MS })).toBe(false);
    expect(looksAutomatedReservation({ website: "spam", elapsedMs: 9000 })).toBe(true);
    expect(looksAutomatedReservation({ website: "", elapsedMs: MIN_FILL_MS - 1 })).toBe(true);
  });
});

describe("statuts et transitions (FA-083 à FA-085)", () => {
  it("a un libellé pour chaque statut", () => {
    for (const s of RESERVATION_STATUSES) expect(reservationStatusLabels[s]).toBeTruthy();
    expect(isReservationStatus("confirmed")).toBe(true);
    expect(isReservationStatus("unknown")).toBe(false);
  });

  it("ne propose jamais « En attente » ni « Expirée » comme action", () => {
    for (const s of RESERVATION_STATUSES) {
      for (const next of nextStatuses(s)) {
        expect(MANUAL_STATUSES as readonly string[]).toContain(next);
        expect(statusActionLabels[next]).toBeTruthy();
      }
    }
  });

  it("ne confirme qu'une réservation en attente de paiement", () => {
    const from = RESERVATION_STATUSES.filter((s) => nextStatuses(s).includes("confirmed"));
    expect(from).toEqual(["awaiting_payment"]);
  });

  it("traite refusée, annulée, expirée et terminée comme finales", () => {
    for (const s of ["refused", "cancelled", "expired", "completed"] as const) {
      expect(nextStatuses(s)).toEqual([]);
      expect(isActiveReservation(s)).toBe(false);
    }
    expect(isActiveReservation("confirmed")).toBe(true);
  });

  it("laisse le client annuler seulement avant confirmation", () => {
    expect(customerCanCancel("pending")).toBe(true);
    expect(customerCanCancel("awaiting_payment")).toBe(true);
    expect(customerCanCancel("confirmed")).toBe(false);
    expect(customerCanCancel("refused")).toBe(false);
  });

  it("exige un motif pour refuser ou annuler", () => {
    const base = { reservationId: VEHICLE, comment: "" };
    expect(statusChangeSchema.safeParse({ ...base, status: "refused" }).success).toBe(false);
    expect(statusChangeSchema.safeParse({ ...base, status: "cancelled" }).success).toBe(false);
    expect(statusChangeSchema.safeParse({ ...base, status: "under_review" }).success).toBe(true);
    expect(
      statusChangeSchema.safeParse({ ...base, status: "refused", comment: "Vendu ailleurs" })
        .success,
    ).toBe(true);
    expect(statusChangeSchema.safeParse({ ...base, status: "expired" }).success).toBe(false);
    expect(statusChangeSchema.safeParse({ ...base, status: "pending" }).success).toBe(false);
  });
});

describe("acompte et durées (FA-079, FA-080)", () => {
  it("calcule le reste dû sans jamais passer sous zéro", () => {
    expect(depositRemainingMinor(500_000, 200_000n)).toBe(300_000n);
    expect(depositRemainingMinor(500_000n, 600_000n)).toBe(0n);
  });

  it("affiche les durées en jours quand c'est rond", () => {
    expect(formatHours(72)).toBe("3 jours");
    expect(formatHours(24)).toBe("1 jour");
    expect(formatHours(5)).toBe("5 heures");
    expect(formatHours(1)).toBe("1 heure");
  });

  it("laisse les paramètres vides « non configurés »", () => {
    const out = reservationSettingsSchema.parse({
      depositXof: "",
      depositEur: "",
      validityHours: "",
      paymentDelayHours: " 48 ",
      cancellationTerms: "",
      refundTerms: "Selon contrat",
    });
    expect(out).toMatchObject({
      validityHours: null,
      paymentDelayHours: 48,
      cancellationTerms: null,
      refundTerms: "Selon contrat",
    });
  });

  it("refuse une durée hors bornes", () => {
    const base = {
      depositXof: "",
      depositEur: "",
      paymentDelayHours: "",
      cancellationTerms: "",
      refundTerms: "",
    };
    for (const v of ["0", "8761", "2.5", "abc"]) {
      expect(reservationSettingsSchema.safeParse({ ...base, validityHours: v }).success).toBe(
        false,
      );
    }
  });

  it("valide un palier d'acompte", () => {
    expect(
      depositTierSchema.safeParse({ currency: "XOF", minPrice: "0", deposit: "500000" }).success,
    ).toBe(true);
    expect(
      depositTierSchema.safeParse({ currency: "USD", minPrice: "0", deposit: "1" }).success,
    ).toBe(false);
    expect(
      depositTierSchema.safeParse({ currency: "EUR", minPrice: "", deposit: "1" }).success,
    ).toBe(false);
  });
});

describe("réservation saisie par l'équipe et liste", () => {
  it("normalise les références client et véhicule", () => {
    const out = staffReservationSchema.parse({
      customerReference: " cli-2026-00001 ",
      vehicleReference: "veh-2026-00042",
      comment: "",
    });
    expect(out).toEqual({
      customerReference: "CLI-2026-00001",
      vehicleReference: "VEH-2026-00042",
      comment: null,
    });
    expect(
      staffReservationSchema.safeParse({
        customerReference: "CLI-1",
        vehicleReference: "VEH-2026-00042",
        comment: "",
      }).success,
    ).toBe(false);
  });

  it("ignore les filtres de liste invalides", () => {
    expect(reservationListSchema.parse({ statut: "bogus", q: "x';--", page: "-2" })).toEqual({
      statut: undefined,
      q: undefined,
      page: 1,
    });
    expect(reservationListSchema.parse({ statut: "confirmed", q: "veh-2026", page: "3" })).toEqual({
      statut: "confirmed",
      q: "VEH-2026",
      page: 3,
    });
  });
});

describe("espace client (FA-195, FA-199, FA-201)", () => {
  it("normalise l'e-mail de connexion", () => {
    expect(requestCodeSchema.parse({ email: " Awa@Exemple.SN ", fullName: "" })).toEqual({
      email: "awa@exemple.sn",
      fullName: null,
    });
    expect(requestCodeSchema.safeParse({ email: "awa", fullName: "" }).success).toBe(false);
  });

  it("n'accepte qu'un code numérique de 6 à 10 chiffres", () => {
    const base = { email: "awa@exemple.sn" };
    expect(verifyCodeSchema.safeParse({ ...base, token: "123456" }).success).toBe(true);
    expect(verifyCodeSchema.safeParse({ ...base, token: "12345" }).success).toBe(false);
    expect(verifyCodeSchema.safeParse({ ...base, token: "12a456" }).success).toBe(false);
  });

  it("normalise le profil client", () => {
    const out = customerProfileSchema.parse({
      firstName: "Awa",
      lastName: "Ndiaye",
      phone: "78 181 30 43",
      address: "",
      city: " Dakar ",
    });
    expect(out).toMatchObject({ phone: "+221781813043", address: null, city: "Dakar" });
  });

  it("valide une annulation par le client", () => {
    expect(cancelReservationSchema.safeParse({ reservationId: VEHICLE, reason: "" }).success).toBe(
      true,
    );
    expect(cancelReservationSchema.safeParse({ reservationId: "x", reason: "" }).success).toBe(
      false,
    );
  });
});
