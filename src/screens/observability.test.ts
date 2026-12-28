import { priced } from "./observability";

it("counts a failure the provider billed, and not one it did not", () => {
  expect(priced({ usd_cost: "0.001", usd_total: "0.001" })).toBe(true);
  expect(priced({ usd_cost: "0", usd_total: "0" })).toBe(true);
  expect(priced({ usd_cost: null, usd_total: "0.0018" })).toBe(true);
  expect(priced({ usd_cost: null, usd_total: "0" })).toBe(false);
  expect(priced({ usd_cost: null, usd_total: null })).toBe(false);
});
