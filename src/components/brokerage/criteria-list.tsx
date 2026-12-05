import { countryLabel } from "@/features/vehicles/countries";
import {
  conditionLabels,
  fuelLabels,
  transmissionLabels,
  type FuelType,
  type Transmission,
  type VehicleCondition,
} from "@/features/vehicles/status";
import { formatPaymentAmount } from "@/features/payments/format";

/** Critères de recherche d'un client (courtage, importation), sans donnée interne. */
export function CriteriaList({
  brand,
  model,
  yearMin,
  yearMax,
  budgetMinor,
  budgetCurrency,
  condition,
  fuel,
  transmission,
  country,
  countryLabelText = "Pays de provenance",
}: {
  brand: string | null;
  model: string | null;
  yearMin: number | null;
  yearMax: number | null;
  budgetMinor: number | null;
  budgetCurrency: string | null;
  condition?: string | null;
  fuel?: string | null;
  transmission?: string | null;
  country: string | null;
  countryLabelText?: string;
}) {
  const years =
    yearMin && yearMax
      ? `${yearMin} à ${yearMax}`
      : yearMin
        ? `à partir de ${yearMin}`
        : yearMax
          ? `jusqu'à ${yearMax}`
          : null;
  const rows: [string, string | null][] = [
    ["Marque", brand],
    ["Modèle", model],
    ["Années", years],
    [
      "Budget",
      budgetMinor !== null && budgetCurrency
        ? formatPaymentAmount(budgetMinor, budgetCurrency)
        : null,
    ],
    ["État", condition ? (conditionLabels[condition as VehicleCondition] ?? condition) : null],
    ["Carburant", fuel ? (fuelLabels[fuel as FuelType] ?? fuel) : null],
    [
      "Transmission",
      transmission ? (transmissionLabels[transmission as Transmission] ?? transmission) : null,
    ],
    [countryLabelText, country ? countryLabel(country) : null],
  ];
  return (
    <dl className="grid gap-2 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-6">
      {rows
        .filter(([, v]) => v !== null)
        .map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
    </dl>
  );
}
