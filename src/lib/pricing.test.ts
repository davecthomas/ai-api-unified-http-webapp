import { freshToday, priceOf, priceSentence, tierPrice } from "./pricing";

describe("a price in the unit its provider bills", () => {
  it.each([
    [{ unit: "token", token_rates: { input_per_1m: "0.50", output_per_1m: "9.00" } }, "$0.50 in · $9 out per 1M tokens"],
    [{ unit: "character", token_rates: null, per_1m_characters_usd: "15.00" }, "$15 per 1M characters"],
    [{ unit: "minute", token_rates: null, per_minute_usd: "0.0045" }, "$0.0045 per minute"],
    [{ unit: "second", per_second_usd: "0.10" }, "$0.10 per second"],
    [{ unit: "image", per_image_usd: "0.04" }, "$0.04 per image"],
    [{ unit: "minute" }, ""],
    [null, ""],
    [undefined, ""],
  ])("%j", (pricing, line) => expect(priceOf(pricing)).toBe(line));

  it("adds an announced price and the day it starts", () => {
    const upcoming = { effective_date: "2027-01-01", token_rates: { input_per_1m: "1.00", output_per_1m: "18.00" } };
    expect(priceSentence({ token_rates: { input_per_1m: "0.50", output_per_1m: "9.00" }, upcoming })).toBe(
      "$0.50 in · $9 out per 1M tokens. From 2027-01-01: $1 in · $18 out",
    );
  });

  it("reads a tier with token rates or a price of its own", () => {
    expect(tierPrice({ label: "image", token_rates: { input_per_1m: "0.80", output_per_1m: null } })).toBe("$0.80 in per 1M tokens");
    expect(tierPrice({ label: "transcription", token_rates: null, per_unit_usd: "0.0045" })).toBe("$0.0045");
  });
});

it("keeps prices no longer than the UTC day they were read on", () => {
  const fresh = freshToday(30 * 60_000);
  const at = (iso: string) => fresh({ state: { dataUpdatedAt: Date.parse(iso) } });
  expect(at("2026-12-31T12:00:00Z")).toBe(30 * 60_000);
  expect(at("2026-12-31T23:50:00Z")).toBe(10 * 60_000);
});
