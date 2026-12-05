import type { Permission } from "@/features/auth/permissions";
import { PURCHASE_CURRENCIES, minorToDecimalString } from "@/utils/money";

/**
 * Export tableur (FA-132) : CSV lisible directement par Excel en français (UTF-8 avec BOM,
 * séparateur « ; », virgule décimale). Aucune dépendance : le format est simple et sûr.
 */

export const EXPORT_TYPES = ["ventes", "depenses", "paiements"] as const;
export type ExportType = (typeof EXPORT_TYPES)[number];

export const EXPORT_LABELS: Record<ExportType, string> = {
  ventes: "Ventes",
  depenses: "Dépenses",
  paiements: "Paiements",
};

/** Permission (niveau lecture) exigée par chaque export ; la RLS filtre en plus les lignes. */
export const EXPORT_PERMISSIONS: Record<ExportType, Permission> = {
  ventes: "sales",
  depenses: "expenses",
  paiements: "payments_record",
};

export function isExportType(value: string): value is ExportType {
  return (EXPORT_TYPES as readonly string[]).includes(value);
}

/** Plafond d'un export (au-delà, réduire la période). */
export const EXPORT_MAX_ROWS = 5000;

export type Cell = string | number | null | undefined;

/**
 * Échappe une cellule. Une valeur commençant par = + - @ (ou une tabulation) serait lue comme
 * une formule par le tableur (injection de formule) : elle est préfixée d'une apostrophe.
 */
export function csvCell(value: Cell): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  const plainNumber = /^-?\d+(,\d+)?$/.test(text);
  if (typeof value === "string" && !plainNumber && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(header: readonly string[], rows: readonly (readonly Cell[])[]): string {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(";"));
  return `﻿${lines.join("\r\n")}\r\n`;
}

/** Montant exact au format français du tableur : 1234567,89 (jamais de flottant). */
export function csvAmount(amountMinor: number | string | bigint | null, currency: string): string {
  if (amountMinor === null) return "";
  const decimals = PURCHASE_CURRENCIES[currency as keyof typeof PURCHASE_CURRENCIES]?.decimals ?? 0;
  return minorToDecimalString(BigInt(amountMinor), decimals).replace(".", ",");
}

export function exportFilename(type: ExportType, from: string, to: string): string {
  return `fortuna-auto-${type}-${from}-${to}.csv`;
}
