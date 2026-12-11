import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NavNewBadge } from "@/components/admin/notifications/nav-new-badge";
import { NotificationBellView } from "@/components/admin/notifications/notification-bell";
import { getAdminNewCounts } from "@/features/notifications/admin-counts";
import {
  badgeLabel,
  kindForNavHref,
  totalNew,
  type AdminNewCounts,
} from "@/features/notifications/admin-kinds";
import { GET } from "@/app/api/admin/nouveautes/route";

// FA-242 : badges de nouvelles demandes dans le menu et cloche de l'administration.

/** Faux client Supabase : un nombre par table, filtres enregistrés. */
const db = vi.hoisted(() => ({
  counts: {} as Record<string, number | null>,
  failing: null as string | null,
  calls: [] as string[],
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: (table: string) => {
      const filters: string[] = [];
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => (filters.push(`${column}=${value}`), query),
        is: (column: string, value: unknown) => (filters.push(`${column} is ${value}`), query),
        then: (resolve: (r: unknown) => void) => {
          db.calls.push(`${table}: ${filters.join(", ")}`);
          resolve(
            db.failing === table
              ? { count: null, error: { message: "indisponible" } }
              : { count: db.counts[table] ?? 0, error: null },
          );
        },
      };
      return query;
    },
  }),
}));

const session = vi.hoisted(() => ({ user: null as { role: string } | null }));
vi.mock("@/features/auth/session", () => ({ getCurrentUser: async () => session.user }));

const context = vi.hoisted(() => ({ counts: null as AdminNewCounts | null }));
vi.mock("@/components/admin/notifications/admin-new-counts", () => ({
  useAdminNewCounts: () => context.counts,
}));

const some: AdminNewCounts = {
  messages: 3,
  brokerage: 0,
  reservations: 1,
  part_reservations: 2,
  imports: 120,
};

beforeEach(() => {
  db.counts = {};
  db.failing = null;
  db.calls = [];
  session.user = null;
  context.counts = null;
});

describe("rubriques et libellés", () => {
  it("additionne les compteurs en ignorant les rubriques inaccessibles", () => {
    expect(totalNew(some)).toBe(126);
    expect(
      totalNew({
        messages: null,
        brokerage: 2,
        reservations: null,
        part_reservations: null,
        imports: 0,
      }),
    ).toBe(2);
    expect(totalNew(null)).toBe(0);
  });

  it("abrège les grands nombres", () => {
    expect(badgeLabel(7)).toBe("7");
    expect(badgeLabel(99)).toBe("99");
    expect(badgeLabel(100)).toBe("99+");
  });

  it("associe chaque entrée du menu concernée à sa rubrique", () => {
    expect(kindForNavHref("/admin/demandes")).toBe("messages");
    expect(kindForNavHref("/admin/courtage")).toBe("brokerage");
    expect(kindForNavHref("/admin/reservations")).toBe("reservations");
    expect(kindForNavHref("/admin/reservations-pieces")).toBe("part_reservations");
    expect(kindForNavHref("/admin/importations")).toBe("imports");
    expect(kindForNavHref("/admin/vehicules")).toBeNull();
  });
});

describe("compteurs côté serveur", () => {
  it("compte les demandes à traiter de chaque rubrique", async () => {
    db.counts = {
      messages: 4,
      brokerage_requests: 2,
      reservations: 1,
      part_reservations: 3,
      imports: 0,
    };
    await expect(getAdminNewCounts("manager")).resolves.toEqual({
      messages: 4,
      brokerage: 2,
      reservations: 1,
      part_reservations: 3,
      imports: 0,
    });
    expect(db.calls).toEqual(
      expect.arrayContaining([
        "messages: channel=web_form, direction=inbound, handled_at is null",
        "brokerage_requests: status=new",
        "reservations: status=pending",
        "part_reservations: status=pending",
        "imports: status=request_received",
      ]),
    );
  });

  it("ne compte rien pour un rôle sans accès aux listes", async () => {
    await expect(getAdminNewCounts("customer")).resolves.toEqual({
      messages: null,
      brokerage: null,
      reservations: null,
      part_reservations: null,
      imports: null,
    });
    expect(db.calls).toEqual([]);
  });

  it("signale une erreur de la base au lieu d'afficher zéro", async () => {
    db.failing = "reservations";
    await expect(getAdminNewCounts("super_admin")).rejects.toThrow("indisponible");
  });
});

describe("route /api/admin/nouveautes", () => {
  it("refuse un visiteur ou un client", async () => {
    expect((await GET()).status).toBe(401);
    session.user = { role: "customer" };
    expect((await GET()).status).toBe(401);
  });

  it("renvoie les compteurs du personnel, sans cache", async () => {
    session.user = { role: "sales" };
    db.counts = { messages: 2 };
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      messages: 2,
      brokerage: 0,
      reservations: 0,
      part_reservations: 0,
      imports: 0,
    });
  });

  it("répond 500 si la base est indisponible", async () => {
    session.user = { role: "accountant" };
    db.failing = "messages";
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await GET()).status).toBe(500);
  });
});

describe("badge du menu", () => {
  it("affiche le nombre de nouveautés de la rubrique", () => {
    context.counts = some;
    expect(renderToStaticMarkup(<NavNewBadge kind="imports" />)).toContain(">99+<");
    expect(renderToStaticMarkup(<NavNewBadge kind="messages" />)).toContain(">3<");
  });

  it("disparaît quand il n'y a rien de nouveau ou pas encore de données", () => {
    expect(renderToStaticMarkup(<NavNewBadge kind="messages" />)).toBe("");
    context.counts = some;
    expect(renderToStaticMarkup(<NavNewBadge kind="brokerage" />)).toBe("");
  });
});

describe("cloche de notification", () => {
  it("indique le total des nouvelles demandes", () => {
    const html = renderToStaticMarkup(<NotificationBellView counts={some} />);
    expect(html).toContain('aria-label="Notifications : 126 nouvelles demandes"');
    expect(html).toContain(">99+<");
  });

  it("détaille chaque rubrique et mène à la liste filtrée", () => {
    const html = renderToStaticMarkup(<NotificationBellView counts={some} defaultOpen />);
    expect(html).toContain('href="/admin/demandes"');
    expect(html).toContain("3 nouvelles demandes");
    expect(html).toContain('href="/admin/reservations?statut=pending"');
    expect(html).toContain("1 réservation en attente");
    expect(html).toContain('href="/admin/reservations-pieces?statut=pending"');
    expect(html).toContain("2 réservations en attente");
    expect(html).toContain('href="/admin/importations?statut=request_received"');
    expect(html).toContain('href="/admin/courtage?statut=new"');
    expect(html).toContain("Rien de nouveau");
  });

  it("dit qu'il n'y a rien de nouveau, sans badge", () => {
    const none = { messages: 0, brokerage: 0, reservations: 0, part_reservations: 0, imports: 0 };
    const html = renderToStaticMarkup(<NotificationBellView counts={none} defaultOpen />);
    expect(html).toContain('aria-label="Notifications : aucune nouvelle demande"');
    expect(html).toContain("Aucune nouvelle demande.");
    expect(html).not.toContain("bg-brand-gold");
  });

  it("ne dit pas « aucune » tant que les compteurs ne sont pas chargés", () => {
    const html = renderToStaticMarkup(<NotificationBellView counts={null} />);
    expect(html).toContain('aria-label="Notifications"');
    expect(html).not.toContain("aucune");
  });

  it("n'apparaît pas pour un rôle sans accès aux demandes", () => {
    const blind = {
      messages: null,
      brokerage: null,
      reservations: null,
      part_reservations: null,
      imports: null,
    };
    expect(renderToStaticMarkup(<NotificationBellView counts={blind} />)).toBe("");
  });
});
