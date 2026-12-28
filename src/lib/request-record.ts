// The gateway's own record of a request (gateway 3.7.0): its id, every
// provider call it made, and what each cost. An answer and an error body
// carry it alike, so one reader serves both.

export interface RequestCall {
  call_id?: string | null;
  /** classifier: the router's own call; attempt: one that could have answered. */
  role?: string;
  provider_engine?: string | null;
  provider?: string | null;
  model?: string | null;
  provider_reported_model?: string | null;
  outcome?: string;
  error_type?: string | null;
  fallback_reason?: string | null;
  input_tokens?: number | null;
  output_tokens?: number | null;
  usd_cost?: string | null;
  billed?: boolean;
  /** The library estimated the tokens, and so the cost (gateway 3.10.0). */
  estimated?: boolean | null;
  served?: boolean;
  elapsed_ms?: number | null;
  route_tier?: string | null;
  batch_id?: string | null;
  unpriced_requests?: number | null;
}

export interface RequestRecord {
  requestId: string | null;
  operation: string | null;
  elapsedMs: number | null;
  reportedModel: string | null;
  responseId: string | null;
  usdTotal: string | null;
  usdWasted: string | null;
  usdClassifier: string | null;
  unpriced: number;
  estimated: number;
  calls: RequestCall[];
  /** Whether the answer listed its calls at all; without the list, their number is not known. */
  listed: boolean;
}

type Loose = Record<string, unknown>;
const text = (v: unknown) => (typeof v === "string" && v ? v : null);
const count = (v: unknown) => (typeof v === "number" ? v : 0);

/** The record in a body, or the id alone from the X-Request-Id header; null where a gateway sent neither. */
export function requestRecord(body: unknown, headerId?: string | null): RequestRecord | null {
  const top: Loose = body && typeof body === "object" && !Array.isArray(body) ? (body as Loose) : {};
  const outcome = (top.ai_api_unified ?? {}) as Loose; // OpenAI-compatible routes
  const at = (name: string) => top[name] ?? outcome[name];
  const calls = at("calls");
  const requestId = text(at("request_id")) ?? headerId ?? null;
  if (!requestId && !Array.isArray(calls)) return null;
  return {
    requestId,
    operation: text(at("request_operation")),
    elapsedMs: typeof at("request_elapsed_ms") === "number" ? (at("request_elapsed_ms") as number) : null,
    reportedModel: text(at("provider_reported_model")),
    responseId: text(at("provider_response_id")),
    usdTotal: text(at("usd_total")),
    usdWasted: text(at("usd_wasted")),
    usdClassifier: text(at("usd_classifier")),
    unpriced: count(at("unpriced_calls")),
    estimated: count(at("estimated_calls")),
    calls: Array.isArray(calls) ? (calls as RequestCall[]) : [],
    listed: Array.isArray(calls),
  };
}

/** What a call cost, in words: a price, free, or a charge of unknown size. */
export function callCost(call: RequestCall): { usd: string | null; state: "priced" | "free" | "unknown" } {
  if (call.usd_cost !== null && call.usd_cost !== undefined) return { usd: call.usd_cost, state: "priced" };
  return { usd: null, state: call.billed === false ? "free" : "unknown" };
}

/** A job or batch that has not finished has no cost yet, which is not the same as an unknown one. */
export function unfinished(body: unknown): boolean {
  const status = body && typeof body === "object" ? (body as Loose).status : null;
  return (
    typeof status === "string" &&
    /^(queued|pending|running|in_progress|processing|validating|submitted|finalizing|cancel+ing)$/i.test(status)
  );
}
