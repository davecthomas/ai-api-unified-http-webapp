// The IDs this console has been handed back: artifacts, batches, video jobs,
// run grants, user tokens, model profiles. A field that addresses one of
// them offers these as choices, so nobody copies an ID out of a JSON body.

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Body } from "@/endpoints/types";

export type RecentKind = "artifact" | "batch" | "video" | "run" | "user" | "profile";

export interface Recent {
  kind: RecentKind;
  id: string;
  /** What it is, for a person: "image · a red bicycle" or "claude · 3 rows". */
  label: string;
  ts: number;
  /** Other fields the ID needs beside it, such as a batch's engine. */
  fills?: Record<string, string>;
}

const PER_KIND = 25;

interface RecentsState {
  items: Recent[];
  add: (item: Omit<Recent, "ts">) => void;
  clear: () => void;
}

export const useRecents = create<RecentsState>()(
  persist(
    (set) => ({
      items: [],
      add: (item) =>
        set((s) => {
          const others = s.items.filter((r) => !(r.kind === item.kind && r.id === item.id));
          const next = [{ ...item, ts: Date.now() }, ...others];
          const counts = new Map<RecentKind, number>();
          const kept = next.filter((r) => {
            const n = counts.get(r.kind) ?? 0;
            counts.set(r.kind, n + 1);
            return n < PER_KIND;
          });
          return { items: kept };
        }),
      clear: () => set({ items: [] }),
    }),
    { name: "console.recents", partialize: (s) => ({ items: s.items }) },
  ),
);

const str = (v: unknown) => (typeof v === "string" && v ? v : null);
const clip = (v: unknown) => String(v ?? "").slice(0, 60);

/** Keep whatever a successful response hands back that a later call addresses. */
export function noteRecents(endpoint: string, body: Body | null, values: Record<string, unknown> = {}) {
  if (!body) return;
  const add = useRecents.getState().add;
  const artifact = (ref: unknown, label: string) => {
    const id = str((ref as Body | null)?.artifact_id);
    if (id) add({ kind: "artifact", id, label });
  };
  switch (endpoint) {
    case "images":
      for (const ref of (body.artifacts as Body[]) || []) artifact(ref, `image · ${clip(values.prompt)}`);
      break;
    case "speech":
    case "speech-dialogue":
      if (body.speaker_voices) {
        artifact(body.artifact, `dialogue · ${Object.keys(body.speaker_voices as Body).join(" and ")}`);
        break;
      }
      artifact(body.artifact, `speech · ${String(body.voice_id || values.voice_id || "default voice")} · ${clip(values.text)}`);
      break;
    case "videos": {
      const id = str(body.job_id);
      if (id) add({ kind: "video", id, label: `video · ${clip(values.prompt)}` });
      for (const ref of (body.artifacts as Body[]) || []) artifact(ref, `video · ${clip(values.prompt)}`);
      break;
    }
    case "batch-submit": {
      const id = str(body.batch_id) || str(body.id);
      const engine = String(values.engine ?? "");
      const model = String(values.model ?? "");
      const rows = Array.isArray(values.requests) ? values.requests.length : null;
      if (id)
        add({
          kind: "batch",
          id,
          label: [engine, model, rows ? `${rows} rows` : ""].filter(Boolean).join(" · "),
          fills: { engine, model },
        });
      break;
    }
    case "grant-issue": {
      const id = str(body.run_id) || str(values.run_id);
      if (id) add({ kind: "run", id, label: `spend limit $${String(body.spend_limit_usd ?? values.spend_limit_usd ?? "?")}` });
      break;
    }
    case "user-token": {
      const id = str(body.user_id) || str(values.user_id);
      if (id) add({ kind: "user", id, label: `token for ${((values.capabilities as string[]) || []).join(", ") || "completions"}` });
      break;
    }
    case "profile-put": {
      const id = str(values.profile_id);
      if (id) add({ kind: "profile", id, label: "model profile" });
      break;
    }
  }
}
