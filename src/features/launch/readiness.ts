/**
 * Contrôle de préparation à la mise en ligne (FA-174, FA-175, finalisation EPIC 19).
 *
 * Logique pure : reçoit les paramètres de l'entreprise et l'état de la configuration serveur
 * (des booléens, jamais la valeur d'un secret) et produit la liste des contrôles. Les points
 * qui ne se vérifient pas depuis l'application (domaine, validation juridique, formalités CDP…)
 * sont listés comme « manuels » avec la documentation à suivre.
 */

export type CheckStatus = "ok" | "missing" | "warning" | "manual";

export interface ReadinessCheck {
  id: string;
  label: string;
  status: CheckStatus;
  /** Tickets du cahier des charges concernés. */
  tickets: string;
  /** Où corriger ou comment vérifier. */
  hint: string;
  href?: string;
}

export interface ReadinessGroup {
  title: string;
  checks: ReadinessCheck[];
}

/** Paramètres de l'entreprise utiles au contrôle (table `business_settings`). */
export interface LaunchSettings {
  legalName: string | null;
  legalForm: string | null;
  ninea: string | null;
  rccm: string | null;
  address: string | null;
  openingHours: string | null;
  city: string | null;
  /** Horaires structurés (jours et heures) renseignés et lisibles. */
  hasOpeningHoursSpec: boolean;
  contactEmail: string | null;
  publicationDirector: string | null;
  waveAccount: string | null;
  orangeMoneyAccount: string | null;
  depositDefaultXofMinor: bigint | null;
  reservationValidityHours: number | null;
  paymentDelayHours: number | null;
  cancellationTerms: string | null;
  refundTerms: string | null;
  invoiceTaxMention: string | null;
}

export interface LaunchData {
  settings: LaunchSettings;
  depositTierCount: number;
  publishedVehicleCount: number;
  activeSuperAdminCount: number;
  /** Références des véhicules issus de supabase/seed.sql (FA-226). */
  demoVehicleReferences: string[];
  /** Témoignages issus de supabase/seed.sql (FA-226). */
  demoTestimonialCount: number;
}

/** État de la configuration serveur : uniquement des faits, jamais de valeur secrète. */
export interface ServerConfig {
  appEnv: string | undefined;
  siteUrl: string | undefined;
  hasServiceRoleKey: boolean;
  hasResendKey: boolean;
  emailFrom: string | undefined;
  hasAdminNotificationRecipients: boolean;
  cronSecretLength: number;
  rateLimitSecretLength: number;
  hasTurnstile: boolean;
}

/** Lit l'environnement sans jamais renvoyer la valeur d'un secret. */
export function readServerConfig(env: Record<string, string | undefined>): ServerConfig {
  const filled = (v: string | undefined) => Boolean(v && v.trim() !== "");
  return {
    appEnv: env.NEXT_PUBLIC_APP_ENV,
    siteUrl: env.NEXT_PUBLIC_SITE_URL,
    hasServiceRoleKey: filled(env.SUPABASE_SERVICE_ROLE_KEY),
    hasResendKey: filled(env.RESEND_API_KEY),
    emailFrom: env.EMAIL_FROM,
    hasAdminNotificationRecipients: filled(env.EMAIL_ADMIN_NOTIFICATIONS),
    cronSecretLength: env.CRON_SECRET?.length ?? 0,
    rateLimitSecretLength: env.RATE_LIMIT_SECRET?.length ?? 0,
    hasTurnstile: filled(env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) && filled(env.TURNSTILE_SECRET_KEY),
  };
}

const filled = (v: string | null | undefined) => Boolean(v && v.trim() !== "");
const required = (ok: boolean): CheckStatus => (ok ? "ok" : "missing");
const recommended = (ok: boolean): CheckStatus => (ok ? "ok" : "warning");

/** Domaine d'expédition réel : ni vide, ni l'exemple de `.env.example`. */
function isRealSender(emailFrom: string | undefined): boolean {
  if (!emailFrom) return false;
  const address = /<([^>]+)>/.exec(emailFrom)?.[1] ?? emailFrom;
  return (
    /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address.trim()) && !/@example\.(com|org|net)$/i.test(address)
  );
}

function isHttpsUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && !/^(localhost|127\.0\.0\.1)$/.test(parsed.hostname);
  } catch {
    return false;
  }
}

/** Détail du contrôle des données de démonstration : ce qui a été trouvé, sans rien supprimer. */
function demoDataHint(data: LaunchData): string {
  const found = [
    data.demoVehicleReferences.length > 0 && `véhicule(s) ${data.demoVehicleReferences.join(", ")}`,
    data.demoTestimonialCount > 0 && `${data.demoTestimonialCount} témoignage(s)`,
  ].filter(Boolean);
  return found.length === 0
    ? "Aucun véhicule ni témoignage de supabase/seed.sql."
    : `Données de supabase/seed.sql trouvées : ${found.join(" ; ")}. La base de production doit être créée sans le seed (docs/mise-en-production.md).`;
}

export function evaluateReadiness(data: LaunchData, config: ServerConfig): ReadinessGroup[] {
  const s = data.settings;
  const billing = "/admin/ventes/parametres";
  const reservations = "/admin/reservations/parametres";
  const general = "/admin/parametres";

  return [
    {
      title: "Informations légales de l'entreprise",
      checks: [
        {
          id: "legal-identity",
          label: "Raison sociale et forme juridique",
          status: required(filled(s.legalName) && filled(s.legalForm)),
          tickets: "FA-208",
          hint: "Mentions légales et factures.",
          href: billing,
        },
        {
          id: "legal-ids",
          label: "NINEA et RCCM",
          status: required(filled(s.ninea) && filled(s.rccm)),
          tickets: "FA-208",
          hint: "Obligatoires sur les factures et les mentions légales.",
          href: billing,
        },
        {
          id: "address-hours",
          label: "Adresse du point de vente et horaires",
          status: required(filled(s.address) && filled(s.openingHours)),
          tickets: "FA-208",
          hint: "Adresse dans la facturation, horaires dans les coordonnées.",
          href: billing,
        },
        {
          id: "seo-city",
          label: "Ville du point de vente",
          status: recommended(filled(s.city)),
          tickets: "FA-209",
          hint: "Recommandée : titres des fiches véhicules et données structurées (référencement local).",
          href: general,
        },
        {
          id: "seo-hours",
          label: "Horaires structurés (jours et heures)",
          status: recommended(s.hasOpeningHoursSpec),
          tickets: "FA-209",
          hint: "Recommandés : lus par les moteurs de recherche ; mêmes horaires que la fiche Google Business Profile.",
          href: general,
        },
        {
          id: "contact-email",
          label: "E-mail de contact",
          status: required(filled(s.contactEmail)),
          tickets: "FA-204",
          hint: "Affiché dans les mentions légales et la politique de confidentialité.",
          href: general,
        },
        {
          id: "publication-director",
          label: "Directeur de la publication",
          status: required(filled(s.publicationDirector)),
          tickets: "FA-204",
          hint: "Mention obligatoire des mentions légales.",
          href: general,
        },
      ],
    },
    {
      title: "Réservations et paiements",
      checks: [
        {
          id: "payment-accounts",
          label: "Compte Wave ou Orange Money professionnel",
          status: required(filled(s.waveAccount) || filled(s.orangeMoneyAccount)),
          tickets: "FA-208",
          hint: "Indiqué au client pour régler son acompte.",
          href: general,
        },
        {
          id: "deposit",
          label: "Montant d'acompte (par défaut ou par paliers)",
          status: required(
            (s.depositDefaultXofMinor !== null && s.depositDefaultXofMinor > 0n) ||
              data.depositTierCount > 0,
          ),
          tickets: "FA-079, FA-203",
          hint: "Sans montant, la réservation en ligne reste fermée.",
          href: reservations,
        },
        {
          id: "delays",
          label: "Durée de validité et délai de paiement",
          status: required(s.reservationValidityHours !== null && s.paymentDelayHours !== null),
          tickets: "FA-083, FA-086",
          hint: "Nécessaires pour confirmer puis expirer les réservations.",
          href: reservations,
        },
        {
          id: "terms",
          label: "Conditions d'annulation et de remboursement",
          status: required(filled(s.cancellationTerms) && filled(s.refundTerms)),
          tickets: "FA-203",
          hint: "Texte validé (acompte ou arrhes) affiché avant toute réservation.",
          href: reservations,
        },
      ],
    },
    {
      title: "Facturation et catalogue",
      checks: [
        {
          id: "tax-mention",
          label: "Mention fiscale des factures (régime de TVA)",
          status: recommended(filled(s.invoiceTaxMention)),
          tickets: "FA-206, FA-207",
          hint: "À définir avec un comptable ; les factures restent émises sans elle.",
          href: billing,
        },
        {
          id: "demo-data",
          label: "Aucune donnée de démonstration",
          status: required(
            data.demoVehicleReferences.length === 0 && data.demoTestimonialCount === 0,
          ),
          tickets: "FA-226",
          hint: demoDataHint(data),
          href: "/admin/vehicules",
        },
        {
          id: "catalogue",
          label: "Au moins un véhicule publié",
          status: recommended(data.publishedVehicleCount > 0),
          tickets: "FA-175",
          hint: `${data.publishedVehicleCount} véhicule(s) publié(s).`,
          href: "/admin/vehicules",
        },
        {
          id: "super-admins",
          label: "Deux super administrateurs actifs",
          status: recommended(data.activeSuperAdminCount >= 2),
          tickets: "FA-174",
          hint: "Un second compte évite de perdre l'accès à l'administration.",
          href: "/admin/utilisateurs",
        },
      ],
    },
    {
      title: "Configuration du serveur",
      checks: [
        {
          id: "app-env",
          label: "Environnement « production » et adresse en HTTPS",
          status: required(config.appEnv === "production" && isHttpsUrl(config.siteUrl)),
          tickets: "FA-168, FA-169",
          hint: "NEXT_PUBLIC_APP_ENV=production et NEXT_PUBLIC_SITE_URL=https://… (domaine final). Active aussi l'indexation.",
        },
        {
          id: "service-role",
          label: "Clé serveur Supabase",
          status: required(config.hasServiceRoleKey),
          tickets: "FA-169",
          hint: "SUPABASE_SERVICE_ROLE_KEY : comptes du personnel et file d'e-mails.",
        },
        {
          id: "emails",
          label: "Envoi des e-mails (Resend, domaine vérifié)",
          status: required(config.hasResendKey && isRealSender(config.emailFrom)),
          tickets: "FA-136, FA-175",
          hint: "RESEND_API_KEY et EMAIL_FROM sur le domaine vérifié.",
        },
        {
          id: "admin-notifications",
          label: "Destinataires des notifications internes",
          status: required(config.hasAdminNotificationRecipients),
          tickets: "FA-137",
          hint: "EMAIL_ADMIN_NOTIFICATIONS : nouvelles demandes, paiements, réservations.",
        },
        {
          id: "cron",
          label: "Secret des tâches planifiées",
          status: required(config.cronSecretLength >= 16),
          tickets: "FA-187",
          hint: "CRON_SECRET (16 caractères au moins) : expiration des réservations, relance des e-mails.",
        },
        {
          id: "rate-limit",
          label: "Secret de limitation de débit des formulaires",
          status: required(config.rateLimitSecretLength >= 32),
          tickets: "FA-188",
          hint: "RATE_LIMIT_SECRET (32 caractères au moins) ; sans lui, les formulaires publics sont fermés.",
        },
        {
          id: "turnstile",
          label: "Protection anti-robots (Turnstile)",
          status: recommended(config.hasTurnstile),
          tickets: "FA-188",
          hint: "Recommandée ; le champ piège et la limitation de débit restent actifs sans elle.",
        },
      ],
    },
    {
      title: "À vérifier hors de l'application",
      checks: [
        {
          id: "hosting",
          label: "Plans payants Vercel et Supabase, domaine et HTTPS",
          status: "manual",
          tickets: "FA-166 à FA-168, FA-176",
          hint: "docs/mise-en-production.md, étapes 1 à 3.",
        },
        {
          id: "legal-review",
          label: "Validation juridique des pages légales et des conditions",
          status: "manual",
          tickets: "FA-203, FA-204",
          hint: "docs/juridique/ : textes à faire valider avant publication.",
        },
        {
          id: "cdp",
          label: "Formalités auprès de la CDP (transfert de données hors du Sénégal)",
          status: "manual",
          tickets: "FA-205",
          hint: "docs/juridique/cdp-transfert-de-donnees.md.",
        },
        {
          id: "restore-drill",
          label: "Exercice de restauration d'une sauvegarde",
          status: "manual",
          tickets: "FA-170, FA-193",
          hint: "docs/sauvegardes.md : consigner la date de l'exercice.",
        },
        {
          id: "launch-script",
          label: "Vérification automatique du site en ligne",
          status: "manual",
          tickets: "FA-175",
          hint: "npm run verifier:lancement -- https://votre-domaine",
        },
      ],
    },
  ];
}

export interface ReadinessSummary {
  blocking: number;
  warnings: number;
  manual: number;
  ready: boolean;
}

export function summarizeReadiness(groups: ReadinessGroup[]): ReadinessSummary {
  const all = groups.flatMap((g) => g.checks);
  const count = (status: CheckStatus) => all.filter((c) => c.status === status).length;
  const blocking = count("missing");
  return { blocking, warnings: count("warning"), manual: count("manual"), ready: blocking === 0 };
}
