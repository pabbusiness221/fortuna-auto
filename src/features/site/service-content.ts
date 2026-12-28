import { IMPORT_REGIONS, IMPORT_STEPS } from "./content";

/**
 * Contenus des pages de services (FA-213). Textes génériques, fondés sur le fonctionnement réel
 * du site : 13 étapes de suivi, zones d'importation, devis par poste de dépense dans sa devise,
 * commission de courtage fixe ou en pourcentage, retrait au point de vente.
 * Aucun chiffre, délai, taxe ni âge maximal de véhicule : ces informations dépendent de chaque
 * dossier et des règles en vigueur, vérifiées avant chaque opération.
 * ⚠ Textes à faire valider par le propriétaire avant la mise en production (voir la PR).
 */

export interface FaqItem {
  question: string;
  answer: string;
}

/** Après « depuis » : « l'Europe, l'Asie, l'Amérique et les Émirats arabes unis ». */
const regions = `${IMPORT_REGIONS.slice(0, -1)
  .map((r) => `l'${r}`)
  .join(", ")} et les ${IMPORT_REGIONS.at(-1)}`;
const step = (status: (typeof IMPORT_STEPS)[number]["status"]) =>
  IMPORT_STEPS.find((s) => s.status === status)!.label.toLowerCase();

/** Les 13 étapes regroupées en 4 phases, pour expliquer le parcours en quelques lignes. */
export const IMPORT_PHASES = [
  {
    title: "Votre demande et la recherche",
    text: `Vous nous décrivez la voiture souhaitée et votre budget. Nous recherchons les véhicules qui y répondent dans nos zones d'importation, puis nous vous adressons une proposition commerciale détaillée. Rien n'est acheté sans votre validation.`,
  },
  {
    title: "L'achat et l'expédition",
    text: `Une fois la proposition validée, nous procédons à l'${step("vehicle_purchase")}, puis à la ${step("shipping_preparation")} et au transport international jusqu'au Sénégal.`,
  },
  {
    title: "L'arrivée et le dédouanement",
    text: "À l'arrivée au Sénégal, le véhicule passe les formalités de dédouanement. Les règles et documents douaniers applicables sont vérifiés auprès des autorités sénégalaises pour chaque opération.",
  },
  {
    title: "La préparation et la remise",
    text: "Le véhicule est préparé, puis mis à disposition au point de vente, où il vous est remis avec ses documents et ses clés. Le dossier est ensuite clôturé.",
  },
] as const;

/** Postes d'un devis d'importation (catégories de dépenses du suivi d'importation). */
export const IMPORT_QUOTE_ITEMS = [
  "Le prix d'achat du véhicule",
  "Le transport international",
  "L'assurance pendant le transport",
  "Les droits et formalités de douane",
  "Les frais de transit",
  "Les autres frais éventuels, identifiés et nommés",
] as const;

/** Facteurs qui font varier la durée d'une importation (aucun délai chiffré). */
export const IMPORT_DELAY_FACTORS = [
  "La zone de provenance et la disponibilité du véhicule recherché",
  "Le temps de validation de la proposition et de règlement de l'achat",
  "Les départs disponibles et la durée du transport international",
  "Les formalités de dédouanement à l'arrivée au Sénégal",
  "La préparation du véhicule avant sa mise à disposition",
] as const;

/** Documents et informations à préparer (liste générale, précisée pour chaque dossier). */
export const IMPORT_DOCUMENTS = [
  "Vos coordonnées (nom, téléphone, e-mail) pour le suivi de votre dossier",
  "La description de la voiture souhaitée : marque, modèle, années, carburant, transmission",
  "Votre budget et la devise dans laquelle vous l'exprimez",
  "Les documents d'identité et justificatifs demandés pour l'achat et le dédouanement, dont la liste vous est communiquée pour votre dossier",
] as const;

export const IMPORT_FAQ: FaqItem[] = [
  {
    question: "Depuis quels pays importez-vous les voitures ?",
    answer: `Nous importons depuis ${regions}. Le pays de provenance est choisi avec vous selon le véhicule recherché et votre budget.`,
  },
  {
    question: "Combien de temps dure une importation ?",
    answer:
      "La durée dépend de la provenance, de la disponibilité du véhicule, du transport international et du dédouanement. Nous ne donnons pas de délai standard : il vous est indiqué pour votre dossier, et chaque étape est datée dans le suivi.",
  },
  {
    question: "Que comprend le devis ?",
    answer:
      "Le devis détaille le prix du véhicule et chaque frais (transport, assurance, douane, transit, autres frais éventuels). Chaque montant est indiqué dans sa devise d'origine, sans conversion implicite.",
  },
  {
    question: "Quelles sont les règles d'importation au Sénégal ?",
    answer:
      "Les règles (âge des véhicules, documents douaniers, taxes) évoluent. Elles sont vérifiées auprès des autorités sénégalaises avant chaque opération, et nous vous informons de celles qui s'appliquent à votre véhicule.",
  },
  {
    question: "Comment suivre l'avancement de mon importation ?",
    answer:
      "Votre dossier suit 13 étapes, de la demande reçue à la clôture. Chaque changement d'étape est enregistré avec sa date et consultable dans votre espace client.",
  },
  {
    question: "La voiture est-elle livrée à domicile ?",
    answer:
      "Non. Le véhicule vous est remis au point de vente, avec ses documents et ses clés. Les modalités de remise vous sont communiquées avant le retrait.",
  },
];

/** Contenu de la proposition de courtage (propositions enregistrées dans le suivi). */
export const BROKERAGE_PROPOSAL_ITEMS = [
  "La description du véhicule retenu et sa provenance",
  "Son prix, dans sa devise",
  "Notre commission, convenue avec vous : un montant fixe ou un pourcentage du prix",
  "La suite possible : achat sur place ou importation jusqu'au Sénégal",
] as const;

export const BROKERAGE_DELAY_FACTORS = [
  "La précision de vos critères et la marge que vous laissez (années, kilométrage, couleur)",
  "La rareté du modèle recherché et votre budget",
  "Le pays de provenance souhaité",
  "Votre disponibilité pour échanger sur les propositions",
] as const;

export const BROKERAGE_FAQ: FaqItem[] = [
  {
    question: "Qu'est-ce que le courtage automobile ?",
    answer:
      "Vous nous confiez vos critères et votre budget ; nous recherchons la voiture qui y répond et vous la proposons. Vous décidez ensuite de donner suite ou non.",
  },
  {
    question: "Combien coûte le courtage ?",
    answer:
      "Le courtage est rémunéré par une commission, convenue avec vous avant de donner suite : un montant fixe ou un pourcentage du prix du véhicule.",
  },
  {
    question: "Suis-je engagé en envoyant une demande ?",
    answer:
      "Non. La demande lance notre recherche ; vous restez libre d'accepter ou d'écarter chaque proposition.",
  },
  {
    question: "Pouvez-vous chercher une voiture à l'étranger ?",
    answer: `Oui. Vous pouvez indiquer un pays de provenance souhaité. Si le véhicule se trouve hors du Sénégal, nous pouvons l'importer depuis ${regions}.`,
  },
  {
    question: "Comment suivre ma demande ?",
    answer:
      "Chaque demande a un statut (recherche en cours, proposition envoyée, en négociation…). Nous vous contactons par WhatsApp, téléphone ou e-mail, et la demande est consultable dans votre espace client.",
  },
  {
    question: "Recherchez-vous des voitures neuves et d'occasion ?",
    answer:
      "Oui. Vous précisez l'état souhaité (neuf ou occasion), le carburant, la transmission et les années qui vous conviennent.",
  },
];

/** Pièces détachées (FA-254) : informations utiles à la recherche d'une pièce. */
export const PARTS_REQUEST_ITEMS = [
  "Marque, modèle, année et motorisation du véhicule",
  "Désignation de la pièce, et sa référence si vous la connaissez",
  "Numéro de châssis (VIN), inscrit sur la carte grise",
  "Une photo de la pièce, à nous envoyer sur WhatsApp",
] as const;

export const PARTS_FAQ: FaqItem[] = [
  {
    question: "Comment être sûr d'obtenir la bonne pièce ?",
    answer:
      "Décrivez votre véhicule le plus précisément possible (marque, modèle, année, motorisation) et indiquez, si vous les avez, le numéro de châssis (VIN) inscrit sur la carte grise ou la référence de la pièce. Une photo envoyée sur WhatsApp nous aide aussi.",
  },
  {
    question: "En combien de temps ai-je une réponse ?",
    answer:
      "Un conseiller vous recontacte par téléphone ou sur WhatsApp. Le délai d'obtention dépend de la pièce et de sa disponibilité : il vous est indiqué avec notre proposition.",
  },
  {
    question: "Dois-je payer pour envoyer une demande ?",
    answer:
      "Non. Vous recevez une proposition avec le prix et le délai, puis vous décidez d'y donner suite.",
  },
];

export const SERVICES_FAQ: FaqItem[] = [
  {
    question:
      "Quelle différence entre la vente, le courtage, l'importation et les pièces détachées ?",
    answer:
      "La vente concerne les voitures publiées au catalogue. Le courtage, c'est nous qui recherchons la voiture selon vos critères. L'importation, c'est l'achat et l'acheminement d'une voiture depuis l'étranger jusqu'au Sénégal. Pour les pièces détachées, vous nous indiquez la pièce et votre véhicule : nous la recherchons et vous faisons une proposition.",
  },
  {
    question: "Puis-je réserver une voiture en ligne ?",
    answer:
      "Oui, pour les véhicules disponibles au point de vente, depuis leur fiche. La réservation devient effective après confirmation du paiement de l'acompte.",
  },
  {
    question: "Les prix sont-ils affichés ?",
    answer:
      "Oui. Chaque fiche affiche le prix dans sa devise d'origine (F CFA ou euro), sans conversion implicite.",
  },
  {
    question: "Comment vous contacter ?",
    answer:
      "Par WhatsApp ou par téléphone, les moyens les plus rapides, ou via le formulaire de la page Contact.",
  },
  {
    question: "Où récupérer ma voiture ?",
    answer:
      "Au point de vente, avec ses documents et ses clés. Aucune livraison à domicile n'est proposée pour le moment.",
  },
];

export const ABOUT_FAQ: FaqItem[] = [
  {
    question: "Que fait AXIS AUTO ?",
    answer: `AXIS AUTO vend des voitures neuves et d'occasion au Sénégal, recherche sur mesure le véhicule de ses clients (courtage), importe des véhicules depuis ${regions} et vend des pièces détachées.`,
  },
  {
    question: "Où se trouve AXIS AUTO ?",
    answer: "Au Sénégal. L'adresse du point de vente et les horaires figurent sur la page Contact.",
  },
  {
    question: "Comment sont présentés les véhicules ?",
    answer:
      "Chaque véhicule a une fiche détaillée avec sa référence, ses caractéristiques, son prix et sa disponibilité.",
  },
  {
    question: "Comment êtes-vous informé de l'avancement de votre dossier ?",
    answer:
      "Les réservations, demandes de courtage et importations ont un statut suivi et daté, consultable dans votre espace client.",
  },
  {
    question: "Comment nous joindre rapidement ?",
    answer: "Par WhatsApp ou par téléphone : un interlocuteur vous répond.",
  },
];
