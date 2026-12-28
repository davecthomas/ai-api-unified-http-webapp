// Every call the console makes, kept in the browser.
//
// The gateway writes cost events to a sink a browser cannot read, and its
// rollups never group by tag. So the console keeps its own record of each
// call, with the tags it sent and the cost the response reported.
// Observability filters and totals it by customer and project. It is the
// console's view, not the gateway's: a call made elsewhere is not in it.

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { unfinished } from "@/lib/request-record";

const LIMIT = 2000;
export const SESSION = Date.now();

export interface LedgerEntry {
  ts: number;
  session: number;
  endpoint: string;
  label: string;
  path: string;
  status: number;
  ms: number;
  stream?: boolean;
  customer_id: string | null;
  project_name: string | null;
  tags: Record<string, string> | null;
  engine?: string | null;
  model?: string | null;
  usd_cost?: string | number | null;
  usd_total?: string | number | null;
  /** Some of the cost was priced from estimated tokens. */
  estimated?: boolean;
  usd_saved?: string | number | null;
  tokens?: number | null;
  cache_hit?: boolean;
  fallback?: boolean;
  error?: string | null;
  /** The gateway's id for the request: request_id in its cost event. */
  request_id?: string | null;
  /** The provider charged for something the gateway could not price. */
  unpriced?: boolean;
}

interface LedgerState {
  entries: LedgerEntry[];
  record: (entry: Omit<LedgerEntry, "ts" | "session">) => void;
  clear: () => void;
}

export const useLedger = create<LedgerState>()(
  persist(
    (set) => ({
      entries: [],
      record: (entry) => set((s) => ({ entries: [...s.entries, { ts: Date.now(), session: SESSION, ...entry }].slice(-LIMIT) })),
      clear: () => set({ entries: [] }),
    }),
    { name: "console.ledger", partialize: (s) => ({ entries: s.entries }) },
  ),
);

type Body = Record<string, unknown> & {
  usage?: Record<string, number>;
  ai_api_unified?: Record<string, unknown>;
};

function tokensOf(body: Body): number | null {
  const usage = body.usage;
  if (!usage) return null;
  if (usage.total_tokens) return usage.total_tokens;
  const sum = (usage.input_tokens || 0) + (usage.output_tokens || 0);
  return sum || null;
}

// A null cost with a price beside it on no other field is unknown, not free.
// A failure carries unpriced_calls only when it reached a provider, and a job
// still running has no cost yet.
function isUnpriced(body: Body, outcome: Record<string, unknown>): boolean {
  const unpriced = body.unpriced_calls ?? outcome.unpriced_calls;
  if (typeof unpriced === "number") return unpriced > 0;
  if (body.error || unfinished(body)) return false;
  const held = "usd_cost" in body ? body : outcome;
  return "usd_cost" in held && (held.usd_total ?? held.usd_cost ?? null) === null;
}

// What the record needs, out of whatever a route returned. Routes name these
// fields the same way where they have them, so one reader serves all.
export function summarize(raw: unknown): Partial<LedgerEntry> {
  if (!raw || typeof raw !== "object") return {};
  const body = raw as Body;
  const outcome = (body.ai_api_unified || {}) as Record<string, unknown>; // OpenAI-compatible routes
  const err = body.error as unknown;
  const detail = body.detail as unknown;
  return {
    engine: (body.engine as string) || (outcome.engine as string) || null,
    model: (outcome.model as string) || (body.model as string) || null,
    usd_cost: (body.usd_cost ?? outcome.usd_cost ?? null) as string | null,
    usd_total: (body.usd_total ?? outcome.usd_total ?? null) as string | null,
    usd_saved: (body.usd_saved ?? null) as string | null,
    request_id: ((body.request_id ?? outcome.request_id ?? null) as string | null) || null,
    unpriced: isUnpriced(body, outcome),
    estimated: Number(body.estimated_calls ?? outcome.estimated_calls ?? 0) > 0,
    tokens: tokensOf(body),
    cache_hit: body.cache_hit === true,
    fallback: body.served_by_fallback === true || outcome.served_by_fallback === true,
    // OpenAI-compatible routes answer errors in OpenAI's format, an object.
    error:
      (err && typeof err === "object"
        ? (err as Record<string, string>).code || (err as Record<string, string>).type || "error"
        : (err as string)) ||
      (detail && typeof detail === "object" ? ((detail as Record<string, string>).error ?? null) : null) ||
      null,
  };
}
