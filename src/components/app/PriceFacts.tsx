// A model's price in full: today's, one the provider has announced, and the
// rates that apply under a condition.

import { CalendarClock } from "lucide-react";
import { priceOf, tierPrice, upcomingPrice, type ModelPricing } from "@/lib/pricing";

/** `undefined` is a gateway that sent no price field; null is a model with no price on record. */
export function PriceFacts({ pricing }: { pricing: unknown }) {
  if (pricing === undefined) return null;
  const price = pricing as ModelPricing | null;
  const now = priceOf(price);
  const next = upcomingPrice(price);
  const tiers = (price?.tiers ?? []).map((t) => ({ label: t.label, price: tierPrice(t) })).filter((t) => t.price);
  return (
    <div className="space-y-1.5 rounded-lg border bg-card/40 p-3 text-xs">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-muted-foreground">Price</span>
        <span className="text-[13px] font-medium">{now || "none on record, so a call's cost reads unknown"}</span>
      </p>
      {next && (
        <p className="flex items-start gap-1.5 text-amber-600 dark:text-amber-400">
          <CalendarClock className="mt-px size-3.5 shrink-0" />
          {next}
        </p>
      )}
      {tiers.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
          {tiers.map((t) => (
            <div key={t.label} className="contents">
              <dt className="font-mono text-muted-foreground">{t.label}</dt>
              <dd>{t.price}</dd>
            </div>
          ))}
        </dl>
      )}
      {price?.notes && <p className="text-muted-foreground">{price.notes}</p>}
    </div>
  );
}
