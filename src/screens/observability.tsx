// Observability by customer and project, from the console's own record.
//
// Every call this page makes is recorded with the tags it sent and the cost
// the response reported (stores/ledger.ts). This screen filters that record
// by customer, by project, or both, over a period, and totals calls, errors,
// tokens, and dollars per customer and per project, so picking a project
// shows which customers spent on it and picking a customer shows how their
// spend splits across projects. It mirrors the sample console's
// Observability screen, which reads the library's own event log the same way.
//
// The gateway keeps the authoritative record: each of these calls is a cost
// event in its sink with tag_customer_id and tag_project_name. The jq line at
// the bottom filters that sink the same way.

import { useEffect, useMemo, useState } from "react";
import { Activity, CircleDollarSign, Coins, Trash2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DataTable, type Column } from "@/components/app/DataTable";
import { CopyButton } from "@/components/app/CopyButton";
import { Note, Section } from "@/components/app/Section";
import { Stat } from "@/components/app/Stat";
import { load, save, usd } from "@/lib/format";
import { cn } from "@/lib/utils";
import { list, useActingAs } from "@/stores/context";
import { SESSION, useLedger, type LedgerEntry } from "@/stores/ledger";
import type { ScreenProps } from "@/endpoints/types";

const ANY = "*";
const NONE = "-";

type Period = "session" | "today" | "week" | "all";
type Show = "calls" | "cost" | "errors" | "all";

interface Filters {
  customer: string;
  project: string;
  period: Period;
  show: Show;
}

const PERIODS: [Period, string][] = [
  ["session", "This session"],
  ["today", "Today"],
  ["week", "Last 7 days"],
  ["all", "Every saved call"],
];
const SHOWS: [Show, string][] = [
  ["calls", "Model calls"],
  ["cost", "Priced calls"],
  ["errors", "Errors"],
  ["all", "Everything"],
];

function inPeriod(entry: LedgerEntry, period: Period): boolean {
  if (period === "session") return entry.session === SESSION;
  if (period === "today") return new Date(entry.ts).toDateString() === new Date().toDateString();
  if (period === "week") return entry.ts >= Date.now() - 7 * 86400000;
  return true;
}

function matches(value: string | null, wanted: string): boolean {
  if (wanted === ANY) return true;
  if (wanted === NONE) return !value;
  return value === wanted;
}

function failed(entry: LedgerEntry): boolean {
  return entry.status >= 400 || Boolean(entry.error);
}

function priced(entry: LedgerEntry): boolean {
  return entry.usd_cost !== null && entry.usd_cost !== undefined;
}

function shown(entry: LedgerEntry, show: Show): boolean {
  if (show === "calls") return Boolean(entry.engine) || priced(entry);
  if (show === "cost") return priced(entry);
  if (show === "errors") return failed(entry);
  return true;
}

// The request's whole cost when the gateway reported it, else the answering
// call's: usd_total includes failed attempts and a router's classifier.
function spend(entry: LedgerEntry): number {
  const n = Number(entry.usd_total ?? entry.usd_cost);
  return Number.isFinite(n) ? n : 0;
}

interface Total {
  name: string;
  calls: number;
  errors: number;
  tokens: number;
  usd: number;
  unpriced: number;
}

function totals(entries: LedgerEntry[], key: "customer_id" | "project_name"): Total[] {
  const groups = new Map<string, Total>();
  for (const entry of entries) {
    const name = entry[key] || "(none)";
    const g = groups.get(name) || { name, calls: 0, errors: 0, tokens: 0, usd: 0, unpriced: 0 };
    g.calls += 1;
    if (failed(entry)) g.errors += 1;
    g.tokens += entry.tokens || 0;
    g.usd += spend(entry);
    if (entry.engine && entry.usd_cost === null && !failed(entry)) g.unpriced += 1;
    groups.set(name, g);
  }
  return [...groups.values()].sort((a, b) => b.usd - a.usd || b.calls - a.calls);
}

function totalColumns(label: string, spent: number): Column<Total>[] {
  return [
    {
      label,
      value: (g) => (
        <div className="space-y-1">
          <span className={cn("font-mono text-[12.5px]", g.name === "(none)" && "text-muted-foreground")}>{g.name}</span>
          {/* Each row's share of the selection's spend, so the split reads at a glance. */}
          <div className="h-1 w-full max-w-40 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary/70" style={{ width: `${spent ? (g.usd / spent) * 100 : 0}%` }} />
          </div>
        </div>
      ),
    },
    { label: "calls", value: (g) => g.calls, numeric: true },
    {
      label: "errors",
      value: (g) => (g.errors ? <span className="text-amber-600 dark:text-amber-400">{g.errors}</span> : 0),
      numeric: true,
    },
    { label: "tokens", value: (g) => g.tokens.toLocaleString(), numeric: true },
    {
      label: "spend",
      value: (g) => (
        <>
          {usd(g.usd) || "$0"}
          {g.unpriced > 0 && <span className="block text-[10.5px] text-muted-foreground">+{g.unpriced} unpriced</span>}
        </>
      ),
      numeric: true,
    },
  ];
}

const CALL_COLUMNS: Column<LedgerEntry>[] = [
  {
    label: "time",
    value: (e) => new Date(e.ts).toLocaleTimeString(),
    className: "font-mono text-xs text-muted-foreground tabular whitespace-nowrap",
  },
  { label: "tab", value: (e) => <span className="font-mono text-xs">{e.label || e.endpoint}</span> },
  { label: "customer", value: (e) => <span className="font-mono text-xs">{e.customer_id || ""}</span> },
  { label: "project", value: (e) => <span className="font-mono text-xs">{e.project_name || ""}</span> },
  {
    label: "HTTP",
    value: (e) => (
      <span
        className={cn(
          "inline-flex rounded px-1.5 py-px font-mono text-[11px] font-semibold",
          failed(e) ? "bg-amber-500/15 text-amber-700 dark:text-amber-300" : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
        )}
      >
        {e.error ? `${e.status} ${e.error}` : e.status}
      </span>
    ),
  },
  {
    label: "model",
    value: (e) => (
      <span className="font-mono text-xs">
        {[e.engine, e.model].filter(Boolean).join(" · ")}
        {e.fallback && <span className="text-amber-600 dark:text-amber-400"> (fallback)</span>}
        {e.cache_hit && <span className="text-emerald-600 dark:text-emerald-400"> (cache)</span>}
      </span>
    ),
  },
  { label: "ms", value: (e) => e.ms.toLocaleString(), numeric: true, className: "text-muted-foreground" },
  {
    label: "spend",
    value: (e) => {
      const value = e.usd_total ?? e.usd_cost;
      return value === null || value === undefined ? "" : usd(value);
    },
    numeric: true,
  },
];

// Names offered: the Acting-as lists, plus any the record holds.
function known(entries: LedgerEntry[], key: "customer_id" | "project_name", listed: string[]): string[] {
  const seen = new Set(listed);
  for (const e of entries) if (e[key]) seen.add(e[key] as string);
  return [...seen];
}

function jqLine({ customer, project }: Filters): string {
  const clauses: string[] = [];
  if (customer === NONE) clauses.push("(.tag_customer_id | not)");
  else if (customer !== ANY) clauses.push(`.tag_customer_id == "${customer}"`);
  if (project === NONE) clauses.push("(.tag_project_name | not)");
  else if (project !== ANY) clauses.push(`.tag_project_name == "${project}"`);
  clauses.push('.event == "ai_api_request_cost"');
  return `jq -c 'select(${clauses.join(" and ")})' cost-events.jsonl`;
}

function Filter<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
  mono,
}: {
  id: string;
  label: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
  mono?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Select value={value} onValueChange={(v) => onChange(v as T)}>
        <SelectTrigger id={id} className="w-full text-[13px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map(([v, l]) => (
            <SelectItem key={v} value={v} className={cn("text-[13px]", mono && v !== ANY && v !== NONE && "font-mono")}>
              {l}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function Observability(_props: ScreenProps) {
  const entries = useLedger((s) => s.entries);
  const clear = useLedger((s) => s.clear);
  const customersText = useActingAs((s) => s.customers);
  const projectsText = useActingAs((s) => s.projects);
  const [filters, setFilters] = useState<Filters>(() => ({
    customer: ANY,
    project: ANY,
    period: "session",
    show: "calls",
    ...load<Partial<Filters>>("obs.filters", {}),
  }));
  useEffect(() => save("obs.filters", filters), [filters]);
  const update = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));

  const customers = useMemo(() => known(entries, "customer_id", list(customersText)), [entries, customersText]);
  const projects = useMemo(() => known(entries, "project_name", list(projectsText)), [entries, projectsText]);

  const selected = useMemo(
    () =>
      entries.filter(
        (e) =>
          inPeriod(e, filters.period) &&
          matches(e.customer_id, filters.customer) &&
          matches(e.project_name, filters.project) &&
          shown(e, filters.show),
      ),
    [entries, filters],
  );
  const spent = selected.reduce((sum, e) => sum + spend(e), 0);
  const errors = selected.filter(failed).length;
  const tokens = selected.reduce((sum, e) => sum + (e.tokens || 0), 0);
  const avgMs = selected.length ? Math.round(selected.reduce((sum, e) => sum + e.ms, 0) / selected.length) : 0;
  const jq = jqLine(filters);

  return (
    <div className="@container space-y-6">
      <div className="grid gap-3 @md:grid-cols-2 @3xl:grid-cols-4">
        <Filter
          id="obs-customer"
          label="Customer"
          value={filters.customer}
          options={[[ANY, "Every customer"], [NONE, "No customer"], ...customers.map((c): [string, string] => [c, c])]}
          onChange={(customer) => update({ customer })}
          mono
        />
        <Filter
          id="obs-project"
          label="Project"
          value={filters.project}
          options={[[ANY, "Every project"], [NONE, "No project"], ...projects.map((p): [string, string] => [p, p])]}
          onChange={(project) => update({ project })}
          mono
        />
        <Filter id="obs-period" label="Period" value={filters.period} options={PERIODS} onChange={(period) => update({ period })} />
        <Filter id="obs-show" label="Show" value={filters.show} options={SHOWS} onChange={(show) => update({ show })} />
      </div>

      <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-4">
        <Stat
          icon={<Activity className="size-3.5" />}
          label="Calls"
          value={selected.length.toLocaleString()}
          detail={selected.length ? `avg ${avgMs.toLocaleString()} ms` : undefined}
        />
        <Stat icon={<CircleDollarSign className="size-3.5" />} label="Spend" value={usd(spent) || "$0"} detail="usd_total where reported" />
        <Stat icon={<Coins className="size-3.5" />} label="Tokens" value={tokens.toLocaleString()} />
        <Stat
          icon={<TriangleAlert className="size-3.5" />}
          label="Errors"
          value={errors.toLocaleString()}
          detail={selected.length ? `${Math.round((errors / selected.length) * 100)}% of calls` : undefined}
          tone={errors ? "warn" : undefined}
        />
      </div>

      <div className="grid gap-6 @3xl:grid-cols-2">
        <Section title="By customer">
          <DataTable columns={totalColumns("customer", spent)} rows={totals(selected, "customer_id")} empty="No calls in this selection." />
        </Section>
        <Section title="By project">
          <DataTable columns={totalColumns("project", spent)} rows={totals(selected, "project_name")} empty="No calls in this selection." />
        </Section>
      </div>

      <Section
        title="Calls, newest first"
        description={selected.length > 100 ? `The latest 100 of ${selected.length}.` : undefined}
        actions={
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-destructive"
            disabled={!entries.length}
            onClick={clear}
          >
            <Trash2 />
            Clear the page's record
          </Button>
        }
      >
        <DataTable
          columns={CALL_COLUMNS}
          rows={selected.slice().reverse().slice(0, 100)}
          empty="No calls match. Send something on any tab: every call is recorded with the customer and project it was made for."
        />
      </Section>

      <Section title="The gateway's own record">
        <Note>
          This is the page's own record, kept in this browser, of calls this page made. The gateway's cost sink holds every call; on a local
          gateway, this filters it the same way:
        </Note>
        <div className="flex items-start gap-2 rounded-lg border bg-muted/40 py-2 pr-1 pl-3">
          <pre className="min-w-0 flex-1 overflow-x-auto py-1 font-mono text-[12px]">{jq}</pre>
          <CopyButton text={jq} label="Copy command" />
        </div>
      </Section>
    </div>
  );
}
