import { errorCode, explain } from "./explain";

const body = (value: object) => JSON.stringify(value);

describe("errorCode", () => {
  it("reads the gateway's code, OpenAI's shape, and nothing else", () => {
    expect(errorCode(body({ error: "model_retired", detail: "x" }))).toBe("model_retired");
    expect(errorCode(body({ error: { code: "invalid_request", message: "x" } }))).toBe("invalid_request");
    expect(errorCode(body({ detail: "x" }))).toBe("");
    expect(errorCode("<html>")).toBe("");
  });
});

describe("explaining a failure", () => {
  it("branches on the code, whatever the detail says", () => {
    expect(explain(400, body({ error: "provider_rejected_request", detail: "builtin_tool" }))).toMatch(/provider refused/);
    expect(explain(400, body({ error: "model_retired", detail: "x" }))).toMatch(/shut this model down/);
    expect(explain(400, body({ error: "invalid_tags", detail: "x" }))).toMatch(/Acting as/);
    expect(explain(403, body({ error: "builtin_tool_denied", builtin_tool: "web_fetch" }))).toMatch(/turns this built-in tool off/);
    expect(explain(403, body({ error: "model_denied" }))).toMatch(/denies the model/);
    expect(explain(502, body({ error: "turn_paused" }))).toMatch(/paused/);
    expect(explain(402, body({ error: "run_grant_spend_limit" }))).toMatch(/spent its limit/);
  });

  it("says invalid_request came from the gateway's own checks", () => {
    expect(explain(400, body({ error: "invalid_request", detail: "conversation_token does not match" }))).toMatch(/gateway's own checks/);
    expect(explain(400, body({ error: "invalid_request", detail: "builtin_tools: 'web_search' is listed twice." }))).toMatch(
      /built-in tool/,
    );
    expect(explain(422, body({ error: "invalid_request", detail: [{ loc: ["body", "engine"], msg: "Field required" }] }))).toMatch(
      /lists each field/,
    );
  });

  it("still explains a gateway before 2.5.0, whose own checks sent a bare detail", () => {
    expect(explain(400, body({ detail: "conversation_token does not match the history" }))).toMatch(/gateway's own checks/);
  });

  it("tells apart the causes that share forbidden", () => {
    expect(
      explain(403, body({ error: "forbidden", detail: "builtin_tools: this user token does not allow the advisor model claude:x." })),
    ).toMatch(/leaves out the advisor/);
    expect(explain(403, body({ error: "forbidden", detail: "This route needs an admin key." }))).toMatch(/admin key/);
    expect(explain(403, body({ error: "forbidden", detail: "no" }))).toMatch(/does not open this route/);
  });

  it("says why a batch id is not found, and why batches are off", () => {
    expect(explain(404, body({ error: "not_found", detail: "No such batch." }))).toMatch(/only for the app that submitted it/);
    expect(explain(503, body({ error: "service_unavailable", detail: "Batches are off: set HTTP_USER_TOKEN_SECRETS" }))).toMatch(
      /signs batch ids/,
    );
  });

  it("leaves a code it has no line for unexplained", () => {
    expect(explain(400, body({ error: "something_new", detail: "x" }))).toBe("");
  });
});

it("says speech ended early, only where the call was speech", () => {
  const early = body({
    error: "provider_error",
    detail: "Gemini API TTS model x ended the speech early (MAX_TOKENS); its audio is incomplete.",
  });
  expect(explain(502, early, { speech: true })).toMatch(/stopped before the end of the text/);
  expect(explain(502, early)).toBe("");
  expect(explain(502, body({ error: "provider_error", detail: "HTTP 500" }), { speech: true })).toBe("");
  expect(explain(422, body({ error: "provider_refused" }), { speech: true })).toMatch(/refused to speak/);
  expect(explain(422, body({ error: "provider_refused" }))).toMatch(/declined to answer/);
  expect(explain(200, body({ error: "stream_failed" }), { speech: true })).toMatch(/not the whole text/);
});
