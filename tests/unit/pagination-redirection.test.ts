import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { parseCatalogueSearch } from "@/features/catalogue/filters";
import { lastPageRedirect, outOfRangeCatalogueRedirect } from "@/features/catalogue/page-bounds";
import { catalogueSeo } from "@/features/seo/catalogue";
import { proxy } from "@/proxy";

// FA-230 : une page du catalogue au-delà de la dernière renvoie une vraie redirection 308.

/** Faux client Supabase : comptage des véhicules publiés, filtres enregistrés. */
const db = vi.hoisted(() => ({
  total: 0 as number | null,
  filters: [] as string[],
}));
vi.mock("@/lib/supabase/public", () => ({
  createSupabasePublicClient: () => {
    const query = {
      select: () => query,
      eq: (column: string, value: unknown) => (db.filters.push(`${column}=${value}`), query),
      gte: () => query,
      lte: () => query,
      then: (resolve: (r: unknown) => void) =>
        resolve(
          db.total === null
            ? { count: null, error: { message: "indisponible" } }
            : { count: db.total, error: null },
        ),
    };
    return { from: () => query };
  },
}));

beforeEach(() => {
  db.total = 0;
  db.filters = [];
});

const search = (query: Record<string, string>) => parseCatalogueSearch(query);

describe("dernière page du catalogue", () => {
  it("renvoie l'adresse de la dernière page, filtres conservés", () => {
    // 10 véhicules par page : 15 véhicules = 2 pages.
    expect(lastPageRedirect(search({ page: "5" }), 15)).toBe("/vehicules?page=2");
    expect(lastPageRedirect(search({ etat: "occasion", page: "3" }), 4)).toBe(
      "/vehicules?etat=occasion",
    );
    expect(lastPageRedirect(search({ page: "2" }), 0)).toBe("/vehicules");
  });

  it("ne redirige pas une page existante", () => {
    expect(lastPageRedirect(search({ page: "2" }), 15)).toBeNull();
    expect(lastPageRedirect(search({}), 0)).toBeNull();
  });
});

describe("décision du proxy", () => {
  const url = (path: string) => new URL(path, "https://fortuna-auto.sn");

  it("ne compte rien sans numéro de page, en page 1 ou hors du catalogue", async () => {
    const count = vi.fn(async () => 0);
    for (const path of [
      "/vehicules",
      "/vehicules?page=1",
      "/vehicules?etat=neuf",
      "/contact?page=4",
    ]) {
      expect(await outOfRangeCatalogueRedirect(url(path), count)).toBeNull();
    }
    expect(count).not.toHaveBeenCalled();
  });

  it("compte avec les filtres de l'adresse et redirige au-delà de la dernière page", async () => {
    const count = vi.fn(async () => 12);
    expect(await outOfRangeCatalogueRedirect(url("/vehicules?marque=toyota&page=7"), count)).toBe(
      "/vehicules?marque=toyota&page=2",
    );
    expect(count).toHaveBeenCalledWith(expect.objectContaining({ marque: "toyota", page: 7 }));
  });

  it("laisse passer une page existante ou une base injoignable", async () => {
    expect(await outOfRangeCatalogueRedirect(url("/vehicules?page=2"), async () => 12)).toBeNull();
    expect(
      await outOfRangeCatalogueRedirect(url("/vehicules?page=9"), async () => null),
    ).toBeNull();
  });
});

describe("proxy", () => {
  const request = (path: string) => new NextRequest(new URL(path, "https://fortuna-auto.sn"));

  it("répond 308 vers la dernière page, sans mise en cache", async () => {
    db.total = 14;
    const response = await proxy(request("/vehicules?etat=occasion&page=9"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://fortuna-auto.sn/vehicules?etat=occasion&page=2",
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(db.filters).toContain("condition=used");
  });

  it("au-delà de la seule page, renvoie au catalogue sans numéro", async () => {
    db.total = 3;
    const response = await proxy(request("/vehicules?page=2"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://fortuna-auto.sn/vehicules");
  });

  it("laisse passer une page existante, et toute page si la base ne répond pas", async () => {
    db.total = 25;
    expect((await proxy(request("/vehicules?page=3"))).headers.get("location")).toBeNull();
    db.total = null;
    expect((await proxy(request("/vehicules?page=40"))).headers.get("location")).toBeNull();
  });
});

describe("filet de sécurité : page rendue malgré tout", () => {
  it("n'est pas indexée au-delà de la dernière page", () => {
    expect(catalogueSeo(search({ page: "4" }), 12).indexable).toBe(false);
    expect(catalogueSeo(search({ etat: "neuf", page: "3" }), 5).indexable).toBe(false);
  });

  it("reste indexable dans les limites", () => {
    expect(catalogueSeo(search({ page: "2" }), 12).indexable).toBe(true);
    expect(catalogueSeo(search({ etat: "neuf", page: "1" }), 5).indexable).toBe(true);
    // Nombre inconnu : rien n'est retiré.
    expect(catalogueSeo(search({ page: "4" })).indexable).toBe(true);
  });
});
