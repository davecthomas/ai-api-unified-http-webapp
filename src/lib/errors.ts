// What went wrong, in words a reader can act on. Every screen reports a
// failure through here, so a refused connection or a page that lost its dev
// server reads the same wherever it happens.

import { connection } from "@/stores/connection";
import { explain } from "@/lib/explain";
import { parseJson } from "@/lib/format";

/** A response that was not 2xx, kept whole so a hint and the retry policy can read it. */
export class HttpError extends Error {
  readonly status: number;
  readonly text: string;
  /** How long the server asked the caller to wait (Retry-After), or null. */
  readonly retryAfterMs: number | null;

  constructor(status: number, text: string, { retryAfterMs = null, message }: { retryAfterMs?: number | null; message?: string } = {}) {
    const detail = errorDetail(parseJson(text)) || text;
    super(message ?? `HTTP ${status}${detail ? `: ${detail}` : ""}`);
    this.name = "HttpError";
    this.status = status;
    this.text = text;
    this.retryAfterMs = retryAfterMs;
  }

  static async from(response: Response, message?: string): Promise<HttpError> {
    const text = await response.text().catch(() => "");
    return new HttpError(response.status, text, { retryAfterMs: parseRetryAfter(response.headers.get("retry-after")), message });
  }
}

/**
 * The gateway's own words for a failure: FastAPI's `detail`, an `error`, or a
 * `message`, any of which may itself be an object holding one. A validation
 * list comes back as JSON rather than "[object Object]".
 */
export function errorDetail(body: unknown): string {
  if (typeof body === "string") return body;
  if (!body || typeof body !== "object" || Array.isArray(body)) return "";
  const held = body as Record<string, unknown>;
  const value = held.detail ?? held.error ?? held.message;
  if (typeof value === "string") return value;
  if (value && typeof value === "object") return errorDetail(value) || JSON.stringify(value);
  return "";
}

/** Retry-After as milliseconds: delta-seconds or an HTTP date (RFC 9110 §10.2.3). */
export function parseRetryAfter(value: string | null, now = Date.now()): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed) * 1000;
  const date = Date.parse(trimmed);
  return Number.isNaN(date) ? null : Math.max(0, date - now);
}

/**
 * - load: the page could not fetch its own code (a screen, a chunk, the audio
 *   worklet). Its server stopped, or a deploy replaced the files.
 * - network: the service did not answer. A browser reports a refused
 *   connection and a CORS refusal the same way, so the hint names both.
 * - aborted: the caller stopped it.
 * - http: the service answered with a failure status.
 */
export type FailureKind = "load" | "network" | "aborted" | "http" | "other";

// Chrome, Firefox, and Safari word a failed dynamic import differently; the
// worklet and CSS preload failures are the same failure by another route.
const LOAD =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Failed to load worklet module script|Unable to preload CSS/i;
// fetch() rejects with a TypeError worded per browser.
const NETWORK = /^(Failed to fetch|NetworkError when attempting to fetch resource\.?|Load failed|Network request failed)$/i;

export function kindOf(error: unknown): FailureKind {
  if (error instanceof HttpError) return "http";
  const name = error instanceof Error || error instanceof DOMException ? error.name : "";
  const message = error instanceof Error || error instanceof DOMException ? error.message : String(error);
  // Before the abort check: a worklet that fails to load is an AbortError.
  if (LOAD.test(message)) return "load";
  if (name === "AbortError") return "aborted";
  if (name === "TimeoutError" || (error instanceof TypeError && NETWORK.test(message))) return "network";
  return "other";
}

export interface Failure {
  kind: FailureKind;
  /** A few words for a heading: "no answer from the service". */
  summary: string;
  /** The error's own text, for anyone debugging. */
  detail: string;
  /** What to do about it, or "". */
  hint: string;
}

export function describe(error: unknown): Failure {
  const kind = kindOf(error);
  const detail = error instanceof Error || error instanceof DOMException ? error.message : String(error);
  switch (kind) {
    case "load":
      return { kind, summary: "the page could not load its own code", detail, hint: loadHint() };
    case "network":
      return {
        kind,
        summary: "no answer from the service",
        detail,
        hint: `Is the service running at ${connection.base()}, and does its HTTP_CORS_ORIGINS admit ${location.origin}?`,
      };
    case "aborted":
      return { kind, summary: "stopped", detail, hint: "" };
    case "http": {
      const { status, text } = error as HttpError;
      return { kind, summary: `HTTP ${status}`, detail, hint: explain(status, text) };
    }
    default:
      return { kind, summary: "failed", detail, hint: "" };
  }
}

/** One line for a toast, a chat bubble, or a table cell. */
export function failureLine(error: unknown): string {
  const { kind, summary, detail, hint } = describe(error);
  if (kind === "aborted") return summary;
  if (kind === "load" || kind === "network") return `${summary}. ${hint}`;
  return detail;
}

function loadHint(): string {
  return import.meta.env.DEV
    ? `It is served by the dev server at ${location.origin}: if that stopped, start it again with \`make serve\`, then reload the page.`
    : "The console was updated since this page opened, or the connection dropped. Reload the page.";
}

/** Whether this page's own server answers, to tell a stopped server from a stale page. */
export async function originAnswers(): Promise<boolean> {
  try {
    await fetch(`${location.origin}/`, { method: "HEAD", cache: "no-store" });
    return true;
  } catch {
    return false;
  }
}
