import { explain } from "./explain";

const body = (value: object) => JSON.stringify(value);

describe("explaining a 400", () => {
  it("says a bare detail came from the gateway's own checks", () => {
    expect(explain(400, body({ detail: "builtin_tools: 'web_search' is listed twice." }))).toMatch(/built-in tool/);
    expect(explain(400, body({ detail: "conversation_token does not match the history" }))).toMatch(/gateway's own checks/);
  });

  it("says a provider_rejected_request came from the provider", () => {
    expect(explain(400, body({ error: "provider_rejected_request", detail: "Invalid value: 'text'." }))).toMatch(/provider refused/);
  });

  it("leaves a coded 400 it has no line for unexplained", () => {
    expect(explain(400, body({ error: "something_new", detail: "x" }))).toBe("");
  });

  it("matches built-in tool refusals by their code", () => {
    expect(explain(403, body({ error: "builtin_tool_denied", builtin_tool: "web_fetch" }))).toMatch(/turns this built-in tool off/);
    expect(explain(403, body({ error: "model_denied" }))).toMatch(/denies the model/);
    expect(explain(502, body({ error: "turn_paused" }))).toMatch(/paused/);
    expect(explain(403, body({ detail: "builtin_tools: this user token does not allow the advisor model claude:claude-opus-5." }))).toMatch(
      /token's models list leaves out the advisor/,
    );
  });
});
