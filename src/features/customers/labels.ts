/** Libellés de l'historique commercial d'une fiche client (FA-112, FA-113). */

export { reservationStatusLabels } from "@/features/reservations/labels";

export const saleStatusLabels: Record<string, string> = {
  draft: "Brouillon",
  finalized: "Finalisée",
  cancelled: "Annulée",
};

export const messageChannelLabels: Record<string, string> = {
  web_form: "Formulaire du site",
  whatsapp: "WhatsApp",
  phone: "Téléphone",
  email: "E-mail",
  in_person: "En personne",
  other: "Autre",
};
