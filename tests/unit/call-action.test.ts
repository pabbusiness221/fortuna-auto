import { redirect } from "next/navigation";
import { describe, expect, it } from "vitest";

import { CONNECTION_LOST_ERROR, callAction } from "@/lib/call-action";

// FA-260 (audit BUG-003) : appel d'une Server Action protégé contre les coupures réseau.
describe("callAction", () => {
  it("renvoie le résultat de l'action, succès comme erreur métier", async () => {
    await expect(callAction(async () => ({ ok: true as const }))).resolves.toEqual({ ok: true });
    await expect(
      callAction(async () => ({ ok: false as const, error: "Refusé" })),
    ).resolves.toEqual({ ok: false, error: "Refusé" });
    await expect(callAction(async () => undefined)).resolves.toBeUndefined();
  });

  it("transforme une coupure réseau en erreur affichable, sans la propager", async () => {
    const res = await callAction(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(res).toEqual({ ok: false, error: CONNECTION_LOST_ERROR });
  });

  it("laisse passer les redirections de Next.js", async () => {
    await expect(
      callAction(async () => {
        redirect("/compte");
      }),
    ).rejects.toMatchObject({ digest: expect.stringMatching(/^NEXT_REDIRECT/) });
  });
});
