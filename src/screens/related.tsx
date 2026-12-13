// Related & rank: what embedding distance measures, by hand.
//
// Type a phrase. A chat model writes five sentences that relate to it to
// different degrees (POST /v1/structured, so the five come back as a list,
// not as prose to parse), the phrase and the five are embedded in one call
// (POST /v1/embeddings), and the page ranks the sentences by cosine
// similarity to the phrase. The sample console's embeddings screen does the
// same with the library directly. A second tab is the sample's "Similarity
// pair": two texts, one embeddings call, one score.

import { useEffect, useRef, useState } from "react";
import { ArrowDownWideNarrow, ChevronRight, GitCompareArrows, Loader2, TriangleAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Note, Section } from "@/components/app/Section";
import { ModelInput } from "@/components/request/ModelInput";
import { LabeledField } from "@/components/request/LabeledField";
import { Combobox } from "@/components/pickers/Combobox";
import { ChoiceCards, Segmented } from "@/components/pickers/ChoiceButtons";
import { QuickValues } from "@/components/pickers/ValueHelpers";
import { engineChoices } from "@/lib/choices";
import { engineFor } from "@/lib/providers";
import { useUi } from "@/stores/ui";
import { EMBED_MODELS } from "./picker-presets";
import { EMBED_ENGINES } from "@/endpoints/fields";
import { explain } from "@/lib/explain";
import { parseJson, usd } from "@/lib/format";
import { curlFor, record, redact, send, withTags } from "@/lib/http";
import { cn } from "@/lib/utils";
import { pane } from "@/stores/response";
import type { Body, EndpointSpec, ScreenProps } from "@/endpoints/types";

const COUNT = 5;

const WRITER_SCHEMA = {
  type: "object",
  properties: {
    // Exactly five. From gateway 1.45.3 (library 4.11.1) Claude takes these
    // bounds, but as guidance in the field's description rather than a
    // constraint, so the count is checked below and never trusted.
    sentences: { type: "array", items: { type: "string" }, minItems: COUNT, maxItems: COUNT },
  },
  required: ["sentences"],
  additionalProperties: false,
};

const SYSTEM =
  "Write five sentences that relate to the user's phrase to clearly different degrees: " +
  "one close paraphrase, one on the same topic, one loosely related, one sharing only a " +
  "surface word, and one unrelated. Shuffle them so their order gives nothing away.";

const EMBED_CHOICES = engineChoices(EMBED_ENGINES);
const WRITER_ENGINES = ["claude", "openai", "google-gemini"];
const WRITER_CHOICES = engineChoices(WRITER_ENGINES);

/** The engines this screen offers, for the provider switch. */
export const RELATED_ENGINES: readonly string[] = [...new Set([...EMBED_ENGINES, ...WRITER_ENGINES])];

// The provider's engines where it offers them, else the screen's own: an
// embedder and a writer that work on this deployment out of the box.
function startingEngines(provider: string) {
  const embed = engineFor(provider, EMBED_ENGINES) ?? "google-gemini";
  const writer = engineFor(provider, WRITER_ENGINES) ?? "claude";
  return { embed, writer, writerModel: writer === "claude" ? "claude-haiku-5-5" : "" };
}

// Phrases that spread the five sentences out well: a concrete scene, a
// topic with jargon, a word with two meanings.
const PHRASES: [string, string][] = [
  ["dogs like to sniff things", "Dogs sniffing"],
  ["a cozy cabin in the snow", "Snowy cabin"],
  ["machine learning in hospitals", "ML in hospitals"],
  ["how to bake sourdough bread", "Sourdough"],
  ["the bank raised interest rates", "A word, two meanings"],
];

// Pairs that show what the score means: near 1, middling, and low.
const PAIRS: { label: string; a: string; b: string }[] = [
  { label: "Paraphrase", a: "The cat sat on the mat.", b: "A feline rested on a rug." },
  { label: "Opposite opinions", a: "I love this phone; the battery lasts for days.", b: "This phone is awful; the battery dies by noon." },
  { label: "Same word, other meaning", a: "We had a picnic on the river bank.", b: "The bank approved my mortgage." },
  { label: "Support search", a: "How do I reset my password?", b: "Steps to recover access to your account" },
  { label: "Unrelated", a: "The volcano erupted overnight.", b: "Add two cups of flour and stir." },
];

interface Vectors {
  vectors: { index: number; embedding: number[] }[];
  dimensions?: number;
  engine?: string;
  model?: string;
}

interface Written {
  data?: { sentences?: string[] };
  finish_reason?: string;
  engine?: string;
  model?: string;
  usd_cost?: string | null;
}

/** A gateway refusal, kept whole so the pane can explain it. */
class CallError extends Error {
  readonly status: number;
  readonly text: string;
  constructor(status: number, text: string, message: string) {
    super(message);
    this.status = status;
    this.text = text;
  }
}

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function inOrder(result: Vectors): number[][] {
  return [...result.vectors].sort((x, y) => x.index - y.index).map((x) => x.embedding);
}

/** A bar scaled between the lowest and highest score, so small spreads still read. */
function Bar({ score, min, max, className }: { score: number; min: number; max: number; className?: string }) {
  const width = max > min ? ((score - min) / (max - min)) * 100 : 100;
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}>
      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.max(4, width).toFixed(0)}%` }} />
    </div>
  );
}

// --- What goes in the response pane ---------------------------------------------

function Ranked({
  phrase,
  ranked,
  vectors,
  miscount,
}: {
  phrase: string;
  ranked: { text: string; score: number }[];
  vectors: Vectors;
  miscount: string | null;
}) {
  const min = Math.min(...ranked.map((r) => r.score));
  const max = Math.max(...ranked.map((r) => r.score));
  return (
    <Section title={`Ranked by cosine similarity to “${phrase}”`}>
      {miscount && (
        <Alert className="border-amber-500/40 text-amber-800 dark:text-amber-200">
          <TriangleAlert />
          <AlertTitle>The writer miscounted</AlertTitle>
          <AlertDescription className="text-amber-800/90 dark:text-amber-200/90">{miscount}</AlertDescription>
        </Alert>
      )}
      <ol className="divide-y overflow-hidden rounded-lg border">
        {ranked.map((r, i) => (
          <li key={i} className="flex items-start gap-3 px-3 py-2.5">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-xs font-semibold">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-[13px] leading-snug">{r.text}</p>
              <Bar score={r.score} min={min} max={max} />
            </div>
            <span className="shrink-0 font-mono text-xs tabular text-muted-foreground">{r.score.toFixed(4)}</span>
          </li>
        ))}
      </ol>
      <Note>
        {vectors.dimensions} dimensions from {vectors.engine}
        {vectors.model ? ` · ${vectors.model}` : ""}. The writer was asked for five degrees of relatedness and to shuffle them; the ranking
        is the embedding's opinion of which is which. Scores cluster high on some models: the order matters more than the absolute value.
      </Note>
    </Section>
  );
}

function Pair({ a, b, score, result }: { a: string; b: string; score: number; result: Vectors }) {
  return (
    <Section title="Cosine similarity">
      <div className="space-y-2 rounded-lg border p-4">
        <div className="font-mono text-3xl font-semibold tabular">{score.toFixed(4)}</div>
        <Bar score={score} min={0} max={1} className="h-2" />
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[13px]">
        <dt className="font-semibold">A</dt>
        <dd>{a}</dd>
        <dt className="font-semibold">B</dt>
        <dd>{b}</dd>
      </dl>
      <Note>
        {result.dimensions} dimensions from {result.engine}. 1 is the same direction; unrelated text on most models still scores well above
        0, so compare scores with each other rather than with a fixed line.
      </Note>
    </Section>
  );
}

// --- The screen ----------------------------------------------------------------

export function Related({ endpoint }: ScreenProps) {
  const provider = useUi((s) => s.provider);
  const [phrase, setPhrase] = useState("dogs like to sniff things");
  const [embedEngine, setEmbedEngine] = useState(() => startingEngines(provider).embed);
  const [embedModel, setEmbedModel] = useState("");
  const [writerEngine, setWriterEngine] = useState(() => startingEngines(provider).writer);
  const [writerModel, setWriterModel] = useState(() => startingEngines(provider).writerModel);
  const [textA, setTextA] = useState("The cat sat on the mat.");
  const [textB, setTextB] = useState("A feline rested on a rug.");
  const [busy, setBusy] = useState<null | "rank" | "pair">(null);
  const [step, setStep] = useState(0);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Switching provider while this screen is open moves both engines, and
  // their models back to each engine's default.
  const followed = useRef(provider);
  useEffect(() => {
    if (followed.current === provider) return;
    followed.current = provider;
    const next = startingEngines(provider);
    setEmbedEngine(next.embed);
    setEmbedModel("");
    setWriterEngine(next.writer);
    setWriterModel(next.writerModel);
  }, [provider]);

  async function call(path: string, body: Body): Promise<Record<string, unknown>> {
    withTags(endpoint, body);
    pane.request({ method: "POST", path, body: redact(body), curl: curlFor(endpoint, path, body, "POST") });
    const started = performance.now();
    const response = await send(endpoint, { method: "POST", path, body });
    const text = await response.text();
    const parsed = parseJson<Record<string, unknown>>(text);
    // Ledger lines name the route each call used, not this screen.
    const as: Pick<EndpointSpec, "id" | "label"> = {
      id: path === "/v1/structured" ? "structured" : "embeddings",
      label: `POST ${path}`,
    };
    record(as, {
      path,
      status: response.status,
      body: parsed,
      ms: Math.round(performance.now() - started),
      tags: (body.tags as Record<string, string>) || null,
    });
    if (!response.ok) {
      throw new CallError(response.status, text, `${path} answered ${response.status}: ${String(parsed?.detail || parsed?.error || "")}`);
    }
    return parsed || {};
  }

  function fail(heading: string, error: unknown) {
    pane.write("err", heading, String(error instanceof Error ? error.message : error));
    if (error instanceof CallError) pane.hint(explain(error.status, error.text));
  }

  const embedBody = (inputs: string[]): Body => {
    const body: Body = { engine: embedEngine.trim(), inputs };
    if (embedModel.trim()) body.model = embedModel.trim();
    return body;
  };

  async function rank() {
    const v = phrase.trim();
    if (!v || busy) return;
    setBusy("rank");
    pane.reset();
    const started = performance.now();
    try {
      setStep(1);
      pane.write("pending", "1/2 writing five related sentences…", "");
      const writer: Body = {
        engine: writerEngine.trim(),
        prompt: v,
        system_prompt: SYSTEM,
        response_schema: WRITER_SCHEMA,
        thinking: "off",
      };
      if (writerModel.trim()) writer.model = writerModel.trim();
      const written = (await call("/v1/structured", writer)) as Written;
      const wrote = written.data?.sentences || [];
      const sentences = wrote.slice(0, COUNT);
      if (!sentences.length) throw new Error(`the writer gave no sentences (finish ${written.finish_reason})`);
      const miscount =
        wrote.length === COUNT
          ? null
          : `The schema asked for exactly ${COUNT} sentences and ${written.engine} wrote ${wrote.length}` +
            (wrote.length > COUNT ? `; the first ${COUNT} are ranked. ` : ". ") +
            "Claude reads minItems and maxItems as guidance, not a constraint, so check counts yourself.";

      if (!alive.current) return;
      setStep(2);
      pane.write("pending", `2/2 embedding the phrase and ${sentences.length} sentences…`, "");
      const vectors = (await call("/v1/embeddings", embedBody([v, ...sentences]))) as unknown as Vectors;
      const byIndex = inOrder(vectors);
      const ranked = sentences.map((text, i) => ({ text, score: cosine(byIndex[0], byIndex[i + 1]) })).sort((a, b) => b.score - a.score);
      if (!alive.current) return;

      pane.extra(<Ranked phrase={v} ranked={ranked} vectors={vectors} miscount={miscount} />);
      pane.write(
        miscount ? "warn" : "ok",
        `ranked in ${Math.round(performance.now() - started)} ms · writing cost ${usd(written.usd_cost) || "$0"}`,
        JSON.stringify(
          {
            sentences,
            asked: COUNT,
            written: wrote.length,
            writer: { engine: written.engine, model: written.model, usd_cost: written.usd_cost },
            ranked: ranked.map((r) => ({ score: Number(r.score.toFixed(4)), text: r.text })),
          },
          null,
          2,
        ),
      );
      pane.chips(written);
    } catch (error) {
      if (alive.current) fail("Related & rank failed", error);
    } finally {
      if (alive.current) {
        setBusy(null);
        setStep(0);
      }
    }
  }

  async function pair() {
    const a = textA.trim();
    const b = textB.trim();
    if (!a || !b || busy) return;
    setBusy("pair");
    pane.reset();
    const started = performance.now();
    try {
      pane.write("pending", "embedding two texts…", "");
      const result = (await call("/v1/embeddings", embedBody([a, b]))) as unknown as Vectors;
      const [va, vb] = inOrder(result);
      const score = cosine(va, vb);
      if (!alive.current) return;
      pane.extra(<Pair a={a} b={b} score={score} result={result} />);
      pane.write(
        "ok",
        `cosine ${score.toFixed(4)} from one POST /v1/embeddings (${Math.round(performance.now() - started)} ms)`,
        JSON.stringify(
          { cosine: Number(score.toFixed(6)), dimensions: result.dimensions, engine: result.engine, model: result.model },
          null,
          2,
        ),
      );
      pane.chips(result);
    } catch (error) {
      if (alive.current) fail("compare failed", error);
    } finally {
      if (alive.current) setBusy(null);
    }
  }

  return (
    <div className="@container space-y-6">
      <Section title="Embeddings" description="Used by both tabs: one POST /v1/embeddings per run.">
        <div className="grid gap-4">
          <LabeledField id="rr-embed-engine" label="Embedding engine" apiName="engine">
            <ChoiceCards
              id="rr-embed-engine"
              value={embedEngine}
              onChange={(v) => {
                setEmbedEngine(v);
                setEmbedModel("");
              }}
              choices={EMBED_CHOICES}
            />
          </LabeledField>
          <LabeledField id="rr-embed-model" label="Embedding model" apiName="model" optional>
            <Combobox
              id="rr-embed-model"
              value={embedModel}
              onChange={(v) => setEmbedModel(v)}
              choices={EMBED_MODELS[embedEngine] ?? []}
              clearable
              placeholder="the engine's default model"
            />
          </LabeledField>
        </div>
      </Section>

      <Tabs defaultValue="rank" className="gap-4">
        <TabsList>
          <TabsTrigger value="rank" disabled={busy !== null}>
            <ArrowDownWideNarrow /> Related &amp; rank
          </TabsTrigger>
          <TabsTrigger value="pair" disabled={busy !== null}>
            <GitCompareArrows /> Compare two texts
          </TabsTrigger>
        </TabsList>

        <TabsContent value="rank" className="space-y-4">
          <LabeledField id="rr-phrase" label="Phrase">
            <div className="space-y-2">
              <Input
                id="rr-phrase"
                value={phrase}
                onChange={(e) => setPhrase(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void rank()}
                className="text-[13px]"
              />
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground">Try</span>
                <QuickValues options={PHRASES} value={phrase} onPick={setPhrase} />
              </div>
            </div>
          </LabeledField>

          <Collapsible className="group/more rounded-lg border">
            <CollapsibleTrigger className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium">
              <ChevronRight className="size-4 text-muted-foreground transition-transform group-data-[state=open]/more:rotate-90" />
              The writer
              <span className="truncate font-mono text-xs font-normal text-muted-foreground">
                {writerEngine}
                {writerModel ? ` · ${writerModel}` : ""}
              </span>
            </CollapsibleTrigger>
            <CollapsibleContent className="grid gap-4 border-t p-3 @xl:grid-cols-2">
              <LabeledField id="rr-writer-engine" label="Writer engine" apiName="engine">
                <Segmented
                  id="rr-writer-engine"
                  value={writerEngine}
                  onChange={(v) => {
                    setWriterEngine(v);
                    setWriterModel("");
                  }}
                  choices={WRITER_CHOICES}
                />
              </LabeledField>
              <LabeledField id="rr-writer-model" label="Writer model" apiName="model" optional>
                <ModelInput id="rr-writer-model" engine={writerEngine.trim()} value={writerModel} onChange={setWriterModel} />
              </LabeledField>
            </CollapsibleContent>
          </Collapsible>

          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" onClick={rank} disabled={busy !== null || !phrase.trim()}>
              {busy === "rank" ? <Loader2 className="animate-spin" /> : <ArrowDownWideNarrow />}
              Related &amp; rank
            </Button>
            {busy === "rank" && (
              <ol className="flex items-center gap-2 text-xs text-muted-foreground">
                {["write five sentences", "embed and rank"].map((label, i) => (
                  <li key={label} className={cn("flex items-center gap-1.5", step === i + 1 && "font-medium text-foreground")}>
                    <span
                      className={cn(
                        "flex size-4 items-center justify-center rounded-full border font-mono text-[10px]",
                        step > i + 1 && "border-primary bg-primary text-primary-foreground",
                        step === i + 1 && "border-primary text-primary",
                      )}
                    >
                      {i + 1}
                    </span>
                    {label}
                  </li>
                ))}
              </ol>
            )}
          </div>
          <Note>
            Two calls: POST /v1/structured writes five sentences related to the phrase to different degrees, then one POST /v1/embeddings
            embeds the phrase and all five, and the page ranks them by cosine similarity. The schema asks for exactly {COUNT}; the count is
            checked, because Claude treats the bounds as guidance.
          </Note>
        </TabsContent>

        <TabsContent value="pair" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">Try a pair</span>
            <QuickValues
              options={PAIRS.map((p, i) => [String(i), p.label] as const)}
              value={String(PAIRS.findIndex((p) => p.a === textA && p.b === textB))}
              onPick={(i) => {
                const p = PAIRS[Number(i)];
                if (!p) return;
                setTextA(p.a);
                setTextB(p.b);
              }}
            />
          </div>
          <div className="grid gap-4 @xl:grid-cols-2">
            <LabeledField id="rp-a" label="Text A">
              <Input id="rp-a" value={textA} onChange={(e) => setTextA(e.target.value)} className="text-[13px]" />
            </LabeledField>
            <LabeledField id="rp-b" label="Text B">
              <Input id="rp-b" value={textB} onChange={(e) => setTextB(e.target.value)} className="text-[13px]" />
            </LabeledField>
          </div>
          <Button size="sm" variant="outline" onClick={pair} disabled={busy !== null || !textA.trim() || !textB.trim()}>
            {busy === "pair" ? <Loader2 className="animate-spin" /> : <GitCompareArrows />}
            Compare two texts
          </Button>
          <Note>The sample's Similarity pair: two texts, one POST /v1/embeddings, one cosine score.</Note>
        </TabsContent>
      </Tabs>

      <Note>The sample console also embeds pictures (Multimodal); the gateway's embeddings route takes text only.</Note>
    </div>
  );
}
