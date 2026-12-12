import { compareVersions, kb, parseJson, usd } from "./format";

describe("usd", () => {
  it("shows sub-cent costs to three significant figures", () => {
    expect(usd("0.0000317")).toBe("$0.0000317");
    expect(usd("0.000123456")).toBe("$0.000123");
  });
  it("trims trailing zeros above a cent", () => {
    expect(usd("1.5000")).toBe("$1.5");
    expect(usd(2)).toBe("$2");
  });
  it("reads zero and absent values plainly", () => {
    expect(usd("0")).toBe("$0");
    expect(usd(null)).toBe("");
    expect(usd("")).toBe("");
  });
  it("passes through what is not a number", () => {
    expect(usd("n/a")).toBe("n/a");
  });
});

describe("compareVersions", () => {
  it("orders by major, minor, patch numerically", () => {
    expect(compareVersions("1.45.3", "1.45.4")).toBeLessThan(0);
    expect(compareVersions("1.45.10", "1.45.4")).toBeGreaterThan(0);
    expect(compareVersions("2.0", "2.0.0")).toBe(0);
  });
});

describe("kb and parseJson", () => {
  it("formats sizes", () => {
    expect(kb(2048)).toBe("2 kB");
    expect(kb(3 * 1048576)).toBe("3.0 MB");
  });
  it("returns null for text that is not JSON", () => {
    expect(parseJson("{oops")).toBeNull();
    expect(parseJson<{ a: number }>('{"a":1}')).toEqual({ a: 1 });
  });
});
