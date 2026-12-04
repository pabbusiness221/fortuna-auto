import { describe, expect, it } from "vitest";

import { parsePublicEnv } from "@/lib/env";

const valid = {
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
  NEXT_PUBLIC_APP_ENV: "development",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "cle-publique",
};

describe("parsePublicEnv", () => {
  it("accepte une configuration complète", () => {
    expect(parsePublicEnv(valid)).toEqual(valid);
  });

  it("applique l'environnement par défaut", () => {
    expect(parsePublicEnv({ ...valid, NEXT_PUBLIC_APP_ENV: undefined }).NEXT_PUBLIC_APP_ENV).toBe(
      "development",
    );
  });

  it("signale les variables manquantes sans révéler de valeur", () => {
    expect(() => parsePublicEnv({ ...valid, NEXT_PUBLIC_SUPABASE_ANON_KEY: "" })).toThrow(
      /NEXT_PUBLIC_SUPABASE_ANON_KEY/,
    );
  });

  it("refuse un environnement inconnu", () => {
    expect(() => parsePublicEnv({ ...valid, NEXT_PUBLIC_APP_ENV: "staging" })).toThrow(
      /NEXT_PUBLIC_APP_ENV/,
    );
  });
});
