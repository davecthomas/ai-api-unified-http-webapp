// The response panel's state, and the imperative `pane` API screens write to.
//
// A request is one sequence of writes (pending, streaming, done) that several
// layers make. Its writers are the runner, a stream reader, a media downloader,
// and a screen's own renderer. A store they all write to keeps those layers
// independent of the panel that draws it.

import type { ReactNode } from "react";
import { create } from "zustand";
import { chipsFor, type Chip } from "@/lib/chips";
import type { ResponseHeaders } from "@/lib/http";
import { describe, HttpError } from "@/lib/errors";
import { requestRecord, type RequestRecord } from "@/lib/request-record";
import { parseJson } from "@/lib/format";
import type { Body } from "@/endpoints/types";

export type Tone = "idle" | "pending" | "ok" | "warn" | "err" | "muted";

export interface Phase {
  percent: number;
  detail: string;
  estimated?: boolean;
}

export interface Preview {
  id: string;
  url: string;
  mime: string;
  caption: string;
}

export interface SentRequest {
  method: string;
  path: string;
  body: Body | null;
  curl: string;
}

export interface ResponseState {
  tone: Tone;
  heading: string;
  httpStatus: number | null;
  ms: number | null;
  body: string;
  hint: string;
  chips: Chip[];
  extra: ReactNode | null;
  previews: Preview[];
  generate: Phase | null;
  transfer: Phase | null;
  request: SentRequest | null;
  /** The gateway's record of the request: its id and every provider call. */
  record: RequestRecord | null;
}

const EMPTY: ResponseState = {
  tone: "idle",
  heading: "",
  httpStatus: null,
  ms: null,
  body: "",
  hint: "",
  chips: [],
  extra: null,
  previews: [],
  generate: null,
  transfer: null,
  request: null,
  record: null,
};

export const useResponse = create<ResponseState>(() => ({ ...EMPTY }));

const set = useResponse.setState;

export function toneFor(status: number): Tone {
  if (status >= 200 && status < 300) return "ok";
  if (status >= 400 && status < 500) return "warn";
  return "err";
}

let previewSeq = 0;

export const pane = {
  /** Clears everything but the last request. */
  reset() {
    for (const p of useResponse.getState().previews) URL.revokeObjectURL(p.url);
    set({ ...EMPTY, request: useResponse.getState().request });
  },
  clear() {
    for (const p of useResponse.getState().previews) URL.revokeObjectURL(p.url);
    set({ ...EMPTY });
  },
  write(tone: Tone, heading: string, body?: string) {
    set(body === undefined ? { tone, heading } : { tone, heading, body });
  },
  /** A thrown error, as "<what> → <what went wrong>", with its text and what to do about it. */
  fail(what: string, error: unknown) {
    const failure = describe(error);
    const tone: Tone = failure.kind === "aborted" ? "muted" : error instanceof HttpError ? toneFor(error.status) : "err";
    const record = error instanceof HttpError ? requestRecord(parseJson(error.text), error.requestId) : null;
    set({ tone, heading: `${what} → ${failure.summary}`, body: failure.detail, hint: failure.hint, record });
  },
  status(tone: Tone, heading: string) {
    set({ tone, heading });
  },
  out(body: string) {
    set({ body });
  },
  hint(hint: string) {
    set({ hint });
  },
  result(httpStatus: number, ms: number) {
    set({ httpStatus, ms });
  },
  extra(node: ReactNode | null) {
    set({ extra: node });
  },
  /** The chips and the request's record, both read from one body. */
  chips(body: unknown, headers: Partial<ResponseHeaders> = {}) {
    set({ chips: chipsFor(body, headers), record: requestRecord(body, headers.requestId) });
  },
  request(request: SentRequest | null) {
    set({ request });
  },
  preview(blob: Blob, mime: string, caption: string): string {
    const url = URL.createObjectURL(blob);
    previewSeq += 1;
    set((s) => ({ previews: [...s.previews, { id: `p${previewSeq}`, url, mime, caption }] }));
    return url;
  },
  phase(which: "generate" | "transfer", phase: Phase | null) {
    set(which === "generate" ? { generate: phase } : { transfer: phase });
  },
};
