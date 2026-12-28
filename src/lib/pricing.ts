// What a model costs, in the unit its provider bills. From gateway 3.10.0 a
// price is given in full wherever a response has one; before that only token
// rates were, and a missing field here means the gateway did not say.

export interface TokenRates {
  input_per_1m: string;
  output_per_1m?: string | null;
  audio_input_per_1m?: string | null;
  reasoning_per_1m?: string | null;
}

/** A rate that applies under one condition, such as a long prompt. */
export interface PricingTier {
  label: string;
  above_input_tokens?: number | null;
  token_rates?: TokenRates | null;
  per_unit_usd?: string | null;
}

export interface ModelPricing {
  /** token, character, minute, second, or image. */
  unit?: string;
  token_rates?: TokenRates | null;
  per_1m_characters_usd?: string | null;
  per_minute_usd?: string | null;
  per_second_usd?: string | null;
  per_image_usd?: string | null;
  tiers?: PricingTier[] | null;
  /** Rates the provider has announced, and the UTC day they start. */
  upcoming?: { effective_date: string; token_rates: TokenRates } | null;
  notes?: string | null;
}

// Enough places for a price per minute, which can be under half a cent.
const dollars = (s: string) =>
  `$${Number(s).toLocaleString("en", { minimumFractionDigits: Number.isInteger(Number(s)) ? 0 : 2, maximumFractionDigits: 6 })}`;

const set = (v: string | null | undefined): v is string => v !== null && v !== undefined && v !== "";

function rates({ input_per_1m, output_per_1m, audio_input_per_1m, reasoning_per_1m }: TokenRates): string {
  return [
    `${dollars(input_per_1m)} in`,
    set(output_per_1m) && `${dollars(output_per_1m)} out`,
    set(audio_input_per_1m) && `${dollars(audio_input_per_1m)} audio in`,
    set(reasoning_per_1m) && `${dollars(reasoning_per_1m)} thinking`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function priceLine(input?: string | null, output?: string | null): string {
  return set(input) ? `${rates({ input_per_1m: input, output_per_1m: output })} per 1M tokens` : "";
}

/** The price in one line, or "" when there is none to show. */
export function priceOf(pricing: ModelPricing | null | undefined): string {
  if (!pricing) return "";
  if (pricing.token_rates) return `${rates(pricing.token_rates)} per 1M tokens`;
  if (set(pricing.per_1m_characters_usd)) return `${dollars(pricing.per_1m_characters_usd)} per 1M characters`;
  if (set(pricing.per_minute_usd)) return `${dollars(pricing.per_minute_usd)} per minute`;
  if (set(pricing.per_second_usd)) return `${dollars(pricing.per_second_usd)} per second`;
  if (set(pricing.per_image_usd)) return `${dollars(pricing.per_image_usd)} per image`;
  return "";
}

/** A price the provider has announced, and its first day; "" with none. */
export function upcomingPrice(pricing: ModelPricing | null | undefined): string {
  const next = pricing?.upcoming;
  return next ? `From ${next.effective_date}: ${rates(next.token_rates)}` : "";
}

/** Today's price and any announced one, as sentences for a description. */
export function priceSentence(pricing: ModelPricing | null | undefined): string {
  return [priceOf(pricing), upcomingPrice(pricing)].filter(Boolean).join(". ");
}

/** A tier in words. Its per-unit price is per whatever its label or the notes name. */
export function tierPrice(tier: PricingTier): string {
  if (tier.token_rates) return `${rates(tier.token_rates)} per 1M tokens`;
  return set(tier.per_unit_usd) ? dollars(tier.per_unit_usd) : "";
}

const DAY = 86_400_000;

/** The UTC day, for keeping what holds prices no longer than they do. */
export const utcDay = (now = Date.now()) => Math.floor(now / DAY);

/**
 * How long a query that holds prices stays fresh: `most` at the longest, and
 * never past the end of the UTC day it was read on, when a price can change.
 */
export const freshToday = (most: number) => (query: { state: { dataUpdatedAt: number } }) => {
  const read = query.state.dataUpdatedAt;
  return Math.min(most, (utcDay(read) + 1) * DAY - read);
};
