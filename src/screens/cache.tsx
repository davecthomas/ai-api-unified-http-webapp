// GET /v1/admin/cache drawn as stat cards and tables: the counters per
// operation, then the live entries. Metadata only: the gateway never returns a
// prompt or an answer from here. Both describe the worker that answered.

import { DataTable } from "@/components/app/DataTable";
import { Note, Section } from "@/components/app/Section";
import { Stat, StatGrid } from "@/components/app/Stat";
import { usd } from "@/lib/format";
import type { Body } from "@/endpoints/types";

const ago = (iso: string) => {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  return s < 90 ? `${Math.round(s)} s ago` : s < 5400 ? `${Math.round(s / 60)} min ago` : `${(s / 3600).toFixed(1)} h ago`;
};
const left = (s: number) => (s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);
const rate = (hits: number, misses: number) => (hits + misses ? `${Math.round((hits / (hits + misses)) * 100)}%` : "–");

interface Counters {
  hits: number;
  misses: number;
  usd_saved: string;
}
interface Entry {
  operation: string;
  engine?: string;
  model?: string;
  created_at: string;
  expires_in_seconds: number;
  usd: string;
  bytes: number;
}

export function cacheTables(body: Body) {
  const st = body.stats as
    (Counters & { enabled: boolean; store: string; entries: number; by_operation?: Record<string, Counters> }) | undefined;
  if (!st) return null;
  const entries = (body.entries as Entry[]) || [];
  const ops = Object.entries(st.by_operation || {});
  return (
    <div className="space-y-5">
      <StatGrid>
        <Stat label="Cache" value={st.enabled ? "On" : "Off"} detail={st.store} tone={st.enabled ? "ok" : "muted"} />
        <Stat label="Entries" value={st.entries.toLocaleString()} />
        <Stat label="Hit rate" value={rate(st.hits, st.misses)} detail={`${st.hits} hits · ${st.misses} misses`} />
        <Stat label="Saved" value={usd(st.usd_saved) || "$0"} tone="cost" />
      </StatGrid>
      <Section title="By operation">
        <DataTable
          columns={[
            { label: "operation", value: (r: [string, Counters]) => <code className="text-xs">{r[0]}</code> },
            { label: "hits", value: (r) => r[1].hits, numeric: true },
            { label: "misses", value: (r) => r[1].misses, numeric: true },
            { label: "hit rate", value: (r) => rate(r[1].hits, r[1].misses), numeric: true },
            { label: "saved", value: (r) => usd(r[1].usd_saved) || "$0", numeric: true },
          ]}
          rows={ops}
          empty="No operation has used the cache yet."
        />
      </Section>
      <Section title={`Live entries (${entries.length}${entries.length < st.entries ? ` of ${st.entries}` : ""})`}>
        <DataTable
          columns={[
            { label: "operation", value: (e: Entry) => <code className="text-xs">{e.operation}</code> },
            { label: "engine · model", value: (e) => [e.engine, e.model].filter(Boolean).join(" · ") },
            { label: "stored", value: (e) => ago(e.created_at) },
            { label: "expires in", value: (e) => left(e.expires_in_seconds), numeric: true },
            { label: "a hit saves", value: (e) => usd(e.usd) || "$0", numeric: true },
            { label: "size", value: (e) => `${(e.bytes / 1024).toFixed(1)} KB`, numeric: true },
          ]}
          rows={entries}
          empty="The cache is empty."
        />
      </Section>
      <Note>
        Keys are hashes; no prompt or answer is ever shown. The cache is in memory per worker, so a request can miss on one worker after
        hitting on another. Streaming is never cached.
      </Note>
    </div>
  );
}
