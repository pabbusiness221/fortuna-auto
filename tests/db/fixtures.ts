import type { PGlite } from "@electric-sql/pglite";

import { createUser } from "./harness";

/** Jeu de données commun aux tests de sécurité et de règles métier (créé en contexte de confiance). */
export interface Fixtures {
  users: Record<
    "superAdmin" | "manager" | "sales" | "accountant" | "customerA" | "customerB",
    string
  >;
  customerA: string;
  customerB: string;
  vehicleXof: string;
  vehicleEur: string;
  vehicleDraft: string;
  reservationA: string;
  reservationB: string;
}

export async function loadFixtures(db: PGlite): Promise<Fixtures> {
  const users = {
    superAdmin: await createUser(db, "super_admin", "admin@test.local"),
    manager: await createUser(db, "manager", "gestion@test.local"),
    sales: await createUser(db, "sales", "commercial@test.local"),
    accountant: await createUser(db, "accountant", "compta@test.local"),
    customerA: await createUser(db, "customer", "client.a@test.local"),
    customerB: await createUser(db, "customer", "client.b@test.local"),
  };

  const vehicle = async (where: string) =>
    (await db.query<{ id: string }>(`select id from public.vehicles where ${where}`)).rows[0]!.id;
  const vehicleXof = await vehicle("version = 'E 300 AMG Line'");
  const vehicleEur = await vehicle("version = 'VX 3.3 D'");
  const vehicleDraft = await vehicle("publication_status = 'draft'");
  const vehicleXof2 = await vehicle("version = 'Hybride Executive'");

  const customer = async (profileId: string, first: string, phone: string) =>
    (
      await db.query<{ id: string }>(
        `insert into public.customers (profile_id, first_name, last_name, phone_e164)
         values ($1, $2, 'Test', $3) returning id`,
        [profileId, first, phone],
      )
    ).rows[0]!.id;
  const customerA = await customer(users.customerA, "Awa", "+221770000001");
  const customerB = await customer(users.customerB, "Bamba", "+221770000002");

  const reservation = async (customerId: string, vehicleId: string) =>
    (
      await db.query<{ id: string }>(
        `insert into public.reservations (customer_id, vehicle_id, deposit_amount_minor, currency_code, terms_accepted_at)
         values ($1, $2, 500000, 'XOF', now()) returning id`,
        [customerId, vehicleId],
      )
    ).rows[0]!.id;
  const reservationA = await reservation(customerA, vehicleXof);
  const reservationB = await reservation(customerB, vehicleXof2);

  return {
    users,
    customerA,
    customerB,
    vehicleXof,
    vehicleEur,
    vehicleDraft,
    reservationA,
    reservationB,
  };
}
