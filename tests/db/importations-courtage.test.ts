import type { PGlite, Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { loadFixtures, type Fixtures } from "./fixtures";
import { as, createTestDb, failure } from "./harness";

// Sprint 8 : courtage (FA-089 à FA-095, FA-140), importation (FA-096 à FA-106, FA-139,
// FA-189, FA-190) et suivi client (FA-200, FA-202).
let db: PGlite;
let f: Fixtures;
let hilux: string;

beforeAll(async () => {
  db = await createTestDb();
  f = await loadFixtures(db);
  hilux = (
    await db.query<{ id: string }>(
      "select id from public.vehicles where version = 'Double cabine 2.8 D-4D'",
    )
  ).rows[0]!.id;
});

afterAll(async () => {
  await db.close();
});

const KEY = "b".repeat(64);
const CRITERIA = {
  brand: "Toyota",
  model: "RAV4",
  year_min: "2019",
  year_max: "2022",
  budget_minor: "15000000",
  budget_currency: "XOF",
  condition: "used",
  fuel: "hybrid",
  transmission: "automatic",
  origin_country: "be",
  comments: "Couleur claire",
};

async function switchTo(
  tx: Transaction,
  actor: "anon" | "postgres" | { userId: string },
): Promise<void> {
  await tx.exec("reset role");
  if (actor === "postgres") return;
  const sub = typeof actor === "object" ? actor.userId : "";
  await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [sub]);
  await tx.exec(`set local role ${typeof actor === "object" ? "authenticated" : actor}`);
}

const user = (userId: string) => ({ role: "authenticated" as const, userId });

async function submit(tx: Transaction, criteria: Record<string, unknown> = CRITERIA) {
  const { rows } = await tx.query<{ reference: string }>(
    "select public.submit_brokerage_request($1, $2, $3, $4, $5, $6) as reference",
    ["Fatou", "Sow", "+221775556677", "fatou@exemple.sn", JSON.stringify(criteria), KEY],
  );
  return rows[0]!.reference;
}

/** Demande créée par le Commercial pour le client A ; renvoie son identifiant. */
async function staffRequest(tx: Transaction, criteria: Record<string, unknown> = CRITERIA) {
  const { rows } = await tx.query<{ id: string }>(
    "select public.create_brokerage_request($1, $2) as id",
    [f.customerA, JSON.stringify(criteria)],
  );
  return rows[0]!.id;
}

async function requestRow(tx: Transaction, id: string) {
  const { rows } = await tx.query<{
    status: string;
    converted_import_id: string | null;
    converted_reservation_id: string | null;
    assigned_to: string | null;
  }>(
    "select status, converted_import_id, converted_reservation_id, assigned_to from public.brokerage_requests where id = $1",
    [id],
  );
  return rows[0]!;
}

async function addProposal(tx: Transaction, requestId: string, price = 14_000_000) {
  const { rows } = await tx.query<{ id: string }>(
    "select public.add_brokerage_proposal($1, $2, $3, 'XOF') as id",
    [requestId, "RAV4 hybride 2021, 60 000 km", price],
  );
  return rows[0]!.id;
}

describe("demande de courtage depuis le site (FA-089, FA-090, FA-140)", () => {
  it("crée la fiche, la demande, l'historique et les e-mails", async () => {
    await as(db, { role: "anon" }, async (tx) => {
      const reference = await submit(tx);
      expect(reference).toMatch(/^CRT-\d{4}-\d{5}$/);
      expect(await failure(tx, "select id from public.brokerage_requests")).toMatch(
        /permission denied/,
      );

      await switchTo(tx, "postgres");
      const { rows } = await tx.query<{
        id: string;
        status: string;
        desired_origin_country: string;
        budget_minor: string | number;
        first_name: string;
        source: string;
      }>(
        `select b.id, b.status, b.desired_origin_country, b.budget_minor, c.first_name, c.source
           from public.brokerage_requests b join public.customers c on c.id = b.customer_id
          where b.reference = $1`,
        [reference],
      );
      expect(rows[0]).toMatchObject({
        status: "new",
        desired_origin_country: "BE",
        first_name: "Fatou",
        source: "web_form",
      });
      expect(Number(rows[0]!.budget_minor)).toBe(15_000_000);
      const history = await tx.query(
        "select 1 from public.brokerage_status_history where request_id = $1",
        [rows[0]!.id],
      );
      expect(history.rows).toHaveLength(1);
      const mails = await tx.query<{ recipient: string | null }>(
        "select recipient from private.email_outbox where template = 'brokerage_received' and payload ->> 'reference' = $1",
        [reference],
      );
      expect(mails.rows.map((m) => m.recipient).sort()).toEqual(["fatou@exemple.sn", null]);
    });
  });

  it("refuse une demande vide ou mal formée", async () => {
    await as(db, { role: "anon" }, async (tx) => {
      const bad = async (criteria: Record<string, unknown>) => {
        await tx.exec("savepoint s");
        try {
          await submit(tx, criteria);
          return null;
        } catch (error) {
          return (error as Error).message;
        } finally {
          await tx.exec("rollback to savepoint s");
        }
      };
      expect(await bad({ model: "RAV4" })).toMatch(/marque/);
      expect(await bad({ brand: "Kia", budget_minor: "1000" })).toMatch(/budget et sa devise/);
      expect(await bad({ brand: "Kia", fuel: "steam" })).toMatch(/Carburant invalide/);
      expect(await bad({ brand: "Kia", year_min: "20" })).toMatch(/Année invalide/);
      expect(await bad({ brand: "Kia", budget_minor: "100", budget_currency: "ZZZ" })).toMatch(
        /Devise invalide/,
      );
      expect(await bad({ comments: "Un SUV 7 places" })).toBeNull();
      expect(await bad({ brand: "Kia", kind: "location" })).toMatch(/Type de demande invalide/);
    });
  });

  it("distingue la demande d'importation de la recherche (FA-246)", async () => {
    await as(db, { role: "anon" }, async (tx) => {
      const imported = await submit(tx, { ...CRITERIA, kind: "import" });
      const search = await submit(tx, CRITERIA);

      await switchTo(tx, "postgres");
      const { rows } = await tx.query<{ reference: string; kind: string }>(
        "select reference, kind from public.brokerage_requests where reference = any ($1)",
        [[imported, search]],
      );
      const kindOf = Object.fromEntries(rows.map((r) => [r.reference, r.kind]));
      expect(kindOf).toEqual({ [imported]: "import", [search]: "search" });

      const mails = await tx.query<{ kind: string }>(
        "select payload ->> 'kind' as kind from private.email_outbox where template = 'brokerage_received' and payload ->> 'reference' = $1",
        [imported],
      );
      expect(mails.rows.map((m) => m.kind)).toEqual(["import", "import"]);
    });
  });
});

describe("gestion du courtage par l'équipe (FA-091 à FA-094)", () => {
  it("n'autorise aucune écriture directe sur les demandes et propositions", async () => {
    await as(db, user(f.users.sales), async (tx) => {
      expect(
        await failure(
          tx,
          "insert into public.brokerage_requests (customer_id, brand) values ($1, 'Kia')",
          [f.customerA],
        ),
      ).toMatch(/row-level security/);
      const id = await staffRequest(tx);
      await tx.query("update public.brokerage_requests set status = 'refused' where id = $1", [id]);
      expect((await requestRow(tx, id)).status).toBe("new");
    });
  });

  it("affecte un commercial actif, jamais un autre rôle", async () => {
    await as(db, user(f.users.sales), async (tx) => {
      const id = await staffRequest(tx);
      await tx.query("select public.assign_brokerage($1, $2)", [id, f.users.sales]);
      expect((await requestRow(tx, id)).assigned_to).toBe(f.users.sales);
      expect(
        await failure(tx, "select public.assign_brokerage($1, $2)", [id, f.users.accountant]),
      ).toMatch(/commercial actif/);
      await switchTo(tx, { userId: f.users.manager });
      expect(await failure(tx, "select public.assign_brokerage($1, null)", [id])).toMatch(
        /non autorisée/,
      );
    });
  });

  it("suit la négociation : proposition, acceptation, historique", async () => {
    await as(db, user(f.users.sales), async (tx) => {
      const id = await staffRequest(tx);
      const first = await addProposal(tx, id);
      expect((await requestRow(tx, id)).status).toBe("proposal_sent");
      const second = await addProposal(tx, id, 13_500_000);
      await tx.query(
        "select public.change_brokerage_status($1, 'negotiating', 'Remise demandée')",
        [id],
      );
      await tx.query("select public.answer_brokerage_proposal($1, true)", [second]);
      expect((await requestRow(tx, id)).status).toBe("accepted");
      const proposals = await tx.query<{ id: string; status: string }>(
        "select id, status from public.brokerage_proposals where request_id = $1",
        [id],
      );
      expect(Object.fromEntries(proposals.rows.map((p) => [p.id, p.status]))).toEqual({
        [first]: "rejected",
        [second]: "accepted",
      });
      expect(
        await failure(tx, "select public.answer_brokerage_proposal($1, false)", [second]),
      ).toMatch(/déjà traitée/);
      const history = await tx.query<{ new_status: string; comment: string | null }>(
        "select new_status, comment from public.brokerage_status_history where request_id = $1 order by id",
        [id],
      );
      expect(history.rows.map((h) => h.new_status)).toEqual([
        "new",
        "proposal_sent",
        "negotiating",
        "accepted",
      ]);
      expect(history.rows[2]!.comment).toBe("Remise demandée");
    });
  });

  it("exige un motif pour refuser et fige une demande refusée", async () => {
    await as(db, user(f.users.sales), async (tx) => {
      const id = await staffRequest(tx);
      expect(
        await failure(tx, "select public.change_brokerage_status($1, 'refused')", [id]),
      ).toMatch(/motif/);
      expect(
        await failure(tx, "select public.change_brokerage_status($1, 'converted', 'x')", [id]),
      ).toMatch(/manuellement/);
      await tx.query("select public.change_brokerage_status($1, 'refused', 'Budget insuffisant')", [
        id,
      ]);
      expect(
        await failure(tx, "select public.change_brokerage_status($1, 'in_progress')", [id]),
      ).toMatch(/interdite/);
      expect(
        await failure(tx, "select public.add_brokerage_proposal($1, 'Une offre')", [id]),
      ).toMatch(/n'accepte plus/);
    });
  });

  it("garde la commission hors de portée du client (FA-093)", async () => {
    let requestId = "";
    await as(db, user(f.users.sales), async (tx) => {
      requestId = await staffRequest(tx);
      await tx.query("select public.set_brokerage_commission($1, 'percent', null, 350, 'XOF')", [
        requestId,
      ]);
      expect(
        await failure(tx, "select public.set_brokerage_commission($1, 'fixed', 0, null, 'XOF')", [
          requestId,
        ]),
      ).toMatch(/Montant de commission invalide/);
      const { rows } = await tx.query<{ percent_bp: number }>(
        "select percent_bp from public.brokerage_commissions where request_id = $1",
        [requestId],
      );
      expect(rows[0]!.percent_bp).toBe(350);

      await switchTo(tx, { userId: f.users.accountant });
      expect(
        (
          await tx.query("select 1 from public.brokerage_commissions where request_id = $1", [
            requestId,
          ])
        ).rows,
      ).toHaveLength(1);
      expect(
        await failure(tx, "select public.set_brokerage_commission($1, null, null, null, null)", [
          requestId,
        ]),
      ).toMatch(/non autorisée/);

      await switchTo(tx, { userId: f.users.customerA });
      expect(
        (await tx.query("select id from public.brokerage_requests where id = $1", [requestId]))
          .rows,
      ).toHaveLength(1);
      expect((await tx.query("select * from public.brokerage_commissions")).rows).toHaveLength(0);
    });
  });

  it("montre au client ses demandes, propositions et étapes, jamais celles d'un autre", async () => {
    await as(db, user(f.users.sales), async (tx) => {
      const id = await staffRequest(tx);
      await addProposal(tx, id);
      await switchTo(tx, { userId: f.users.customerA });
      expect((await tx.query("select 1 from public.brokerage_proposals")).rows).toHaveLength(1);
      expect(
        (
          await tx.query("select 1 from public.brokerage_status_history where request_id = $1", [
            id,
          ])
        ).rows,
      ).toHaveLength(2);
      await switchTo(tx, { userId: f.users.customerB });
      expect((await tx.query("select 1 from public.brokerage_requests")).rows).toHaveLength(0);
      expect((await tx.query("select 1 from public.brokerage_proposals")).rows).toHaveLength(0);
      expect((await tx.query("select 1 from public.brokerage_status_history")).rows).toHaveLength(
        0,
      );
    });
  });
});

describe("transformation d'une demande acceptée (FA-095)", () => {
  async function acceptedRequest(tx: Transaction) {
    const id = await staffRequest(tx);
    const proposal = await addProposal(tx, id);
    await tx.query("select public.answer_brokerage_proposal($1, true)", [proposal]);
    return id;
  }

  it("ouvre un dossier d'importation lié, avec le prix de la proposition", async () => {
    await as(db, user(f.users.sales), async (tx) => {
      const pending = await staffRequest(tx);
      expect(await failure(tx, "select public.convert_brokerage_to_import($1)", [pending])).toMatch(
        /acceptée/,
      );
      const id = await acceptedRequest(tx);
      const { rows } = await tx.query<{ id: string }>(
        "select public.convert_brokerage_to_import($1) as id",
        [id],
      );
      const importId = rows[0]!.id;
      expect(await requestRow(tx, id)).toMatchObject({
        status: "converted",
        converted_import_id: importId,
      });
      expect(await failure(tx, "select public.convert_brokerage_to_import($1)", [id])).toMatch(
        /acceptée/,
      );

      await switchTo(tx, "postgres");
      const imp = await tx.query<{
        customer_id: string;
        status: string;
        requested_brand: string;
        purchase_country: string;
      }>(
        "select customer_id, status, requested_brand, purchase_country from public.imports where id = $1",
        [importId],
      );
      expect(imp.rows[0]).toEqual({
        customer_id: f.customerA,
        status: "customer_validation",
        requested_brand: "Toyota",
        purchase_country: "BE",
      });
      const fin = await tx.query<{
        proposed_price_minor: string | number;
        reference_currency: string;
      }>(
        "select proposed_price_minor, reference_currency from public.import_financials where import_id = $1",
        [importId],
      );
      expect(Number(fin.rows[0]!.proposed_price_minor)).toBe(14_000_000);
      expect(fin.rows[0]!.reference_currency).toBe("XOF");
    });
  });

  it("crée une réservation pour un véhicule disponible localement", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      await tx.exec(
        "update public.business_settings set deposit_default_xof_minor = 500000, reservation_validity_hours = 72",
      );
      await switchTo(tx, { userId: f.users.sales });
      const id = await acceptedRequest(tx);
      const { rows } = await tx.query<{ id: string }>(
        "select public.convert_brokerage_to_reservation($1, $2) as id",
        [id, hilux],
      );
      const r = await requestRow(tx, id);
      expect(r).toMatchObject({ status: "converted", converted_reservation_id: rows[0]!.id });
      const reservation = await tx.query<{ status: string; customer_id: string; comment: string }>(
        "select status, customer_id, comment from public.reservations where id = $1",
        [rows[0]!.id],
      );
      expect(reservation.rows[0]).toMatchObject({ status: "pending", customer_id: f.customerA });
      expect(reservation.rows[0]!.comment).toMatch(/^Issue de la demande de courtage CRT-/);
    });
  });
});

describe("coûts d'importation au taux figé (FA-101, FA-102, FA-189)", () => {
  async function newImport(tx: Transaction, customer: string | null = f.customerA) {
    await switchTo(tx, { userId: f.users.manager });
    const { rows } = await tx.query<{ id: string }>(
      "insert into public.imports (customer_id, requested_brand) values ($1, 'Lexus') returning id",
      [customer],
    );
    return rows[0]!.id;
  }

  async function rate(tx: Transaction, base: string, quote: string, value: string) {
    await switchTo(tx, { userId: f.users.accountant });
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.exchange_rates (base_currency, quote_currency, rate, rate_date, source)
       values ($1, $2, $3, current_date, 'BCEAO') returning id`,
      [base, quote, value],
    );
    return rows[0]!.id;
  }

  it("convertit une dépense dans la devise de référence, dans les deux sens de la paire", async () => {
    await as(db, user(f.users.manager), async (tx) => {
      const id = await newImport(tx);
      const eurXof = await rate(tx, "EUR", "XOF", "655.957");
      const usdEur = await rate(tx, "EUR", "USD", "1.25");
      const insert = (amount: number, currency: string, rateId: string | null) =>
        tx.query<{
          converted_amount_minor: string | number | null;
          converted_currency_code: string | null;
        }>(
          `insert into public.import_expenses (import_id, category, amount_minor, currency_code, exchange_rate_id)
           values ($1, 'transport', $2, $3, $4) returning converted_amount_minor, converted_currency_code`,
          [id, amount, currency, rateId],
        );
      const eur = await insert(100_000, "EUR", eurXof);
      expect(Number(eur.rows[0]!.converted_amount_minor)).toBe(655_957);
      expect(eur.rows[0]!.converted_currency_code).toBe("XOF");

      const same = await insert(250_000, "XOF", eurXof);
      expect(same.rows[0]).toEqual({ converted_amount_minor: null, converted_currency_code: null });

      expect(
        await failure(
          tx,
          `insert into public.import_expenses (import_id, category, amount_minor, currency_code, exchange_rate_id)
           values ($1, 'customs', 1000, 'USD', $2)`,
          [id, usdEur],
        ),
      ).toMatch(/ne convertit pas USD en XOF/);

      // Devise de référence verrouillée : une dépense est déjà convertie en XOF.
      expect(
        await failure(
          tx,
          "update public.import_financials set reference_currency = 'EUR' where import_id = $1",
          [id],
        ),
      ).toMatch(/verrouillée/);

      // Achat en euros converti au même taux figé, dans le sens inverse aussi.
      await tx.query(
        `update public.import_financials
            set purchase_price_minor = 1000000, purchase_currency_code = 'EUR',
                purchase_exchange_rate_id = $2, proposed_price_minor = 9000000
          where import_id = $1`,
        [id, eurXof],
      );
      const fin = await tx.query<{
        purchase_converted_minor: string | number;
        proposed_currency_code: string;
      }>(
        "select purchase_converted_minor, proposed_currency_code from public.import_financials where import_id = $1",
        [id],
      );
      expect(Number(fin.rows[0]!.purchase_converted_minor)).toBe(6_559_570);
      expect(fin.rows[0]!.proposed_currency_code).toBe("XOF");

      // Taux figé : immuable, même en contexte de confiance.
      await switchTo(tx, "postgres");
      expect(
        await failure(tx, "update public.exchange_rates set rate = 600 where id = $1", [eurXof]),
      ).toMatch(/immuable/);
    });
  });

  it("réserve les coûts au Super administrateur, au Gestionnaire (lecture) et au Comptable", async () => {
    await as(db, user(f.users.manager), async (tx) => {
      const id = await newImport(tx);
      expect(
        await failure(
          tx,
          `insert into public.import_expenses (import_id, category, amount_minor, currency_code)
           values ($1, 'other', 1000, 'XOF')`,
          [id],
        ),
      ).toMatch(/row-level security/);
      expect(
        (await tx.query("select 1 from public.import_financials where import_id = $1", [id])).rows,
      ).toHaveLength(1);
      await switchTo(tx, { userId: f.users.sales });
      expect(
        (await tx.query("select 1 from public.imports where id = $1", [id])).rows,
      ).toHaveLength(1);
      expect((await tx.query("select 1 from public.import_financials")).rows).toHaveLength(0);
      expect((await tx.query("select 1 from public.suppliers")).rows).toHaveLength(0);
      expect(await failure(tx, "insert into public.suppliers (name) values ('Autohaus')")).toMatch(
        /row-level security/,
      );
      await switchTo(tx, { userId: f.users.accountant });
      await tx.query("insert into public.suppliers (name, country_code) values ('Autohaus', 'DE')");
    });
  });
});

describe("étapes d'importation (FA-100, FA-105, FA-106, FA-139)", () => {
  it("exige la fiche véhicule après l'achat, puis la mise à disposition avant la clôture", async () => {
    await as(db, user(f.users.manager), async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        "insert into public.imports (customer_id, requested_brand) values ($1, 'Lexus') returning id",
        [f.customerA],
      );
      const id = rows[0]!.id;
      const step = (status: string, comment: string | null = null) =>
        failure(tx, "select public.change_import_status($1, $2, $3)", [id, status, comment]);

      expect(await step("vehicle_purchase", "Acheté à Anvers")).toBeNull();
      expect(await step("shipping_preparation")).toMatch(/fiche du véhicule/);
      await tx.query("update public.imports set vehicle_id = $2 where id = $1", [id, f.vehicleEur]);
      expect(await step("arrived_senegal")).toBeNull();
      expect(await step("closed")).toMatch(/Clôture possible/);
      expect(await step("available_at_showroom")).toBeNull();
      expect(await step("handed_over")).toBeNull();
      expect(await step("closed", "Dossier soldé")).toBeNull();
      expect(await step("cancelled", "x")).toMatch(/figé/);
      expect(
        await failure(tx, "select public.change_import_status($1, 'request_received')", [id]),
      ).toMatch(/manuellement/);

      await switchTo(tx, { userId: f.users.accountant });
      expect(
        await failure(
          tx,
          `insert into public.import_expenses (import_id, category, amount_minor, currency_code)
           values ($1, 'other', 1000, 'XOF')`,
          [id],
        ),
      ).toMatch(/clôturé/);

      await switchTo(tx, { userId: f.users.customerA });
      const history = await tx.query<{ new_status: string; comment: string | null }>(
        "select new_status, comment from public.import_status_history where import_id = $1 order by id",
        [id],
      );
      expect(history.rows.at(-1)).toEqual({ new_status: "closed", comment: "Dossier soldé" });
    });
  });

  it("refuse la remise sans client, l'annulation sans motif et les autres rôles", async () => {
    await as(db, user(f.users.manager), async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        "insert into public.imports (vehicle_id, requested_brand, status) values ($1, 'Lexus', 'available_at_showroom') returning id",
        [f.vehicleEur],
      );
      const id = rows[0]!.id;
      expect(
        await failure(tx, "select public.change_import_status($1, 'handed_over')", [id]),
      ).toMatch(/sans client/);
      expect(
        await failure(tx, "select public.change_import_status($1, 'cancelled')", [id]),
      ).toMatch(/motif/);
      await switchTo(tx, { userId: f.users.sales });
      expect(
        await failure(tx, "select public.change_import_status($1, 'closed', null)", [id]),
      ).toMatch(/non autorisée/);
    });
  });

  it("prévient le client à chaque étape, sans coût interne", async () => {
    await as(db, { role: "service_role" }, async (tx) => {
      await switchTo(tx, "postgres");
      await tx.query("update public.customers set email = 'awa@exemple.sn' where id = $1", [
        f.customerA,
      ]);
      await switchTo(tx, { userId: f.users.manager });
      const { rows } = await tx.query<{ id: string; reference: string }>(
        "insert into public.imports (customer_id, requested_brand) values ($1, 'Lexus') returning id, reference",
        [f.customerA],
      );
      await tx.query(
        "select public.change_import_status($1, 'vehicle_search', 'Trois pistes en cours')",
        [rows[0]!.id],
      );
      await switchTo(tx, "postgres");
      const mails = await tx.query<{ recipient: string; payload: Record<string, unknown> }>(
        "select recipient, payload from private.email_outbox where template = 'import_status' and payload ->> 'reference' = $1 order by created_at",
        [rows[0]!.reference],
      );
      expect(mails.rows).toHaveLength(2);
      expect(mails.rows[1]!.recipient).toBe("awa@exemple.sn");
      expect(mails.rows[1]!.payload).toMatchObject({
        status: "vehicle_search",
        comment: "Trois pistes en cours",
      });
      expect(JSON.stringify(mails.rows[1]!.payload)).not.toMatch(/price|cost|purchase/);
    });
  });
});

describe("référentiels de l'importation (FA-099, FA-190)", () => {
  it("publie les pays d'origine actifs et réserve leur gestion", async () => {
    await as(db, { role: "anon" }, async (tx) => {
      const { rows } = await tx.query<{ code: string }>(
        "select code from public.origin_countries where region = 'middle_east' order by position",
      );
      expect(rows.map((r) => r.code)).toEqual(["AE", "SA", "QA"]);
      expect(
        await failure(tx, "update public.origin_countries set is_active = false where code = 'AE'"),
      ).toMatch(/permission denied/);
    });
    await as(db, user(f.users.sales), async (tx) => {
      await tx.query("update public.origin_countries set is_active = false where code = 'AE'");
      expect(
        (
          await tx.query<{ is_active: boolean }>(
            "select is_active from public.origin_countries where code = 'AE'",
          )
        ).rows[0]!.is_active,
      ).toBe(true);
    });
  });

  it("enregistre des règles d'importation datées (Super administrateur, Gestionnaire)", async () => {
    await as(db, user(f.users.manager), async (tx) => {
      await tx.query(
        `insert into public.import_rules (code, label, value, valid_from, source)
         values ('max_vehicle_age_years', 'Âge maximal', '8', current_date, 'Arrêté à vérifier')`,
      );
      await switchTo(tx, { userId: f.users.sales });
      expect(
        await failure(
          tx,
          `insert into public.import_rules (code, label, value, valid_from, source)
           values ('x', 'X', '1', current_date, 's')`,
        ),
      ).toMatch(/row-level security/);
    });
  });
});
