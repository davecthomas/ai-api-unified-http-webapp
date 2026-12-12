import { ENDPOINTS, GROUPS } from "./registry";
import { route, summary, title } from "./meta";
import { readValues } from "@/stores/forms";
import { buildBody } from "@/lib/runner";

describe("the endpoint registry", () => {
  it("has unique ids, each in a known group", () => {
    const ids = ENDPOINTS.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    const groups = new Set(GROUPS.map((g) => g.id));
    for (const e of ENDPOINTS) expect(groups.has(e.group), e.id).toBe(true);
  });

  it("gives every endpoint a title, a summary, and a route", () => {
    for (const e of ENDPOINTS) {
      expect(title(e), e.id).toBeTruthy();
      expect(summary(e), e.id).toBeTruthy();
      expect(route(e).method, e.id).toMatch(/^(GET|POST|PUT|DELETE|WS|FLOW|VIEW)$/);
    }
  });

  it("builds a path and body from every form's defaults", () => {
    for (const e of ENDPOINTS.filter((x) => !x.screen)) {
      const values = readValues(e);
      expect(() => e.path?.(values), e.id).not.toThrow();
      if ((e.method || "POST") === "POST") expect(() => buildBody(e, values), e.id).not.toThrow();
    }
  });
});
