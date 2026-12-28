// Observability by customer and project, from the console's own record.
//
// Every call this page makes is recorded with the tags it sent and the cost
// the response reported (stores/ledger.ts). This screen filters that record
// by customer, by project, or both, over a period. It totals calls, errors,
// tokens, and dollars per customer and per project. Picking a project shows
// which customers spent on it, and picking a customer shows how their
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
import { Combobox } from "@/components/pickers/Combobox";
import { Segmented } from "@/components/pickers/ChoiceButtons";
import { DataTable, type Column } from "@/components/app/DataTable";
import { CopyButton } from "@/components/app/CopyButton";
import { Note, Section } from "@/components/app/Section";
import { Stat } from "@/components/app/Stat";
import { load, moneyLine, save, usd } from "@/lib/format";
import { cn } from "@/lib/utils";
import { list, useActingAs } from "@/stores/context";
import { SESSION, useLedger, type LedgerEntry } from "@/stores/ledger";
import { ENDPOINTS } from "@/endpoints/registry";
import { title } from "@/endpoints/meta";
import type { Choice, ScreenProps } from "@/endpoints/types";

const ANY = "*";
const NONE = "-";

type Period = "session" | "today" | "week" | "all";
type Show = "calls" | "cost" | "unknown" | "errors" | "all";

interface Filters {
  customer: string;
  project: string;
  engine: string;
  model: string;
  endpoint: string;
  period: Period;
  show: Show;
}

type Facet = "customer" | "project" | "engine" | "model" | "endpoint";

const FACET_KEY: Record<Facet, (e: LedgerEntry) => string | null> = {
  customer: (e) => e.customer_id,
  project: (e) => e.project_name,
  engine: (e) => e.engine ?? null,
  model: (e) => e.model ?? null,
  endpoint: (e) => e.endpoint,
};

const ENDPOINT_TITLE = new Map(ENDPOINTS.map((e) => [e.id, title(e)]));

const PERIOD_CHOICES: Choice[] = [
  { value: "session", label: "This session", description: "Since this page loaded" },
  { value: "today", label: "Today" },
  { value: "week", label: "Last 7 days" },
  { value: "all", label: "All saved", description: "Every call this browser has kept" },
];
const SHOW_CHOICES: Choice[] = [
  { value: "calls", label: "Model calls", description: "Calls that reached an engine or have a price" },
  { value: "cost", label: "Priced", description: "Calls the gateway reported a cost for" },
  { value: "unknown", label: "Unknown cost", description: "Calls that may have been billed, with no price to show" },
  { value: "errors", label: "Errors", description: "HTTP 400 and up, or a reported error" },
  { value: "all", label: "Everything", description: "Every recorded call, health checks included" },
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

// A failure has no usd_cost, and a usd_total above zero when it was billed.
export function priced(entry: Pick<LedgerEntry, "usd_cost" | "usd_total">): boolean {
  return (entry.usd_cost !== null && entry.usd_cost !== undefined) || Number(entry.usd_total ?? 0) > 0;
}

function shown(entry: LedgerEntry, show: Show): boolean {
  if (show === "calls") return Boolean(entry.engine) || priced(entry);
  if (show === "cost") return priced(entry);
  if (show === "unknown") return unknownCost(entry);
  if (show === "errors") return failed(entry);
  return true;
}

// A call the provider may have billed at an amount nobody can state. Records
// kept from before 2.11.0 have no flag, so those go by their null cost.
function unknownCost(entry: LedgerEntry): boolean {
  return entry.unpriced ?? (Boolean(entry.engine) && entry.usd_cost === null && !failed(entry));
}

// The request's whole cost when the gateway reported it, else the answering
// call's: usd_total includes failed attempts and a router's classifier. An
// unknown cost adds nothing here and is counted apart, never shown as $0.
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
    if (unknownCost(entry)) g.unpriced += 1;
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
      value: (g) =>
        g.unpriced && !g.usd ? (
          <span className="text-amber-600 dark:text-amber-400">unknown</span>
        ) : (
          <>
            {usd(g.usd)}
            {g.unpriced > 0 && <span className="block text-[10.5px] text-amber-600 dark:text-amber-400">+{g.unpriced} unknown</span>}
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
  {
    label: "tab",
    value: (e) => (
      <span className="flex flex-col font-mono text-xs">
        {e.label || e.endpoint}
        {e.request_id && (
          <span className="flex items-center gap-1 text-[10.5px] text-muted-foreground" title={`request_id ${e.request_id}`}>
            {e.request_id.length > 16 ? `${e.request_id.slice(0, 14)}…` : e.request_id}
            <CopyButton text={e.request_id} label="Copy request id" />
          </span>
        )}
      </span>
    ),
  },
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
      if (value !== null && value !== undefined)
        return e.estimated ? <span title="Priced from estimated tokens">≈ {usd(value)}</span> : usd(value);
      return unknownCost(e) ? <span className="text-amber-600 dark:text-amber-400">unknown</span> : "";
    },
    numeric: true,
  },
];

function jqLine({ customer, project }: Filters): string {
  const clauses: string[] = [];
  if (customer === NONE) clauses.push("(.tag_customer_id | not)");
  else if (customer !== ANY) clauses.push(`.tag_customer_id == "${customer}"`);
  if (project === NONE) clauses.push("(.tag_project_name | not)");
  else if (project !== ANY) clauses.push(`.tag_project_name == "${project}"`);
  clauses.push('.event == "ai_api_request_cost"');
  return `jq -c 'select(${clauses.join(" and ")})' cost-events.jsonl`;
}

// One filter's choices: every value the selection holds (and, for customer
// and project, the Acting-as lists), each with its calls and spend. A person
// then picks by what they see rather than by a name they must remember.
function facetChoices(entries: LedgerEntry[], facet: Facet, listed: string[], every: string, none?: string): Choice[] {
  const stats = new Map<string, { calls: number; usd: number }>();
  for (const name of listed) stats.set(name, { calls: 0, usd: 0 });
  for (const e of entries) {
    const v = FACET_KEY[facet](e);
    if (!v) continue;
    const g = stats.get(v) ?? { calls: 0, usd: 0 };
    g.calls += 1;
    g.usd += spend(e);
    stats.set(v, g);
  }
  const rows = [...stats].sort((a, b) => b[1].usd - a[1].usd || b[1].calls - a[1].calls);
  return [
    { value: ANY, label: every },
    ...(none ? [{ value: NONE, label: none, description: "Calls sent without one" }] : []),
    ...rows.map(([value, g]) => ({
      value,
      label: facet === "endpoint" ? (ENDPOINT_TITLE.get(value) ?? value) : value,
      description: `${g.calls.toLocaleString()} call${g.calls === 1 ? "" : "s"}${g.usd ? ` · ${usd(g.usd)}` : ""}`,
      group: listed.includes(value) && !g.calls ? "From Acting as, no calls yet" : undefined,
    })),
  ];
}

function FacetFilter({
  id,
  label,
  value,
  choices,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  choices: Choice[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Combobox id={id} value={value} onChange={(v) => onChange(v || ANY)} choices={choices} custom={false} />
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
    engine: ANY,
    model: ANY,
    endpoint: ANY,
    period: "session",
    show: "calls",
    ...load<Partial<Filters>>("obs.filters", {}),
  }));
  useEffect(() => save("obs.filters", filters), [filters]);
  const update = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));

  // Counts in each filter follow the period and what is shown, not the other filters.
  const base = useMemo(
    () => entries.filter((e) => inPeriod(e, filters.period) && shown(e, filters.show)),
    [entries, filters.period, filters.show],
  );
  const facets = useMemo(
    () => ({
      customer: facetChoices(base, "customer", list(customersText), "Every customer", "No customer"),
      project: facetChoices(base, "project", list(projectsText), "Every project", "No project"),
      engine: facetChoices(base, "engine", [], "Every engine"),
      model: facetChoices(base, "model", [], "Every model"),
      endpoint: facetChoices(base, "endpoint", [], "Every endpoint"),
    }),
    [base, customersText, projectsText],
  );

  const selected = useMemo(
    () =>
      base.filter(
        (e) =>
          matches(e.customer_id, filters.customer) &&
          matches(e.project_name, filters.project) &&
          matches(e.engine ?? null, filters.engine) &&
          matches(e.model ?? null, filters.model) &&
          matches(e.endpoint, filters.endpoint),
      ),
    [base, filters],
  );
  const spent = selected.reduce((sum, e) => sum + spend(e), 0);
  const unknown = selected.filter(unknownCost).length;
  const errors = selected.filter(failed).length;
  const tokens = selected.reduce((sum, e) => sum + (e.tokens || 0), 0);
  const avgMs = selected.length ? Math.round(selected.reduce((sum, e) => sum + e.ms, 0) / selected.length) : 0;
  const jq = jqLine(filters);

  return (
    <div className="@container space-y-6">
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 @3xl:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="obs-period" className="text-xs">
              Period
            </Label>
            <Segmented id="obs-period" value={filters.period} onChange={(v) => update({ period: v as Period })} choices={PERIOD_CHOICES} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="obs-show" className="text-xs">
              Show
            </Label>
            <Segmented id="obs-show" value={filters.show} onChange={(v) => update({ show: v as Show })} choices={SHOW_CHOICES} />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 @md:grid-cols-2 @3xl:grid-cols-5">
          <FacetFilter
            id="obs-customer"
            label="Customer"
            value={filters.customer}
            choices={facets.customer}
            onChange={(customer) => update({ customer })}
          />
          <FacetFilter
            id="obs-project"
            label="Project"
            value={filters.project}
            choices={facets.project}
            onChange={(project) => update({ project })}
          />
          <FacetFilter
            id="obs-engine"
            label="Engine"
            value={filters.engine}
            choices={facets.engine}
            onChange={(engine) => update({ engine })}
          />
          <FacetFilter id="obs-model" label="Model" value={filters.model} choices={facets.model} onChange={(model) => update({ model })} />
          <FacetFilter
            id="obs-endpoint"
            label="Endpoint"
            value={filters.endpoint}
            choices={facets.endpoint}
            onChange={(endpoint) => update({ endpoint })}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-4">
        <Stat
          icon={<Activity className="size-3.5" />}
          label="Calls"
          value={selected.length.toLocaleString()}
          detail={selected.length ? `avg ${avgMs.toLocaleString()} ms` : undefined}
        />
        <Stat
          icon={<CircleDollarSign className="size-3.5" />}
          label="Spend"
          value={moneyLine({ usd: spent, unknown })}
          detail={unknown ? "calls with no price are not in the sum" : "usd_total where reported"}
        />
        <Stat icon={<Coins className="size-3.5" />} label="Tokens" value={tokens.toLocaleString()} />
        <Stat
          icon={<TriangleAlert className="size-3.5" />}
          label="Errors"
          value={errors.toLocaleString()}
          detail={selected.length ? `${Math.round((errors / selected.length) * 100)}% of calls` : undefined}
          tone={errors ? "warn" : undefined}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 @3xl:grid-cols-2">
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
          empty="No calls match. Send something on any tab: the page records every call with its customer and project."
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
