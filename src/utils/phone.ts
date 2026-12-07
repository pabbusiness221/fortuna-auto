/**
 * Normalisation des numéros de téléphone au format E.164 (FA-184, FA-177).
 *
 * Règle : un numéro sénégalais saisi sans indicatif (9 chiffres commençant
 * par 7 pour les mobiles, 3 pour les fixes) reçoit l'indicatif +221.
 * Un numéro déjà international (+XXX ou 00XXX) est conservé.
 */

const SENEGAL_COUNTRY_CODE = "221";
const SENEGAL_NATIONAL_NUMBER = /^[37]\d{8}$/;
const E164 = /^\+[1-9]\d{7,14}$/;

/** Retourne le numéro au format E.164, ou `null` s'il est invalide. */
export function toE164(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;

  const hasPlus = trimmed.startsWith("+");
  let digits = trimmed.replace(/\D/g, "");

  if (!hasPlus && digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (!hasPlus && SENEGAL_NATIONAL_NUMBER.test(digits)) {
    digits = SENEGAL_COUNTRY_CODE + digits;
  } else if (!hasPlus) {
    return null;
  }

  const candidate = `+${digits}`;
  return E164.test(candidate) ? candidate : null;
}

export function isE164(value: string): boolean {
  return E164.test(value);
}

/**
 * Lien WhatsApp « click to chat » construit depuis un numéro E.164.
 * Le message éventuel est encodé dans l'URL.
 */
export function whatsappLink(e164: string, message?: string): string {
  if (!isE164(e164)) {
    throw new Error(`Numéro non conforme E.164 : ${e164}`);
  }
  const base = `https://wa.me/${e164.slice(1)}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

/** Lien d'appel `tel:` depuis un numéro E.164. */
export function telLink(e164: string): string {
  if (!isE164(e164)) {
    throw new Error(`Numéro non conforme E.164 : ${e164}`);
  }
  return `tel:${e164}`;
}

/**
 * Affichage local d'un numéro sénégalais, au format national en usage au Sénégal
 * (groupes 2-3-2-2) : « 78 181 30 43 » (FA-239).
 */
export function formatSenegalDisplay(e164: string): string {
  const national = e164.startsWith(`+${SENEGAL_COUNTRY_CODE}`)
    ? e164.slice(SENEGAL_COUNTRY_CODE.length + 1)
    : null;
  if (!national || !SENEGAL_NATIONAL_NUMBER.test(national)) return e164;
  return `${national.slice(0, 2)} ${national.slice(2, 5)} ${national.slice(5, 7)} ${national.slice(7)}`;
}
