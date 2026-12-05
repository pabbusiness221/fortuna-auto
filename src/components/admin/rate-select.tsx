import { NativeSelect } from "@/components/ui/native-select";
import type { ExchangeRate } from "@/features/imports/reference-queries";

/** Taux enregistrés proposés pour une conversion figée (dans un sens ou dans l'autre). */
export type RateOption = Pick<
  ExchangeRate,
  "id" | "base_currency" | "quote_currency" | "rate" | "rate_date"
>;

export function rateLabel(r: RateOption) {
  return `1 ${r.base_currency} = ${r.rate} ${r.quote_currency} (${r.rate_date})`;
}

export function RateSelect({
  id,
  name,
  rates,
  defaultValue,
  describedBy,
}: {
  id: string;
  name: string;
  rates: RateOption[];
  defaultValue?: string;
  describedBy?: string;
}) {
  return (
    <NativeSelect
      id={id}
      name={name}
      defaultValue={defaultValue ?? ""}
      aria-describedby={describedBy}
    >
      <option value="">Sans conversion</option>
      {rates.map((r) => (
        <option key={r.id} value={r.id}>
          {rateLabel(r)}
        </option>
      ))}
    </NativeSelect>
  );
}
