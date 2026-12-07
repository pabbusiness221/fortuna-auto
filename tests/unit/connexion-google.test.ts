import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GET as callback } from "@/app/auth/callback/route";
import { GET as start } from "@/app/auth/google/route";
import { googleOutcomeMessage, googleStartPath } from "@/features/auth/google";

// FA-245 : connexion de l'espace client avec Google. Le retour ouvre la session d'un client et
// rattache ses dossiers ; le personnel et les comptes désactivés sont refusés.

type Profile = { role: string; is_active: boolean } | null;

const state = vi.hoisted(() => ({
  oauth: { url: "https://projet.supabase.co/auth/v1/authorize?provider=google" as string | null },
  oauthError: null as { message: string } | null,
  oauthOptions: null as Record<string, unknown> | null,
  exchangeError: null as { message: string } | null,
  profile: { role: "customer", is_active: true } as Profile,
  calls: [] as string[],
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      signInWithOAuth: async ({ options }: { options: Record<string, unknown> }) => {
        state.oauthOptions = options;
        return { data: { url: state.oauth.url }, error: state.oauthError };
      },
      exchangeCodeForSession: async (code: string) => {
        state.calls.push(`exchange:${code}`);
        return state.exchangeError
          ? { data: { user: null }, error: state.exchangeError }
          : { data: { user: { id: "u-1" } }, error: null };
      },
      signOut: async ({ scope }: { scope: string }) => {
        state.calls.push(`signOut:${scope}`);
        return { error: null };
      },
    },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: state.profile, error: null }) }),
      }),
    }),
    rpc: async (fn: string) => {
      state.calls.push(`rpc:${fn}`);
      return { data: 0, error: null };
    },
  }),
}));

const SITE = "https://fortuna-auto.vercel.app";
const get = (path: string) => new NextRequest(new URL(path, SITE));
const location = (res: Response) => res.headers.get("location");

beforeEach(() => {
  state.oauth.url = "https://projet.supabase.co/auth/v1/authorize?provider=google";
  state.oauthError = null;
  state.oauthOptions = null;
  state.exchangeError = null;
  state.profile = { role: "customer", is_active: true };
  state.calls = [];
});

describe("départ vers Google", () => {
  it("renvoie vers Google avec un retour sur la même origine", async () => {
    const res = await start(get("/auth/google?suivant=/compte/reservations"));
    expect(location(res)).toBe(state.oauth.url);
    expect(state.oauthOptions?.redirectTo).toBe(
      `${SITE}/auth/callback?suivant=%2Fcompte%2Freservations`,
    );
  });

  it("n'accepte qu'un chemin interne comme destination", async () => {
    await start(get("/auth/google?suivant=https://pirate.example"));
    expect(state.oauthOptions?.redirectTo).toBe(`${SITE}/auth/callback?suivant=%2Fcompte`);
  });

  it("explique l'indisponibilité si Supabase refuse (fournisseur non activé)", async () => {
    state.oauthError = { message: "provider is not enabled" };
    state.oauth.url = null;
    const res = await start(get("/auth/google"));
    expect(location(res)).toBe(`${SITE}/inscription?google=indisponible`);
  });
});

describe("retour de Google", () => {
  it("ouvre la session d'un client, rattache ses dossiers et suit la destination", async () => {
    const res = await callback(get("/auth/callback?code=abc&suivant=/compte/courtage"));
    expect(state.calls).toEqual(["exchange:abc", "rpc:claim_customer_records"]);
    expect(location(res)).toBe(`${SITE}/compte/courtage`);
  });

  it("refuse un compte du personnel et le renvoie vers la connexion par mot de passe", async () => {
    state.profile = { role: "super_admin", is_active: true };
    const res = await callback(get("/auth/callback?code=abc"));
    expect(state.calls).toEqual(["exchange:abc", "signOut:local"]);
    expect(location(res)).toBe(`${SITE}/connexion?google=personnel`);
  });

  it("refuse un compte désactivé sans rattacher de dossier", async () => {
    state.profile = { role: "customer", is_active: false };
    const res = await callback(get("/auth/callback?code=abc&suivant=/compte/profil"));
    expect(state.calls).toEqual(["exchange:abc", "signOut:local"]);
    expect(location(res)).toBe(`${SITE}/inscription?google=desactive&suivant=%2Fcompte%2Fprofil`);
  });

  it("signale l'annulation par le client sur l'écran de Google", async () => {
    const res = await callback(get("/auth/callback?error=access_denied"));
    expect(state.calls).toEqual([]);
    expect(location(res)).toBe(`${SITE}/inscription?google=annule`);
  });

  it("signale un code invalide ou expiré", async () => {
    state.exchangeError = { message: "invalid flow state" };
    const res = await callback(get("/auth/callback?code=perime"));
    expect(location(res)).toBe(`${SITE}/inscription?google=erreur`);
  });

  it("ignore une destination externe au retour", async () => {
    const res = await callback(get("/auth/callback?code=abc&suivant=//pirate.example"));
    expect(location(res)).toBe(`${SITE}/compte`);
  });
});

describe("aides d'affichage", () => {
  it("ne montre un message que pour une issue connue", () => {
    expect(googleOutcomeMessage("personnel")).toMatch(/mot de passe/);
    expect(googleOutcomeMessage("toString")).toBeNull();
    expect(googleOutcomeMessage(undefined)).toBeNull();
  });

  it("construit le lien de départ avec une destination interne seulement", () => {
    expect(googleStartPath("/compte/profil")).toBe("/auth/google?suivant=%2Fcompte%2Fprofil");
    expect(googleStartPath("https://pirate.example")).toBe("/auth/google");
    expect(googleStartPath()).toBe("/auth/google");
  });
});
