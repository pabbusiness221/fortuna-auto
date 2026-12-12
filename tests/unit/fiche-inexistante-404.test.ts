import { readdirSync } from "node:fs";
import { join } from "node:path";

import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  detailPageFor,
  guideSlugs,
  isMissingDetailPage,
  type DetailExists,
} from "@/features/seo/missing-pages";
import { proxy } from "@/proxy";

// FA-275 (audit BUG-014) : une fiche inexistante répond 404 dès la première visite. Le proxy le
// décide avant le rendu ; la page, rendue en streaming, aurait déjà envoyé un statut 200.

/** Faux client Supabase : nombre de lignes par table, requêtes enregistrées. */
const db = vi.hoisted(() => ({
  counts: {} as Record<string, number | null>,
  calls: [] as string[],
}));
vi.mock("@/lib/supabase/public", () => ({
  createSupabasePublicClient: () => ({
    from: (table: string) => {
      let filter = "";
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => ((filter = `${column}=${value}`), query),
        then: (resolve: (r: unknown) => void) => {
          db.calls.push(`${table} ${filter}`);
          const count = db.counts[table];
          resolve(
            count === null
              ? { count: null, error: { message: "indisponible" } }
              : { count: count ?? 0, error: null },
          );
        },
      };
      return query;
    },
  }),
}));

beforeEach(() => {
  db.counts = {};
  db.calls = [];
});

const GUIDES = ["importer-une-voiture-au-senegal"];
const page = (pathname: string, headers: Record<string, string> = {}, method = "GET") => ({
  method,
  headers: new Headers(headers),
  nextUrl: { pathname },
});

describe("fiche visée par une adresse (FA-275)", () => {
  it("reconnaît les fiches publiques et leur référence", () => {
    expect(detailPageFor("/vehicules/toyota-hilux-2022-veh-2026-00001")).toEqual({
      kind: "vehicle",
      reference: "VEH-2026-00001",
    });
    expect(detailPageFor("/reservation/toyota-hilux-2022-veh-2026-00001")).toEqual({
      kind: "vehicle",
      reference: "VEH-2026-00001",
    });
    expect(detailPageFor("/pieces-detachees/filtre-pce-2026-00001")).toEqual({
      kind: "part",
      reference: "PCE-2026-00001",
    });
    expect(detailPageFor("/pieces-detachees/filtre-pce-2026-00001/reserver")).toEqual({
      kind: "part",
      reference: "PCE-2026-00001",
    });
    expect(detailPageFor("/marques/toyota")).toEqual({ kind: "brand", slug: "toyota" });
    expect(detailPageFor("/guides/mon-guide")).toEqual({ kind: "guide", slug: "mon-guide" });
    expect(detailPageFor("/vehicules/sans-reference")).toEqual({
      kind: "vehicle",
      reference: null,
    });
  });

  it("ignore les autres adresses, dont les listes et les fichiers des fiches", () => {
    for (const path of [
      "/",
      "/vehicules",
      "/marques",
      "/guides",
      "/pieces-detachees",
      "/vehicules/documents/0b6f6c1e",
      "/guides/mon-guide/opengraph-image",
      "/pieces-detachees/filtre-pce-2026-00001/autre",
      "/admin/vehicules/0b6f6c1e",
      "/compte/reservations/0b6f6c1e",
      "/marques/%E0%A4%A",
    ]) {
      expect(detailPageFor(path), path).toBeNull();
    }
  });
});

describe("décision du proxy (FA-275)", () => {
  const exists = (value: boolean | null) => vi.fn<DetailExists>(async () => value);

  it("404 pour une fiche absente de la base", async () => {
    for (const path of [
      "/vehicules/x-veh-2026-99999",
      "/reservation/x-veh-2026-99999",
      "/pieces-detachees/x-pce-2026-99999",
      "/pieces-detachees/x-pce-2026-99999/reserver",
      "/marques/inconnue",
    ]) {
      expect(await isMissingDetailPage(page(path), exists(false), GUIDES), path).toBe(true);
    }
  });

  it("aucune 404 pour une fiche qui existe", async () => {
    expect(
      await isMissingDetailPage(page("/vehicules/x-veh-2026-00001"), exists(true), GUIDES),
    ).toBe(false);
    expect(
      await isMissingDetailPage(
        page("/guides/importer-une-voiture-au-senegal"),
        exists(false),
        GUIDES,
      ),
    ).toBe(false);
  });

  it("base indisponible : la page s'affiche comme avant, jamais de 404 par erreur", async () => {
    expect(
      await isMissingDetailPage(page("/vehicules/x-veh-2026-00001"), exists(null), GUIDES),
    ).toBe(false);
  });

  it("adresse sans référence valable : 404 sans requête", async () => {
    const check = exists(true);
    expect(await isMissingDetailPage(page("/vehicules/mauvaise-adresse"), check, GUIDES)).toBe(
      true,
    );
    expect(await isMissingDetailPage(page("/pieces-detachees/mauvaise"), check, GUIDES)).toBe(true);
    expect(check).not.toHaveBeenCalled();
  });

  it("guides : 404 pour un nom inconnu, rien si la liste n'a pas été fixée au build", async () => {
    const check = exists(true);
    expect(await isMissingDetailPage(page("/guides/inconnu"), check, GUIDES)).toBe(true);
    expect(await isMissingDetailPage(page("/guides/inconnu"), check, null)).toBe(false);
    expect(check).not.toHaveBeenCalled();
  });

  it("navigation interne et autres méthodes : aucun contrôle, aucune requête", async () => {
    const check = exists(false);
    const path = "/vehicules/x-veh-2026-99999";
    expect(await isMissingDetailPage(page(path, { rsc: "1" }), check, GUIDES)).toBe(false);
    expect(
      await isMissingDetailPage(page(path, { "next-router-prefetch": "1" }), check, GUIDES),
    ).toBe(false);
    expect(await isMissingDetailPage(page(path, {}, "POST"), check, GUIDES)).toBe(false);
    expect(check).not.toHaveBeenCalled();
    expect(await isMissingDetailPage(page(path, {}, "HEAD"), check, GUIDES)).toBe(true);
  });

  it("la liste des guides fixée au build est celle des fichiers du dépôt", () => {
    const files = readdirSync(join(process.cwd(), "content", "guides"))
      .filter((f) => f.endsWith(".md"))
      .map((f) => f.slice(0, -3));
    expect(guideSlugs(files.join(","))).toEqual(files);
    expect(guideSlugs(undefined)).toBeNull();
    expect(guideSlugs("")).toEqual([]);
  });
});

describe("proxy : réponse pour une fiche (FA-275)", () => {
  const request = (path: string, headers: Record<string, string> = {}) =>
    new NextRequest(new URL(path, "https://fortuna-auto.sn"), { headers });
  const rewrite = (response: Response) => response.headers.get("x-middleware-rewrite");

  it("fiche absente : réécrite vers la page introuvable prérendue (404)", async () => {
    db.counts = { vehicles_public: 0 };
    const response = await proxy(request("/vehicules/disparu-veh-2026-99999"));
    expect(rewrite(response)).toBe("https://fortuna-auto.sn/page-introuvable");
    expect(db.calls).toEqual(["vehicles_public reference=VEH-2026-99999"]);
  });

  it("vérifie la bonne vue pour chaque type de fiche", async () => {
    await proxy(request("/pieces-detachees/filtre-pce-2026-00001/reserver"));
    await proxy(request("/marques/toyota"));
    expect(db.calls).toEqual(["spare_parts_public reference=PCE-2026-00001", "brands slug=toyota"]);
  });

  it("fiche existante ou base indisponible : la page est rendue normalement", async () => {
    db.counts = { vehicles_public: 1, brands: null };
    expect(rewrite(await proxy(request("/vehicules/hilux-veh-2026-00001")))).toBeNull();
    expect(rewrite(await proxy(request("/marques/toyota")))).toBeNull();
  });

  it("autres pages et navigation interne : aucune requête", async () => {
    await proxy(request("/"));
    await proxy(request("/vehicules"));
    await proxy(request("/contact"));
    await proxy(request("/vehicules/disparu-veh-2026-99999", { rsc: "1" }));
    expect(db.calls).toEqual([]);
  });
});
