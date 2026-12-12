import { describe, expect, it } from "vitest";

import { activePartFilterCount, partQueryPlan } from "@/features/parts/catalogue-filters";
import { partCatalogueHref, partCatalogueRedirect } from "@/features/parts/catalogue-href";
import { partCatalogueSearchSchema } from "@/schemas/spare-part";

// FA-278 : recherche et filtres du catalogue public des pièces, comme pour les véhicules.
const parse = (params: Record<string, unknown>) => partCatalogueSearchSchema.parse(params);

describe("lecture des filtres de l'adresse (FA-278)", () => {
  it("garde les valeurs valides", () => {
    expect(
      parse({
        q: " filtre ",
        etat: "occasion",
        disponibilite: "en-stock",
        prixMin: "5 000",
        prixMax: "20000",
        devise: "EUR",
        tri: "prix-croissant",
      }),
    ).toMatchObject({
      q: "filtre",
      etat: "occasion",
      disponibilite: "en-stock",
      prixMin: "5000",
      prixMax: "20000",
      devise: "EUR",
      tri: "prix-croissant",
      page: 1,
    });
  });

  it("ignore les valeurs invalides ou vides, sans erreur", () => {
    expect(
      parse({
        etat: "neuf",
        disponibilite: "",
        prixMin: "-5",
        prixMax: "12,5",
        devise: "USD",
        tri: "<script>",
      }),
    ).toEqual({
      q: undefined,
      categorie: undefined,
      marque: undefined,
      etat: undefined,
      disponibilite: undefined,
      prixMin: undefined,
      prixMax: undefined,
      devise: undefined,
      tri: undefined,
      page: 1,
    });
  });
});

describe("conditions de la recherche (FA-278)", () => {
  it("sans filtre : aucune condition, les plus récentes d'abord", () => {
    expect(partQueryPlan(parse({}))).toEqual({
      conditions: [],
      order: [
        { column: "published_at", ascending: false },
        { column: "id", ascending: true },
      ],
    });
  });

  it("catégorie, marque, état et disponibilité sur les colonnes de la vue publique", () => {
    const plan = partQueryPlan(
      parse({
        categorie: "freinage",
        marque: "toyota",
        etat: "neuve",
        disponibilite: "sur-commande",
      }),
    );
    expect(plan.conditions).toEqual([
      { op: "eq", column: "category_slug", value: "freinage" },
      { op: "eq", column: "compatible_brand_slug", value: "toyota" },
      { op: "eq", column: "condition", value: "new" },
      { op: "eq", column: "availability", value: "on_order" },
    ]);
  });

  it("prix dans une seule devise, bornes remises dans l'ordre", () => {
    expect(partQueryPlan(parse({ prixMin: "30000", prixMax: "10000" })).conditions).toEqual([
      { op: "eq", column: "currency_code", value: "XOF" },
      { op: "gte", column: "price_minor", value: "10000" },
      { op: "lte", column: "price_minor", value: "30000" },
    ]);
    // Euros : montant saisi en euros, comparé en centimes.
    expect(partQueryPlan(parse({ prixMax: "150", devise: "EUR" })).conditions).toEqual([
      { op: "eq", column: "currency_code", value: "EUR" },
      { op: "lte", column: "price_minor", value: "15000" },
    ]);
  });

  it("tris : prix sur demande en dernier, ordre toujours total", () => {
    expect(partQueryPlan(parse({ tri: "prix-croissant" })).order).toEqual([
      { column: "price_minor", ascending: true, nullsFirst: false },
      { column: "id", ascending: true },
    ]);
    expect(partQueryPlan(parse({ tri: "prix-decroissant" })).order[0]).toEqual({
      column: "price_minor",
      ascending: false,
      nullsFirst: false,
    });
    expect(partQueryPlan(parse({ tri: "nom" })).order[0]).toEqual({
      column: "name",
      ascending: true,
    });
  });
});

describe("adresse et compteur des filtres (FA-278)", () => {
  it("adresse stable, filtres vides omis, relue à l'identique", () => {
    const search = parse({
      q: "plaquettes",
      marque: "toyota",
      etat: "neuve",
      disponibilite: "en-stock",
      prixMax: "20000",
      tri: "nom",
      page: "2",
    });
    const href = partCatalogueHref(search, "");
    expect(href).toBe(
      "/pieces-detachees?q=plaquettes&marque=toyota&etat=neuve&disponibilite=en-stock&prixMax=20000&tri=nom&page=2",
    );
    const reread = parse(Object.fromEntries(new URL(href, "https://x.test").searchParams));
    expect(reread).toEqual(search);
  });

  it("compte les filtres actifs : le prix pour un, le tri non", () => {
    expect(activePartFilterCount(parse({}))).toBe(0);
    expect(activePartFilterCount(parse({ tri: "nom", page: "3" }))).toBe(0);
    expect(
      activePartFilterCount(
        parse({ q: "filtre", categorie: "filtration", prixMin: "1000", prixMax: "5000" }),
      ),
    ).toBe(3);
  });
});

describe("adresse canonique de la recherche (FA-278)", () => {
  const redirect = (path: string) => partCatalogueRedirect(new URL(path, "https://x.test"));

  it("retire les champs vides envoyés par le formulaire", () => {
    expect(
      redirect(
        "/pieces-detachees?q=&categorie=&marque=&etat=occasion&disponibilite=&prixMin=&prixMax=&devise=&tri=nom",
      ),
    ).toBe("/pieces-detachees?etat=occasion&tri=nom");
    expect(redirect("/pieces-detachees?q=&categorie=")).toBe("/pieces-detachees");
  });

  it("nettoie les valeurs : espaces, valeur invalide, page 1, ordre des paramètres", () => {
    expect(redirect("/pieces-detachees?q=+filtre+&prixMin=5+000")).toBe(
      "/pieces-detachees?q=filtre&prixMin=5000",
    );
    expect(redirect("/pieces-detachees?etat=neuf&page=1")).toBe("/pieces-detachees");
    expect(redirect("/pieces-detachees?tri=nom&etat=neuve")).toBe(
      "/pieces-detachees?etat=neuve&tri=nom",
    );
  });

  it("adresse déjà canonique, autre page ou sans paramètre : aucune redirection", () => {
    expect(redirect("/pieces-detachees")).toBeNull();
    expect(redirect("/pieces-detachees?q=plaquettes+avant&etat=neuve&page=2")).toBeNull();
    expect(redirect("/pieces-detachees?q=%C3%A9trier")).toBeNull();
    expect(redirect("/pieces-detachees/filtre-pce-2026-00001?x=1")).toBeNull();
    expect(redirect("/vehicules?q=")).toBeNull();
  });

  it("la cible est canonique : jamais deux redirections de suite", () => {
    const target = redirect("/pieces-detachees?devise=&tri=prix-croissant&q=%20joint%20&page=01")!;
    expect(redirect(target)).toBeNull();
  });
});
