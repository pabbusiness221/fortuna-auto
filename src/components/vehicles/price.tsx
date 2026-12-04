import { cn } from "@/lib/utils";
import { formatMoney, type CurrencyFormat } from "@/utils/money";

/** Prix d'un véhicule, dans sa devise d'origine (aucune conversion implicite). */
interface PriceProps {
  amountMinor: bigint | number;
  currency: CurrencyFormat;
  className?: string;
}

export function Price({ amountMinor, currency, className }: PriceProps) {
  return (
    <span
      className={cn(
        "font-display text-lg font-extrabold whitespace-nowrap tabular-nums",
        className,
      )}
    >
      {formatMoney(amountMinor, currency)}
    </span>
  );
}
