import { attributionHeadersOf, checkTag, problemsOf, tagsOf, type ContextValues } from "./context";

const base: ContextValues = {
  customers: "cus_acme",
  projects: "support-bot",
  customer: "",
  project: "",
  extra: "",
  mirror: false,
  profile: "",
  purpose: "",
  callerId: "",
  sessionId: "",
  workflowId: "",
  teamId: "",
  projectId: "",
};

describe("tags", () => {
  it("sends the customer and project as tags, plus name=value extras", () => {
    expect(tagsOf({ ...base, customer: "cus_acme", project: "support-bot", extra: "feature=summaries, ab_bucket=b" })).toEqual({
      customer_id: "cus_acme",
      project_name: "support-bot",
      feature: "summaries",
      ab_bucket: "b",
    });
  });
  it("sends nothing when nothing is set", () => {
    expect(tagsOf(base)).toBeNull();
  });
  it("finds the names and values the gateway refuses", () => {
    expect(checkTag("Bad-Name", "x")).toMatch(/lowercase/);
    expect(checkTag("ok", " ")).toMatch(/blank/);
    expect(checkTag("ok", "x".repeat(129))).toMatch(/128/);
    expect(problemsOf({ ...base, extra: "Feature=x" })).toHaveLength(1);
  });
});

describe("attribution headers", () => {
  it("mirrors the customer and project only when asked", () => {
    const v = { ...base, customer: "cus_acme", project: "support-bot" };
    expect(attributionHeadersOf(v)).toEqual({});
    expect(attributionHeadersOf({ ...v, mirror: true })).toEqual({ "X-Caller-Id": "cus_acme", "X-Project-Id": "support-bot" });
  });
});
