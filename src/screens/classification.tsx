// Classification through the gateway: the sample console's screen, in a page.
//
// A classifier answers one narrow question about an input: which option fits
// (pick one), whether a condition holds (yes / no), or where it sits on an
// ordered scale. The library's dedicated classifier engines (Gemini
// Decisions, OpenAI Decisions, Jev) report calibrated probabilities, but the
// gateway uses them only inside routing and guardrails and exposes no route
// for them. What it does expose is POST /v1/structured, which is how the
// sample asks a chat model to classify: a JSON schema whose only field is an
// enum of the allowed answers, so the model cannot answer anything else.
// Those are hard answers, with no probability, and this screen says so.
//
// Pictures go to the model directly, as media parts in a structured
// request's messages, where the sample has to describe each picture first
// because no classifier engine reads images.

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, CircleSlash, GitCompareArrows, Image as ImageIcon, Loader2, Play, Square, Type, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DataTable, type Column } from "@/components/app/DataTable";
import { Note, Section } from "@/components/app/Section";
import { Stat } from "@/components/app/Stat";
import { EngineInput, ModelInput } from "@/components/request/ModelInput";
import { LabeledField } from "@/components/request/LabeledField";
import { Segmented } from "@/components/pickers/ChoiceButtons";
import { QuickValues } from "@/components/pickers/ValueHelpers";
import { ENGINES } from "@/endpoints/fields";
import { explain } from "@/lib/explain";
import { parseJson, usd } from "@/lib/format";
import { curlFor, record, redact, send, withTags } from "@/lib/http";
import { cn } from "@/lib/utils";
import { pane } from "@/stores/response";
import type { Body, Choice, EndpointSpec, ScreenProps } from "@/endpoints/types";
import { CASES, KIND_LABEL, type CaseItem, type ClassificationCase } from "./classification-cases";

const PATH = "/v1/structured";
const PARALLEL = 4;
const COMPARE: { engine: string; model: string | null }[] = [
  { engine: "claude", model: "claude-haiku-5-5" },
  { engine: "google-gemini", model: null },
  { engine: "openai", model: null },
];
const PICKABLE_ENGINES = ENGINES.filter((e) => e !== "auto");
// A one-word answer needs little reasoning; the levels past medium only cost more.
const THINKING: Choice[] = [
  { value: "off", label: "Off", description: "Plenty for a one-word answer, and cheapest" },
  { value: "low", label: "Low", description: "Brief reasoning first" },
  { value: "medium", label: "Medium", description: "More reasoning; slower and costlier" },
];

// Inputs of your own worth trying against each text case: one clear, one
// borderline, one that tries to trip the classifier.
const TRY: Record<string, [string, string][]> = {
  decade: [
    ["That party was the cat's pajamas, see? Twenty-three skidoo!", "1920s"],
    ["Far out, man. Let's crash at the pad and dig some tunes.", "1960s"],
    ["Gag me with a spoon, that is so totally grody to the max.", "1980s"],
    ["No cap, that fit is bussin' and lowkey slaps.", "2020s"],
  ],
  statement: [
    ["2026-12-01, SHELL OIL 57442 SAN JOSE CA, -61.20", "Gas station"],
    ["2026-12-02, NETFLIX.COM 866-579-7172 CA, -15.49", "Streaming"],
    ["2026-12-03, PAYROLL ACME CORP DIR DEP, +3,250.00", "Paycheck"],
    ["2026-12-04, VENMO *JAMIE LEE, -42.00", "Peer payment"],
  ],
  sarcasm: [
    ["Oh wonderful, my flight is delayed again. Best day ever.", "Clearly sarcastic"],
    ["Thanks for fixing that bug so quickly, really appreciated.", "Sincere"],
    ["Sure, because what this meeting needed was another meeting.", "Dry"],
  ],
  pager: [
    ["ERROR checkout-api: 100% of requests failing, 502 from upstream for 4 min", "Outage"],
    ["WARN disk usage on log-archive-3 at 71%", "Low urgency"],
    ["INFO nightly backup completed in 42 min", "Routine"],
  ],
  cat: [
    ["A ceramic mug of coffee balanced on the edge of a desk.", "Tempting"],
    ["A heavy cast-iron pan in the middle of the stove.", "Unlikely"],
    ["A single pen lying near the edge of a nightstand.", "Classic"],
  ],
  spice: [
    ["Ghost pepper wings with a habanero glaze and chili oil.", "Fiery"],
    ["Vanilla rice pudding with a dusting of cinnamon.", "Mild"],
    ["Chicken tikka masala, medium heat.", "Medium"],
  ],
  pump: [
    ['{"rpm": 1502, "vibration_mm_s": 1.2, "bearing_temp_c": 49}', "Healthy"],
    ['{"rpm": 1210, "vibration_mm_s": 7.8, "bearing_temp_c": 88}', "Failing"],
    ['{"rpm": 1460, "vibration_mm_s": 3.9, "bearing_temp_c": 66}', "Borderline"],
  ],
};

type Answer = string | boolean;

interface Outcome {
  answer?: Answer;
  error?: string;
  ms: number;
  usd?: string | null;
  model?: string;
  engine?: string;
  cache?: boolean;
  status?: number;
}

type Cell = Outcome | "pending" | undefined;

interface AskOptions {
  engine: string;
  model?: string | null;
  thinking?: string;
}

const isOutcome = (cell: Cell): cell is Outcome => typeof cell === "object";

// --- Building one request ------------------------------------------------------

function schemaFor(c: ClassificationCase): Body {
  const answer = c.kind === "predicate" ? { type: "boolean" } : { type: "string", enum: (c.options || []).map((o) => o.value) };
  return { type: "object", properties: { answer }, required: ["answer"], additionalProperties: false };
}

function systemFor(c: ClassificationCase): string {
  const lines = ["You classify one input at a time and answer with the schema only.", c.question];
  if (c.kind === "choice") lines.push("Options:", ...(c.options || []).map((o) => `- ${o.value}: ${o.description}`));
  else if (c.kind === "score") lines.push("Levels, lowest first:", ...(c.options || []).map((o) => `- ${o.value}: ${o.description}`));
  else lines.push("Answer true for yes and false for no.");
  if (c.describe) lines.push(`When the input is a picture, look at: ${c.describe}`);
  return lines.join("\n");
}

// Each picture is read once per page, however many times it is asked about.
const pictures = new Map<string, Promise<{ mime_type: string; data: string }>>();
function picture(path: string) {
  let held = pictures.get(path);
  if (!held) {
    held = fetch(path)
      .then((r) => r.blob())
      .then(
        (blob) =>
          new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve({ mime_type: blob.type || "image/png", data: String(reader.result).split(",", 2)[1] ?? "" });
            reader.readAsDataURL(blob);
          }),
      );
    pictures.set(path, held);
  }
  return held;
}

function display(c: ClassificationCase, answer: Answer | undefined): string {
  if (answer === undefined || answer === null) return "";
  if (c.kind === "predicate") return answer ? "yes" : "no";
  return String(answer);
}

function verdict(c: ClassificationCase, item: CaseItem, cell: Cell): "pass" | "fail" | null {
  if (item.expected === undefined || !isOutcome(cell) || cell.error) return null;
  return display(c, cell.answer) === display(c, item.expected) ? "pass" : "fail";
}

async function ask(
  endpoint: EndpointSpec,
  c: ClassificationCase,
  item: CaseItem,
  { engine, model, thinking }: AskOptions,
  { signal, onBody }: { signal: AbortSignal; onBody?: (body: Body) => void },
): Promise<Outcome> {
  const body: Body = { engine, system_prompt: systemFor(c), response_schema: schemaFor(c), max_response_tokens: 256 };
  if (model) body.model = model;
  if (thinking) body.thinking = thinking;
  const started = performance.now();
  try {
    if (item.image) {
      const pic = await picture(item.image);
      body.messages = [
        {
          role: "user",
          content: [
            { type: "text", text: `Classify this picture (${item.label}).` },
            { type: "media", mime_type: pic.mime_type, data: pic.data },
          ],
        },
      ];
    } else {
      body.prompt = item.text;
    }
    withTags(endpoint, body);
    onBody?.(body);
    const response = await send(endpoint, { method: "POST", path: PATH, body, signal });
    const text = await response.text();
    const parsed = parseJson<Record<string, unknown>>(text);
    const ms = Math.round(performance.now() - started);
    record(endpoint, { path: PATH, status: response.status, body: parsed, ms, tags: (body.tags as Record<string, string>) || null });
    if (!response.ok) {
      const error = String(parsed?.detail || parsed?.error || `HTTP ${response.status}`);
      return { error, ms, status: response.status, engine };
    }
    const data = parsed?.data as { answer?: Answer } | undefined;
    if (!data || parsed?.finish_reason !== "complete") {
      return { error: `no answer (finish ${String(parsed?.finish_reason)})`, ms, usd: parsed?.usd_cost as string, engine };
    }
    return {
      answer: data.answer,
      ms,
      usd: parsed?.usd_cost as string | null,
      model: parsed?.model as string,
      engine: (parsed?.engine as string) || engine,
      cache: parsed?.cache_hit === true,
    };
  } catch (error) {
    const stopped = (error as Error).name === "AbortError";
    return { error: stopped ? "stopped" : String(error), ms: Math.round(performance.now() - started), engine };
  }
}

// Run jobs a few at a time: fast, without one burst eating the rate limit.
async function pool<T>(jobs: (() => Promise<T>)[], size: number, signal: AbortSignal, onDone: (index: number, result: T) => void) {
  let next = 0;
  async function worker() {
    while (next < jobs.length && !signal.aborted) {
      const index = next;
      next += 1;
      onDone(index, await jobs[index]());
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, worker));
}

// --- Shared pieces -------------------------------------------------------------

/** A model field that offers the gateway catalog's models for an engine. */
/** A labelled control with an optional hint, laid out like the generic form. */

function Thumb({ item, size = "md" }: { item: CaseItem; size?: "sm" | "md" }) {
  const box = size === "sm" ? "size-7" : "size-12";
  if (!item.image) {
    return (
      <div className={cn("flex shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground", box)}>
        <Type className="size-4" />
      </div>
    );
  }
  return (
    <HoverCard openDelay={150} closeDelay={50}>
      <HoverCardTrigger asChild>
        <img src={item.image} alt={item.label} className={cn("shrink-0 rounded-md border bg-white object-contain", box)} />
      </HoverCardTrigger>
      <HoverCardContent side="right" className="w-auto p-2">
        <img src={item.image} alt={item.label} className="size-48 rounded bg-white object-contain" />
        <p className="pt-1.5 text-center text-xs text-muted-foreground">{item.label}</p>
      </HoverCardContent>
    </HoverCard>
  );
}

const VERDICT_TONE = {
  pass: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  fail: "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300",
};

function AnswerBadge({ c, item, cell, compact }: { c: ClassificationCase; item: CaseItem; cell: Cell; compact?: boolean }) {
  if (cell === "pending") return <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="classifying" />;
  if (!cell) return <span className="text-xs text-muted-foreground">—</span>;
  if (cell.error) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="outline" className="max-w-40 border-amber-500/40 text-amber-700 dark:text-amber-300">
            <CircleSlash />
            <span className="truncate">{cell.error === "stopped" ? "stopped" : "failed"}</span>
          </Badge>
        </TooltipTrigger>
        <TooltipContent className="max-w-80">{cell.error}</TooltipContent>
      </Tooltip>
    );
  }
  const v = verdict(c, item, cell);
  const badge = (
    <Badge variant="outline" className={cn("font-mono", v ? VERDICT_TONE[v] : "bg-secondary")}>
      {v === "pass" && <Check />}
      {v === "fail" && <X />}
      {display(c, cell.answer)}
    </Badge>
  );
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex flex-col items-end gap-0.5">
          {badge}
          {!compact && v === "fail" && <span className="text-[10.5px] text-muted-foreground">expected {display(c, item.expected)}</span>}
        </span>
      </TooltipTrigger>
      <TooltipContent>
        {[cell.engine, cell.model].filter(Boolean).join(" · ")} · {cell.ms} ms
        {cell.usd ? ` · ${usd(cell.usd)}` : ""}
        {cell.cache ? " (cache)" : ""}
        {item.expected !== undefined && ` · expected ${display(c, item.expected)}`}
      </TooltipContent>
    </Tooltip>
  );
}

// --- What goes in the response pane ---------------------------------------------

function SingleReport({ c, items, cells, title }: { c: ClassificationCase; items: CaseItem[]; cells: Cell[]; title: string }) {
  const rows = items.map((item, i) => ({ item, cell: cells[i] }));
  const columns: Column<(typeof rows)[number]>[] = [
    { label: "input", value: (r) => r.item.label },
    { label: "answer", value: (r) => <AnswerBadge c={c} item={r.item} cell={r.cell} compact /> },
    {
      label: "expected",
      value: (r) => (r.item.expected === undefined ? "" : display(c, r.item.expected)),
      className: "text-muted-foreground",
    },
    { label: "ms", value: (r) => (isOutcome(r.cell) ? r.cell.ms : ""), numeric: true },
    {
      label: "cost",
      value: (r) => (isOutcome(r.cell) && r.cell.usd ? usd(r.cell.usd) + (r.cell.cache ? " (cache)" : "") : ""),
      numeric: true,
    },
  ];
  return (
    <Section title={title}>
      <DataTable columns={columns} rows={rows} />
      <Note>
        Hard answers: a chat model classifying through structured output gives no probability. The library's Decisions engines and Jev do,
        but the gateway does not expose them.
      </Note>
    </Section>
  );
}

function CompareReport({ c, items, grid }: { c: ClassificationCase; items: CaseItem[]; grid: Cell[][] }) {
  const rows = items.map((item, i) => ({ item, cells: grid[i] || [] }));
  const agreed = rows.filter((r) => agreement(c, r.cells) === true).length;
  const dead = COMPARE.map((e, j) => ({ ...e, j })).filter(
    ({ j }) => grid.length > 0 && grid.every((row) => isOutcome(row[j]) && row[j].error),
  );
  const firstDead = dead[0] ? grid[0]?.[dead[0].j] : undefined;
  const columns: Column<(typeof rows)[number]>[] = [
    { label: "input", value: (r) => r.item.label },
    ...COMPARE.map((e, j) => ({
      label: e.engine,
      value: (r: (typeof rows)[number]) => <AnswerBadge c={c} item={r.item} cell={r.cells[j]} compact />,
    })),
    {
      label: "agree",
      value: (r) => {
        const a = agreement(c, r.cells);
        return a === null ? "" : a ? <Check className="size-4 text-emerald-500" /> : <X className="size-4 text-rose-500" />;
      },
    },
  ];
  return (
    <Section title={`${c.title} — ${agreed} of ${items.length} inputs where every engine agrees`}>
      <DataTable columns={columns} rows={rows} />
      {dead.length > 0 && (
        <Note tone="warn">
          {dead.map((d) => d.engine).join(", ")} failed every input: {isOutcome(firstDead) ? firstDead.error : ""}. Check that the gateway
          holds that provider's key.
        </Note>
      )}
    </Section>
  );
}

/** true when every engine answered alike, false when they differ, null until all have answered. */
function agreement(c: ClassificationCase, cells: Cell[]): boolean | null {
  const answers = cells.filter((x): x is Outcome => isOutcome(x) && !x.error).map((x) => display(c, x.answer));
  if (answers.length < COMPARE.length) return null;
  return new Set(answers).size === 1;
}

const keyOf = (c: ClassificationCase, item: CaseItem) => `${c.key}\u0000${item.label}\u0000${item.text ?? item.image ?? ""}`;
const sumUsd = (cells: Cell[]) => cells.reduce((s, x) => s + (isOutcome(x) ? Number(x.usd) || 0 : 0), 0);

// --- The screen ----------------------------------------------------------------

export function Classification({ endpoint }: ScreenProps) {
  const [caseKey, setCaseKey] = useState(CASES[0].key);
  const [engine, setEngine] = useState("claude");
  const [model, setModel] = useState("claude-haiku-5-5");
  const [thinking, setThinking] = useState("off");
  const [ownText, setOwnText] = useState("");
  const [mode, setMode] = useState<"single" | "compare">("single");
  const [single, setSingle] = useState<Record<string, Cell>>({});
  const [compare, setCompare] = useState<Record<string, Cell[]>>({});
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);

  // Leaving the screen stops a run, so it cannot write into another tab's pane.
  useEffect(() => () => controller.current?.abort(), []);

  const c = CASES.find((x) => x.key === caseKey) ?? CASES[0];
  const pictured = c.items.some((i) => i.image);
  const items = useMemo<CaseItem[]>(() => {
    const own = ownText.trim();
    return own ? [...c.items, { label: "your text", text: own }] : c.items;
  }, [c, ownText]);

  const singleCells = items.map((item) => single[keyOf(c, item)]);
  const compareCells = items.map((item) => compare[keyOf(c, item)] || []);

  async function runSingle(targets: CaseItem[]) {
    const opts = { engine: engine.trim(), model: model.trim() || null, thinking };
    const local: Cell[] = targets.map(() => "pending");
    const keys = targets.map((item) => keyOf(c, item));
    const title = `${c.title} — ${opts.engine}${opts.model ? ` · ${opts.model}` : ""}`;
    setSingle((s) => ({ ...s, ...Object.fromEntries(keys.map((k) => [k, "pending" as Cell])) }));
    pane.write("pending", `Classifying ${targets.length} input${targets.length === 1 ? "" : "s"} on ${opts.engine}…`, "");
    const draw = () => pane.extra(<SingleReport c={c} items={targets} cells={[...local]} title={title} />);
    draw();
    const signal = controller.current!.signal;
    let shown = false;
    const started = performance.now();
    await pool(
      targets.map((item) => () => ask(endpoint, c, item, opts, { signal, onBody: (body) => showRequest(body, !shown && (shown = true)) })),
      PARALLEL,
      signal,
      (i, result) => {
        local[i] = result;
        setSingle((s) => ({ ...s, [keys[i]]: result }));
        draw();
      },
    );
    finish(
      local,
      keys,
      setSingle,
      started,
      targets,
      opts.engine,
      "Each input was one POST /v1/structured; the Observability tab has every call.",
    );
  }

  async function runCompare(targets: CaseItem[]) {
    const local: Cell[][] = targets.map(() => COMPARE.map(() => "pending" as Cell));
    const keys = targets.map((item) => keyOf(c, item));
    setCompare((s) => ({ ...s, ...Object.fromEntries(keys.map((k, i) => [k, [...local[i]]])) }));
    pane.write("pending", `Asking ${COMPARE.length} engines about ${targets.length} input${targets.length === 1 ? "" : "s"}…`, "");
    const draw = () => pane.extra(<CompareReport c={c} items={targets} grid={local.map((r) => [...r])} />);
    draw();
    const signal = controller.current!.signal;
    let shown = false;
    const jobs: (() => Promise<{ i: number; j: number; result: Outcome }>)[] = [];
    targets.forEach((item, i) =>
      COMPARE.forEach((e, j) =>
        jobs.push(async () => ({
          i,
          j,
          result: await ask(
            endpoint,
            c,
            item,
            { ...e, thinking },
            { signal, onBody: (body) => showRequest(body, !shown && (shown = true)) },
          ),
        })),
      ),
    );
    const started = performance.now();
    await pool(jobs, PARALLEL + 2, signal, (_, { i, j, result }) => {
      local[i][j] = result;
      setCompare((s) => ({ ...s, [keys[i]]: [...local[i]] }));
      draw();
    });
    // A stopped run leaves cells that never started; they go back to empty.
    for (const row of local) row.forEach((cell, j) => cell === "pending" && (row[j] = undefined));
    setCompare((s) => ({ ...s, ...Object.fromEntries(keys.map((k, i) => [k, [...local[i]]])) }));
    draw();
    const flat = local.flat();
    const ms = Math.round(performance.now() - started);
    const failed = flat.filter((x) => isOutcome(x) && x.error).length;
    pane.write(
      failed ? "warn" : "ok",
      `${flat.filter(isOutcome).length} classifications in ${ms} ms, ${usd(sumUsd(flat)) || "$0"}${failed ? `, ${failed} failed` : ""}`,
      JSON.stringify(
        targets.map((item, i) => ({
          input: item.label,
          ...(item.expected !== undefined ? { expected: item.expected } : {}),
          answers: Object.fromEntries(COMPARE.map((e, j) => [e.engine, summarize(local[i][j])])),
        })),
        null,
        2,
      ),
    );
    pane.chips({ engine: COMPARE.map((e) => e.engine).join(" + "), usd_total: String(sumUsd(flat)) });
    hintFrom(flat);
  }

  // The first request of a run is the one the Request and cURL tabs show.
  function showRequest(body: Body, first: boolean) {
    if (first) pane.request({ method: "POST", path: PATH, body: redact(body), curl: curlFor(endpoint, PATH, body, "POST") });
  }

  function finish(
    local: Cell[],
    keys: string[],
    set: typeof setSingle,
    started: number,
    targets: CaseItem[],
    engineName: string,
    detail: string,
  ) {
    local.forEach((cell, i) => cell === "pending" && (local[i] = undefined));
    set((s) => ({ ...s, ...Object.fromEntries(keys.map((k, i) => [k, local[i]])) }));
    const done = local.filter(isOutcome);
    const failed = done.filter((x) => x.error).length;
    const ms = Math.round(performance.now() - started);
    pane.write(
      failed ? "warn" : "ok",
      `${done.length} input${done.length === 1 ? "" : "s"} classified in ${ms} ms, ${usd(sumUsd(local)) || "$0"}${failed ? `, ${failed} failed` : ""}`,
      JSON.stringify(
        {
          note: detail,
          results: targets.map((item, i) => ({
            input: item.label,
            ...(item.expected !== undefined ? { expected: item.expected } : {}),
            ...summarize(local[i]),
          })),
        },
        null,
        2,
      ),
    );
    const answered = done.find((x) => !x.error);
    pane.chips({ engine: engineName, model: answered?.model, usd_total: String(sumUsd(local)) });
    pane.extra(<SingleReport c={c} items={targets} cells={local} title={`${c.title} — ${engineName}`} />);
    hintFrom(local);
  }

  function hintFrom(cells: Cell[]) {
    const failed = cells.find((x): x is Outcome => isOutcome(x) && Boolean(x.error) && x.status !== undefined);
    if (failed) pane.hint(explain(failed.status!, failed.error!));
  }

  async function run(which: "single" | "compare", targets: CaseItem[]) {
    if (busy || !targets.length) return;
    controller.current = new AbortController();
    setBusy(true);
    pane.reset();
    try {
      if (which === "single") await runSingle(targets);
      else await runCompare(targets);
    } catch (error) {
      pane.write("err", "Classification failed", String(error));
    } finally {
      setBusy(false);
    }
  }

  // --- Scoreboard, derived from what has answered so far ----------------------

  const score = (() => {
    if (mode === "single") {
      const done = singleCells.filter(isOutcome);
      const ok = done.filter((x) => !x.error);
      const scored = items.map((item, i) => verdict(c, item, singleCells[i])).filter(Boolean);
      return {
        answered: done.length,
        total: items.length,
        failed: done.length - ok.length,
        correct: scored.filter((v) => v === "pass").length,
        scored: scored.length,
        cost: sumUsd(singleCells),
        latency: ok.length ? Math.round(ok.reduce((s, x) => s + x.ms, 0) / ok.length) : null,
        agreed: null as number | null,
      };
    }
    const flat = compareCells.flat();
    const done = flat.filter(isOutcome);
    const ok = done.filter((x) => !x.error);
    const scored = items.flatMap((item, i) => COMPARE.map((_, j) => verdict(c, item, compareCells[i][j]))).filter(Boolean);
    return {
      answered: done.length,
      total: items.length * COMPARE.length,
      failed: done.length - ok.length,
      correct: scored.filter((v) => v === "pass").length,
      scored: scored.length,
      cost: sumUsd(flat),
      latency: ok.length ? Math.round(ok.reduce((s, x) => s + x.ms, 0) / ok.length) : null,
      agreed: compareCells.filter((row) => agreement(c, row) === true).length,
    };
  })();

  const perEngine = COMPARE.map((_, j) => {
    const verdicts = items.map((item, i) => verdict(c, item, compareCells[i][j])).filter(Boolean);
    return { correct: verdicts.filter((v) => v === "pass").length, scored: verdicts.length };
  });

  return (
    <div className="@container space-y-6">
      <Section
        title="Case"
        description="The sample console's eleven cases. Each input is one POST /v1/structured whose schema allows only the case's answers."
      >
        <div className="grid gap-2 @lg:grid-cols-2 @3xl:grid-cols-3">
          {CASES.map((x) => {
            const pics = x.items.filter((i) => i.image);
            const selected = x.key === caseKey;
            return (
              <button
                key={x.key}
                type="button"
                disabled={busy}
                onClick={() => setCaseKey(x.key)}
                aria-pressed={selected}
                className={cn(
                  "group flex flex-col gap-2 rounded-lg border border-input bg-card/40 p-3 text-left transition-colors hover:border-primary/40 hover:bg-accent/40 disabled:cursor-not-allowed disabled:opacity-60",
                  selected && "border-primary/60 bg-primary/5 ring-1 ring-primary/40",
                )}
              >
                <div className="flex items-center gap-1.5">
                  <Badge variant="outline" className="text-[10.5px]">
                    {KIND_LABEL[x.kind]}
                  </Badge>
                  {pics.length > 0 && (
                    <Badge variant="outline" className="text-[10.5px] text-muted-foreground">
                      <ImageIcon /> pictures
                    </Badge>
                  )}
                  <span className="ml-auto font-mono text-[11px] text-muted-foreground">{x.items.length}</span>
                </div>
                <span className="text-[13px] leading-snug font-medium">{x.title}</span>
                {pics.length ? (
                  <div className="flex gap-1">
                    {pics.slice(0, 4).map((p) => (
                      <img key={p.label} src={p.image} alt="" className="size-7 rounded border bg-white object-contain" />
                    ))}
                  </div>
                ) : (
                  <span className="line-clamp-2 text-xs text-muted-foreground">{x.items[0]?.text}</span>
                )}
              </button>
            );
          })}
        </div>
      </Section>

      <Card size="sm">
        <CardContent className="space-y-2">
          <p className="text-sm font-semibold">{c.question}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground">
              {c.options ? (c.kind === "score" ? "Levels, lowest first" : "Options") : "Answers"}
            </span>
            {(
              c.options || [
                { value: "yes", description: "true" },
                { value: "no", description: "false" },
              ]
            ).map((o) => (
              <Tooltip key={o.value}>
                <TooltipTrigger asChild>
                  <Badge variant="secondary" className="font-mono">
                    {o.value}
                  </Badge>
                </TooltipTrigger>
                <TooltipContent>{o.description}</TooltipContent>
              </Tooltip>
            ))}
          </div>
          <Note>
            {/* The sample's blurbs for picture cases describe its describe-first step, which this page does not take. */}
            {pictured
              ? "Each picture goes to the model as a media part in a structured request. The sample console describes pictures first, because its classifier engines read only text; a chat model reads the picture itself."
              : c.blurb}
          </Note>
        </CardContent>
      </Card>

      <div className="grid gap-4 @xl:grid-cols-3">
        <LabeledField id="cl-engine" label="Engine" apiName="engine">
          <EngineInput id="cl-engine" engines={PICKABLE_ENGINES} value={engine} onChange={setEngine} />
        </LabeledField>
        <LabeledField id="cl-model" label="Model" apiName="model" optional>
          <ModelInput id="cl-model" engine={engine.trim()} value={model} onChange={setModel} />
        </LabeledField>
        <LabeledField id="cl-thinking" label="Thinking" apiName="thinking" hint={THINKING.find((t) => t.value === thinking)?.description}>
          <Segmented id="cl-thinking" value={thinking} onChange={setThinking} choices={THINKING} noneLabel="Default" />
        </LabeledField>
        <div className="@xl:col-span-3">
          <LabeledField id="cl-own" label="Your own text" optional hint="Asked the case's question as one more input">
            <div className="space-y-2">
              {TRY[c.key] && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground">Try</span>
                  <QuickValues options={TRY[c.key]} value={ownText} onPick={setOwnText} />
                </div>
              )}
              <Textarea id="cl-own" rows={2} value={ownText} onChange={(e) => setOwnText(e.target.value)} className="text-[13px]" />
            </div>
          </LabeledField>
        </div>
      </div>

      <Tabs value={mode} onValueChange={(v) => setMode(v as "single" | "compare")} className="gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <TabsList>
            <TabsTrigger value="single" disabled={busy}>
              <Play /> One engine
            </TabsTrigger>
            <TabsTrigger value="compare" disabled={busy}>
              <GitCompareArrows /> Compare engines
            </TabsTrigger>
          </TabsList>
          <div className="ml-auto flex gap-2">
            {busy && (
              <Button variant="outline" size="sm" onClick={() => controller.current?.abort()}>
                <Square /> Stop
              </Button>
            )}
            <Button size="sm" disabled={busy} onClick={() => run(mode, items)}>
              {busy ? <Loader2 className="animate-spin" /> : mode === "single" ? <Play /> : <GitCompareArrows />}
              {mode === "single" ? `Classify all ${items.length}` : `Compare all ${items.length}`}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 @xl:grid-cols-4">
          <Stat
            label="Answered"
            value={`${score.answered}/${score.total}`}
            detail={score.failed ? `${score.failed} failed` : "no failures"}
            tone={score.failed ? "warn" : undefined}
          />
          {mode === "compare" ? (
            <Stat
              label="Agreement"
              value={`${score.agreed}/${items.length}`}
              detail={score.scored ? `${score.correct}/${score.scored} match the key` : "inputs where all three agree"}
            />
          ) : (
            <Stat
              label="Accuracy"
              value={score.scored ? `${Math.round((score.correct / score.scored) * 100)}%` : "—"}
              detail={
                score.scored
                  ? `${score.correct} of ${score.scored} with a key`
                  : `${items.filter((i) => i.expected !== undefined).length} inputs have a key`
              }
              tone={score.scored ? (score.correct === score.scored ? "ok" : "warn") : undefined}
            />
          )}
          <Stat label="Cost" value={usd(score.cost) || "$0"} detail="sum of usd_cost" />
          <Stat label="Latency" value={score.latency === null ? "—" : `${score.latency} ms`} detail="mean per call" />
        </div>

        <TabsContent value="single">
          <ul className="space-y-1.5">
            {items.map((item, i) => (
              <li key={keyOf(c, item)} className="flex items-center gap-3 rounded-lg border bg-card/40 p-2.5">
                <Thumb item={item} />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium">{item.label}</div>
                  {item.text && <p className="line-clamp-2 text-xs text-muted-foreground">{item.text}</p>}
                </div>
                <AnswerBadge c={c} item={item} cell={singleCells[i]} />
                <RunOne disabled={busy} onClick={() => run("single", [item])} />
              </li>
            ))}
          </ul>
        </TabsContent>

        <TabsContent value="compare">
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-[13px]">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">input</th>
                  {COMPARE.map((e, j) => (
                    <th key={e.engine} className="px-3 py-2 text-left font-medium">
                      <span className="font-mono">{e.engine}</span>
                      {perEngine[j].scored > 0 && (
                        <span className="ml-1.5 font-mono text-[10.5px]">
                          {perEngine[j].correct}/{perEngine[j].scored}
                        </span>
                      )}
                    </th>
                  ))}
                  <th className="px-3 py-2 text-left font-medium">agree</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items.map((item, i) => {
                  const a = agreement(c, compareCells[i]);
                  return (
                    <tr key={keyOf(c, item)} className="border-t">
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <Thumb item={item} size="sm" />
                          <span className="font-medium">{item.label}</span>
                        </div>
                      </td>
                      {COMPARE.map((e, j) => (
                        <td key={e.engine} className="px-3 py-2">
                          <AnswerBadge c={c} item={item} cell={compareCells[i][j]} compact />
                        </td>
                      ))}
                      <td className="px-3 py-2">
                        {a === null ? (
                          <span className="text-xs text-muted-foreground">—</span>
                        ) : a ? (
                          <Check className="size-4 text-emerald-500" aria-label="agree" />
                        ) : (
                          <X className="size-4 text-rose-500" aria-label="disagree" />
                        )}
                      </td>
                      <td className="px-2 py-2 text-right">
                        <RunOne disabled={busy} onClick={() => run("compare", [item])} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Note className="pt-2">
            Claude answers on Haiku 5.5; Gemini and OpenAI on their engines' default models. A column's figure is how many of its answers
            match this console's key.
          </Note>
        </TabsContent>
      </Tabs>

      <Note>
        Accuracy counts only inputs with an expected answer, a key this console adds where the case's own rules settle it. Judgment calls
        (the mixed-up slang, the expiring certificate, every cat) carry none.
      </Note>
    </div>
  );
}

function RunOne({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" disabled={disabled} onClick={onClick} aria-label="Classify this input">
          <Play />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Classify this input alone</TooltipContent>
    </Tooltip>
  );
}

function summarize(cell: Cell): Record<string, unknown> {
  if (!isOutcome(cell)) return { answer: null };
  if (cell.error) return { error: cell.error, ms: cell.ms };
  return { answer: cell.answer, model: cell.model, ms: cell.ms, usd_cost: cell.usd ?? null, cache_hit: cell.cache || false };
}
