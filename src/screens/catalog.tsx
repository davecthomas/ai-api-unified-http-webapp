// What the gateway says about models: its whole catalogue, one model's facts,
// and what an embeddings or classifier engine takes.

import { useMemo, useState } from "react";
import { ArrowUpRight, Check, Search, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { PriceFacts } from "@/components/app/PriceFacts";
import { DataTable, type Column } from "@/components/app/DataTable";
import { Note, Section } from "@/components/app/Section";
import { Stat, StatGrid } from "@/components/app/Stat";
import { Combobox } from "@/components/pickers/Combobox";
import { Segmented } from "@/components/pickers/ChoiceButtons";
import { costOfUse, type Catalog, type CatalogEntry, type CatalogModel } from "@/lib/choices";
import { humanize } from "@/lib/format";
import type { AfterContext, Body, Choice } from "@/endpoints/types";

const words = (s: string) => s.replaceAll("_", " ");
const count = (v: unknown) => (typeof v === "number" ? v.toLocaleString() : "—");

const STATUS: Choice[] = [
  { value: "active", label: "Active" },
  { value: "deprecated", label: "Deprecated" },
  { value: "retired", label: "Retired" },
];
const PAGE = 60;

function StatusBadge({ model }: { model: Pick<CatalogModel, "status" | "sunset_date" | "recommended_replacement"> }) {
  if (model.status === "active") return null;
  return (
    <span className="flex flex-col gap-0.5">
      <Badge variant="outline" className="border-amber-500/40 text-[10px] text-amber-700 dark:text-amber-300">
        {model.status}
        {model.sunset_date ? ` ${model.sunset_date}` : ""}
      </Badge>
      {model.recommended_replacement && (
        <span className="font-mono text-[10.5px] text-muted-foreground">use {model.recommended_replacement}</span>
      )}
    </span>
  );
}

const MODEL_COLUMNS: Column<CatalogModel>[] = [
  {
    label: "model",
    value: (m) => (
      <span className="flex min-w-36 flex-col items-start gap-1 whitespace-normal">
        <code className="text-xs [overflow-wrap:anywhere]">{m.model}</code>
        <span className="text-[11px] text-muted-foreground">{m.provider}</span>
        <StatusBadge model={m} />
      </span>
    ),
  },
  {
    label: "what it is for",
    value: (m) => (
      <span className="flex flex-col gap-1 whitespace-normal">
        {m.description && (
          <span className="text-muted-foreground">
            {m.description}{" "}
            {m.description_url && (
              <a
                href={m.description_url}
                target="_blank"
                rel="noreferrer"
                aria-label={`About ${m.model}`}
                className="hover:text-foreground"
              >
                <ArrowUpRight className="inline size-3" />
              </a>
            )}
          </span>
        )}
        {m.uses.map((u) => (
          <span key={u.capability} className="flex flex-wrap items-baseline gap-x-1.5 text-[11px]">
            <Badge variant="secondary" className="text-[10px]" title={u.purpose}>
              {words(u.capability)}
            </Badge>
            <span className="font-mono break-all">{u.engines.join(", ")}</span>
            <span className="text-muted-foreground">
              {[
                costOfUse(u),
                u.speech?.supports_audio_chunks && "streams speech",
                u.speech?.supports_multi_speaker && `${u.speech.max_speakers} speakers`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </span>
        ))}
      </span>
    ),
  },
];

function CatalogTable({ catalog }: { catalog: Catalog }) {
  const [query, setQuery] = useState("");
  const [capability, setCapability] = useState("");
  const [status, setStatus] = useState("active");
  const capabilities = useMemo<Choice[]>(() => {
    const counts = new Map<string, number>();
    for (const m of catalog.models) for (const u of m.uses) counts.set(u.capability, (counts.get(u.capability) ?? 0) + 1);
    return [...counts].map(([value, n]) => ({ value, label: humanize(value), description: `${n} models` }));
  }, [catalog]);
  const q = query.trim().toLowerCase();
  const rows = catalog.models.filter(
    (m) =>
      (!status || m.status === status) &&
      (!capability || m.uses.some((u) => u.capability === capability)) &&
      (!q || [m.model, m.provider, m.description ?? "", ...m.uses.flatMap((u) => u.engines)].some((s) => s.toLowerCase().includes(q))),
  );
  return (
    <Section
      title={`${catalog.models.length} models on ${catalog.engines.length} engines`}
      description={`library ${catalog.library_version}${catalog.descriptions_checked_on ? `, descriptions checked ${catalog.descriptions_checked_on}` : ""}`}
    >
      <div className="grid grid-cols-1 gap-2 @lg:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search models, engines, descriptions"
            className="pl-8 text-[13px]"
          />
        </div>
        <Combobox
          id="catalog-capability"
          value={capability}
          onChange={(v) => setCapability(v)}
          choices={capabilities}
          custom={false}
          clearable
          placeholder="Every capability"
        />
      </div>
      <Segmented id="catalog-status" value={status} onChange={(v) => setStatus(v)} choices={STATUS} noneLabel="All" />
      <DataTable columns={MODEL_COLUMNS} rows={rows.slice(0, PAGE)} empty="No model matches." />
      {rows.length > PAGE && (
        <Note>
          The first {PAGE} of {rows.length}. Search to narrow them.
        </Note>
      )}
    </Section>
  );
}

export function catalogTable(body: Body) {
  return Array.isArray(body.models) && Array.isArray(body.engines) ? <CatalogTable catalog={body as unknown as Catalog} /> : null;
}

/** Yes and no facts as badges; one the gateway does not know is left out. */
function Flags({ facts }: { facts: Record<string, unknown> }) {
  const known = Object.entries(facts).filter((e): e is [string, boolean] => typeof e[1] === "boolean");
  return (
    <div className="flex flex-wrap gap-1.5">
      {known.map(([name, on]) => (
        <Badge key={name} variant={on ? "secondary" : "outline"} className={on ? "" : "text-muted-foreground"}>
          {on ? <Check aria-label="yes" /> : <X aria-label="no" />}
          {words(name.replace(/^supports_/, ""))}
        </Badge>
      ))}
    </div>
  );
}

function List({ label, items }: { label: string; items: unknown }) {
  if (!Array.isArray(items) || !items.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      {items.map((x) => (
        <Badge key={String(x)} variant="outline" className="font-mono text-[11px]">
          {String(x)}
        </Badge>
      ))}
    </div>
  );
}

/** GET /v1/models: the described model's window, thinking levels, and abilities. */
export function modelFacts(body: Body, { values }: AfterContext) {
  const caps = body.capabilities as Record<string, unknown> | undefined;
  if (!caps) return null;
  const name = String(body.model ?? values.model ?? "");
  const entry = ((body.catalog as CatalogEntry[]) || []).find((m) => m.model === name);
  return (
    <Section title={[body.engine, name || "default model"].filter(Boolean).join(" · ")} description={entry?.description}>
      <PriceFacts pricing={entry?.pricing} />
      <StatGrid>
        <Stat label="Context" value={count(caps.context_window_length)} detail="tokens, in and out" />
        <Stat
          label="Knowledge"
          value={String(caps.knowledge_cutoff_date ?? "—")}
          detail={caps.knowledge_cutoff_date ? "cutoff" : "not published"}
        />
      </StatGrid>
      <List label="Thinking levels" items={caps.thinking_levels} />
      <List label="Reads" items={caps.supported_data_types} />
      <Flags facts={caps} />
    </Section>
  );
}

export function embeddingFacts(body: Body) {
  if (!body.supported_data_types) return null;
  const seconds = (v: unknown) => (typeof v === "number" ? `${v} s` : "—");
  return (
    <Section title={[body.engine, body.model].filter(Boolean).join(" · ")}>
      <StatGrid>
        <Stat
          label="Dimensions"
          value={count(body.default_dimensions)}
          detail={`${count(body.min_dimensions)} to ${count(body.max_dimensions)}`}
        />
        <Stat label="Input" value={count(body.max_input_tokens)} detail="tokens at most" />
        <Stat label="Images" value={count(body.max_images_per_request)} detail="per request" />
        <Stat label="Video / audio" value={`${seconds(body.max_video_seconds)} / ${seconds(body.max_audio_seconds)}`} detail="at most" />
      </StatGrid>
      <List label="Reads" items={body.supported_data_types} />
      <List label="Recommended sizes" items={body.recommended_dimensions} />
      <PriceFacts pricing={body.pricing} />
    </Section>
  );
}

export function classifierFacts(body: Body) {
  if (body.supports_choice === undefined) return null;
  const { supports_choice: choice, supports_predicate: predicate, supports_score: score, supports_images: images } = body;
  return (
    <Section title={[body.engine, body.model].filter(Boolean).join(" · ")}>
      <Flags facts={{ "pick one": choice, "yes or no": predicate, "place on a scale": score, "reads images": images }} />
      <StatGrid>
        <Stat label="Options" value={body.max_choices === null ? "no limit" : count(body.max_choices)} detail="in one question" />
        <Stat
          label="Reads"
          value={body.max_input_chars === null ? "no limit" : count(body.max_input_chars)}
          detail="characters; the middle of a longer text is cut"
        />
      </StatGrid>
      <PriceFacts pricing={body.pricing} />
    </Section>
  );
}

export function organizationFacts(body: Body) {
  if (!("source" in body)) return null;
  return (
    <Section
      title={body.org_name ? String(body.org_name) : "Organization not known"}
      description={`the account behind the gateway's ${String(body.engine)} key`}
    >
      {body.org_id ? <List label="id" items={[body.org_id]} /> : null}
      <Note>{body.requirement ? String(body.requirement) : `Found through ${words(String(body.source))}.`}</Note>
    </Section>
  );
}

interface Vector {
  index?: number;
  embedding: number[];
}

/** POST /v1/embeddings/multimodal: the vector's size and its first values. */
export function multimodalVector(body: Body) {
  const vectors = body.vectors as Vector[] | undefined;
  if (!vectors?.length) return null;
  const first = vectors[0].embedding;
  return (
    <Section
      title={`One vector of ${count(body.dimensions ?? first.length)} dimensions`}
      description="for the text and every file together"
    >
      <p className="font-mono text-xs break-words text-muted-foreground">
        {first
          .slice(0, 8)
          .map((x) => x.toFixed(4))
          .join(", ")}
        , …
      </p>
    </Section>
  );
}
