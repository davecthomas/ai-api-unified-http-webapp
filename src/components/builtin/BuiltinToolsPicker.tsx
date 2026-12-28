// Built-in tools for one call: a card for each tool the chosen model has and
// this deployment allows, with the gateway's own description. Turning a card
// on opens its options, built from the option list the gateway reports. The
// form holds the choice; the request's builtin_tools is built from it at
// send time. The plain openai engine has none, so it shows the tools of
// openai-responses instead, and picking one moves the screen there.

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowRightLeft, Info, Table2, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Panel } from "@/components/app/Panel";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDebounced } from "@/hooks/use-debounced";
import { useField, useForms } from "@/stores/forms";
import { useModels } from "@/components/pickers/useChoices";
import { useGateway } from "@/lib/gateway";
import { providerOf } from "@/lib/providers";
import { errorDetail } from "@/lib/errors";
import { cn } from "@/lib/utils";
import {
  callerTools,
  kindLabel,
  optionLabel,
  parseSelection,
  problems,
  providerTools,
  prune,
  serialize,
  startPick,
  toRequest,
  type ModelTools,
  type Picked,
  type Selection,
  type ToolOptionSpec,
  type ToolSpec,
} from "@/lib/builtin-tools";
import { iconFor, useModelTools } from "./model-tools";
import { CheckCard } from "./CheckCard";
import { ToolCompare } from "./ToolCompare";
import type { EndpointSpec, FieldSpec } from "@/endpoints/types";

// ── One option ───────────────────────────────────────────────────────────────

function placeholderFor(option: ToolOptionSpec): string {
  if (option.type === "string_list") return option.name.endsWith("domains") ? "e.g. pypi.org, docs.python.org" : "comma-separated";
  if (option.type === "object") return "{ }";
  if (option.type === "integer" || option.type === "number") return "the provider's default";
  return "";
}

function OptionField({
  id,
  option,
  value,
  onChange,
  models,
}: {
  id: string;
  option: ToolOptionSpec;
  value: string;
  onChange: (value: string) => void;
  models: string[];
}) {
  let control;
  if (option.type === "boolean") {
    control = (
      <ToggleGroup
        id={id}
        type="single"
        variant="outline"
        size="sm"
        value={value || "default"}
        onValueChange={(v) => onChange(v === "default" || !v ? "" : v)}
      >
        <ToggleGroupItem value="default">Default</ToggleGroupItem>
        <ToggleGroupItem value="true">On</ToggleGroupItem>
        <ToggleGroupItem value="false">Off</ToggleGroupItem>
      </ToggleGroup>
    );
  } else if (option.type === "object") {
    control = (
      <Textarea
        id={id}
        rows={3}
        value={value}
        placeholder={placeholderFor(option)}
        onChange={(e) => onChange(e.target.value)}
        className="font-mono text-xs"
      />
    );
  } else {
    const numeric = option.type === "integer" || option.type === "number";
    // A model option names a model, so the engine's catalogue is offered.
    const list = option.name === "model" && models.length ? `${id}-models` : undefined;
    control = (
      <>
        <Input
          id={id}
          type={numeric ? "number" : "text"}
          inputMode={option.type === "integer" ? "numeric" : undefined}
          step={option.type === "integer" ? 1 : undefined}
          min={option.name === "max_uses" ? 1 : undefined}
          value={value}
          list={list}
          placeholder={placeholderFor(option)}
          onChange={(e) => onChange(e.target.value)}
          className={cn((numeric || option.type === "string") && "font-mono", "h-8 text-[13px]")}
        />
        {list && (
          <datalist id={list}>
            {models.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        )}
      </>
    );
  }
  return (
    <div className="space-y-1">
      <div className="flex items-baseline gap-2">
        <Label htmlFor={id} className="text-[12.5px]">
          {optionLabel(option.name)}
        </Label>
        <code className="truncate text-[10.5px] text-muted-foreground">{option.name}</code>
        <span
          className={cn(
            "ml-auto text-[10px] tracking-wide uppercase",
            option.required ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground",
          )}
        >
          {option.required ? "required" : "optional"}
        </span>
      </div>
      {control}
      <p className="text-[11.5px] leading-snug text-muted-foreground">{option.description}</p>
    </div>
  );
}

// ── One tool's options ───────────────────────────────────────────────────────

function ToolOptions({
  id,
  spec,
  picked,
  tools,
  models,
  onChange,
}: {
  id: string;
  spec: ToolSpec;
  picked: Picked;
  tools: ModelTools;
  models: string[];
  onChange: (picked: Picked) => void;
}) {
  const Icon = iconFor(spec.kind);
  // Required options first: they decide whether the call can go at all.
  const options = [...spec.options].sort((a, b) => Number(b.required) - Number(a.required));
  const setOption = (option: ToolOptionSpec, value: string) =>
    onChange({ ...picked, options: { ...picked.options, [option.name]: { type: option.type, value } } });
  const hasResource = picked.servers !== undefined || picked.store !== undefined;
  if (!options.length && !hasResource) return null;
  return (
    <fieldset className="space-y-3 rounded-lg border border-input bg-card/40 p-3">
      <legend className="flex items-center gap-1.5 px-1 text-[12.5px] font-medium">
        <Icon className="size-3.5 text-primary" />
        {kindLabel(spec.kind)} options
      </legend>
      {picked.servers !== undefined && (
        <div className="space-y-1.5">
          <p className="text-[12.5px] font-medium">Servers</p>
          <div className="flex flex-wrap gap-3">
            {tools.mcpServers.map((server) => (
              <label key={server} className="flex items-center gap-1.5 font-mono text-xs">
                <Checkbox
                  checked={picked.servers?.includes(server)}
                  onCheckedChange={(on) =>
                    onChange({
                      ...picked,
                      servers: on ? [...(picked.servers ?? []), server] : (picked.servers ?? []).filter((s) => s !== server),
                    })
                  }
                />
                {server}
              </label>
            ))}
          </div>
          <p className="text-[11.5px] text-muted-foreground">
            The servers this deployment names. Their address and token stay on the gateway.
          </p>
        </div>
      )}
      {picked.store !== undefined && (
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-store`} className="text-[12.5px]">
            File store
          </Label>
          <Select value={picked.store || undefined} onValueChange={(store) => onChange({ ...picked, store })}>
            <SelectTrigger id={`${id}-store`} className="h-8 w-full font-mono text-xs">
              <SelectValue placeholder="Pick a store" />
            </SelectTrigger>
            <SelectContent>
              {tools.fileStores.map((store) => (
                <SelectItem key={store} value={store} className="font-mono text-xs">
                  {store}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[11.5px] text-muted-foreground">The stores this deployment names. Their provider IDs stay on the gateway.</p>
        </div>
      )}
      {options.length > 0 && (
        <div className="grid grid-cols-1 gap-3 @xl:grid-cols-2">
          {options.map((option) => (
            <div key={option.name} className={cn(option.type === "object" && "@xl:col-span-2")}>
              <OptionField
                id={`${id}-${option.name}`}
                option={option}
                value={picked.options?.[option.name]?.value ?? ""}
                onChange={(v) => setOption(option, v)}
                models={models}
              />
            </div>
          ))}
        </div>
      )}
    </fieldset>
  );
}

// ── One tool's card ──────────────────────────────────────────────────────────

function ToolCard({ spec, on, onToggle }: { spec: ToolSpec; on: boolean; onToggle: () => void }) {
  const count = spec.options.length;
  return (
    <CheckCard
      icon={iconFor(spec.kind)}
      title={kindLabel(spec.kind)}
      code={spec.kind}
      badge={
        spec.beta && (
          <Badge variant="outline" className="h-4 px-1 text-[9.5px] uppercase">
            beta
          </Badge>
        )
      }
      description={spec.description}
      footnote={`${count ? `${count} option${count === 1 ? "" : "s"}` : "no options"}${spec.with_own_tools ? "" : " · not with your own tools"}`}
      on={on}
      onToggle={onToggle}
    />
  );
}

// ── The kinds you run ────────────────────────────────────────────────────────

function YoursGroup({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-[12px] font-medium">You run these</p>
      <p className="text-[11.5px] text-muted-foreground">
        The model asks for one, and the chat waits while you type the result, such as a command's output. Nothing runs on this page or on
        the gateway.
      </p>
      <div className="grid grid-cols-1 gap-2 @xl:grid-cols-2" role="group" aria-label="Tools you run">
        {children}
      </div>
    </div>
  );
}

// ── The picker ───────────────────────────────────────────────────────────────

function Notice({ tone = "info", children }: { tone?: "info" | "warn"; children: React.ReactNode }) {
  const Icon = tone === "warn" ? TriangleAlert : Info;
  return (
    <div
      className={cn(
        "flex gap-2 rounded-lg border px-3 py-2 text-xs leading-relaxed",
        tone === "warn"
          ? "border-amber-500/40 bg-amber-500/5 text-amber-900 dark:text-amber-200"
          : "border-input bg-muted/30 text-muted-foreground",
      )}
    >
      <Icon className="mt-0.5 size-3.5 shrink-0" />
      <div className="min-w-0 space-y-1.5">{children}</div>
    </div>
  );
}

export function BuiltinToolsPicker({
  endpoint,
  field,
  ownTools = false,
  callerRun = false,
}: {
  endpoint: EndpointSpec;
  field: FieldSpec;
  ownTools?: boolean;
  /** A conversation turn: offer the kinds the caller runs, answered by hand in the chat. */
  callerRun?: boolean;
}) {
  const id = `${endpoint.id}-${field.name}`;
  const [raw, setRaw] = useField(endpoint, field.name);
  const [engineRaw] = useField(endpoint, field.engineField || "engine");
  const [modelRaw] = useField(endpoint, "model");
  const engine = String(engineRaw ?? "").trim();
  // The model box changes on every keystroke; ask once it settles.
  const model = useDebounced(String(modelRaw ?? "").trim(), 400);
  const query = useModelTools(engine, model);
  const tools = query.data;
  const gateway = useGateway();
  const catalogue = useModels(engine);
  const models = useMemo(() => (catalogue.data ?? []).map((c) => c.value), [catalogue.data]);
  const setValues = useForms((s) => s.setValues);
  const [compare, setCompare] = useState(false);
  const [dropped, setDropped] = useState<string[]>([]);
  const engineField = field.engineField || "engine";
  // Chat Completions has no built-in tools; the Responses API, same models, has.
  const sibling = engine === "openai" ? "openai-responses" : "";
  const siblingQuery = useModelTools(sibling, "");

  const selection = useMemo(() => parseSelection(raw), [raw]);
  const set = (next: Selection) => setRaw(serialize(next));

  // A new model keeps only what it offers, and says what went.
  useEffect(() => {
    if (!tools) return;
    const { kept, dropped: gone } = prune(selection, tools, callerRun);
    if (gone.length) {
      setRaw(serialize(kept));
      setDropped(gone);
    }
  }, [tools]); // eslint-disable-line react-hooks/exhaustive-deps

  const offered = providerTools(tools?.specs ?? null);
  const askers = callerTools(tools?.specs ?? null);
  const yours = callerRun ? askers : [];
  const provider = providerOf(engine)?.label;
  const where = tools?.model || model || "the engine's default model";
  const issues = problems(selection, tools, ownTools);
  const request = toRequest(selection);
  // On the plain openai engine, the tools of openai-responses stand in.
  const borrowing = Boolean(sibling) && !offered.length && !yours.length;
  const theirs = borrowing ? providerTools(siblingQuery.data?.specs ?? null) : [];
  const theirsYours = borrowing && callerRun ? callerTools(siblingQuery.data?.specs ?? null) : [];

  const toggle = (spec: ToolSpec) => {
    setDropped([]);
    if (selection[spec.kind]) {
      const next = { ...selection };
      delete next[spec.kind];
      set(next);
    } else if (tools) {
      set({ ...selection, [spec.kind]: startPick(spec, tools) });
    }
  };

  // A tool picked on the plain openai engine moves the screen to openai-responses with it on.
  const adopt = (spec: ToolSpec) => {
    const there = siblingQuery.data;
    if (!there) return;
    setDropped([]);
    setValues(endpoint.id, { [engineField]: sibling, model: "", [field.name]: serialize({ [spec.kind]: startPick(spec, there) }) });
  };

  let body;
  if (!engine || engine === "auto") {
    body = (
      <Notice>
        <p>
          Choose an engine to see the tools its models have. Built-in tools are checked against the one model that serves the call, so{" "}
          <code>auto</code> routing can send kinds only, with no options.
        </p>
      </Notice>
    );
  } else if (query.isLoading) {
    body = (
      <div className="grid grid-cols-1 gap-2 @xl:grid-cols-2" aria-label="Loading the model's tools">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[72px] rounded-lg" />
        ))}
      </div>
    );
  } else if (query.isError) {
    body = (
      <Notice tone="warn">
        <p>
          Couldn't read the tools for {where}: {errorDetail(query.error) || String(query.error)}
        </p>
      </Notice>
    );
  } else if (tools && tools.specs === null) {
    body = (
      <Notice>
        <p>
          Gateway {gateway.data?.health.service_version ?? "this version"} has no built-in tools. They arrive in gateway 2.1.0, with library
          4.15.0.
        </p>
      </Notice>
    );
  } else if (borrowing) {
    body = (
      <div className="space-y-3">
        <Notice>
          <p>
            The <code>openai</code> engine calls Chat Completions, which has no built-in tools. OpenAI's tools run on the Responses API.
            Pick one and this screen switches to <code>openai-responses</code>, which serves the same models.
          </p>
        </Notice>
        {siblingQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-2 @xl:grid-cols-2" aria-label="Loading OpenAI's tools">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-[72px] rounded-lg" />
            ))}
          </div>
        ) : theirs.length || theirsYours.length ? (
          <>
            {theirs.length > 0 && (
              <div className="grid grid-cols-1 gap-2 @xl:grid-cols-2" role="group" aria-label="Built-in tools">
                {theirs.map((spec) => (
                  <ToolCard key={spec.kind} spec={spec} on={false} onToggle={() => adopt(spec)} />
                ))}
              </div>
            )}
            {theirsYours.length > 0 && (
              <YoursGroup>
                {theirsYours.map((spec) => (
                  <ToolCard key={spec.kind} spec={spec} on={false} onToggle={() => adopt(spec)} />
                ))}
              </YoursGroup>
            )}
          </>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setValues(endpoint.id, { [engineField]: sibling, model: "" })}>
            <ArrowRightLeft />
            Switch to openai-responses
          </Button>
        )}
      </div>
    );
  } else if (!offered.length && !yours.length) {
    body = (
      <Notice>
        <p>
          No built-in tools on <span className="font-mono">{where}</span> here. The model may have none, or this deployment hasn't turned
          them on: they ship off, and an operator allows them in <code>config/models.json</code> under{" "}
          <code>completions.builtin_tools</code>.
        </p>
        <Button size="sm" variant="link" className="h-auto p-0 text-xs" onClick={() => setCompare(true)}>
          See which engines have tools
        </Button>
      </Notice>
    );
  } else {
    body = (
      <div className="space-y-3">
        {offered.length > 0 && (
          <div className="grid grid-cols-1 gap-2 @xl:grid-cols-2" role="group" aria-label="Built-in tools">
            {offered.map((spec) => (
              <ToolCard key={spec.kind} spec={spec} on={Boolean(selection[spec.kind])} onToggle={() => toggle(spec)} />
            ))}
          </div>
        )}
        {yours.length > 0 && (
          <YoursGroup>
            {yours.map((spec) => (
              <ToolCard key={spec.kind} spec={spec} on={Boolean(selection[spec.kind])} onToggle={() => toggle(spec)} />
            ))}
          </YoursGroup>
        )}
        {tools &&
          Object.entries(selection).map(([kind, picked]) => {
            const spec = tools.specs?.[kind];
            return spec ? (
              <ToolOptions
                key={kind}
                id={`${id}-${kind}`}
                spec={spec}
                picked={picked}
                tools={tools}
                models={models}
                onChange={(next) => set({ ...selection, [kind]: next })}
              />
            ) : null;
          })}
        {askers.length > 0 && !callerRun && (
          <p className="text-[11.5px] text-muted-foreground">
            {askers.map((s) => kindLabel(s.kind)).join(", ")} {askers.length === 1 ? "is" : "are"} left out: the model asks the caller to
            run {askers.length === 1 ? "it" : "them"}, and a completion can't wait for an answer. Conversation offers{" "}
            {askers.length === 1 ? "it" : "them"}, and you type the result.
          </p>
        )}
      </div>
    );
  }

  // What a closed panel says: the tools that are on, or how many there are to pick.
  const on = Object.keys(selection).map(kindLabel);
  const available = borrowing ? theirs.length + theirsYours.length : offered.length + yours.length;
  let summary: ReactNode;
  if (on.length) summary = <span className="text-foreground">{on.join(", ")}</span>;
  else if (!engine || engine === "auto") summary = "pick an engine to see its tools";
  else if (query.isLoading || siblingQuery.isLoading) summary = "loading…";
  else if (available) summary = `none on · ${available} to pick from`;
  else summary = "none on this model";

  return (
    <div className="space-y-2">
      <Panel
        id={`${endpoint.id}.${field.name}`}
        title="Built-in tools"
        code={field.name}
        summary={summary}
        actions={
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-6 shrink-0 gap-1 px-1.5 text-[11.5px] text-muted-foreground"
            onClick={() => setCompare(true)}
          >
            <Table2 className="size-3.5" />
            <span className="max-sm:sr-only">Compare engines</span>
          </Button>
        }
      >
        <div className="space-y-2">
          {(offered.length > 0 || yours.length > 0) && (
            <p id={id} className="text-xs text-muted-foreground">
              Tools {provider ?? "the provider"} runs during the call, then answers with what they found. These are the ones{" "}
              <span className="font-mono">{tools?.model}</span> has here.
            </p>
          )}
          {body}
          {request.length > 0 && (
            <p className="truncate font-mono text-[11px] text-muted-foreground" title={JSON.stringify(request)}>
              sends {JSON.stringify(request)}
            </p>
          )}
        </div>
      </Panel>
      {dropped.length > 0 && (
        <p className="text-[11.5px] text-amber-700 dark:text-amber-400">
          Turned off, not on {where}: {dropped.join(", ")}.
        </p>
      )}
      {issues.length > 0 && (
        <ul className="space-y-0.5 text-[12px] text-destructive" aria-live="polite">
          {issues.map((issue) => (
            <li key={issue} className="flex gap-1.5">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
              {issue}
            </li>
          ))}
        </ul>
      )}
      <ToolCompare
        open={compare}
        onOpenChange={setCompare}
        current={engine}
        onUse={(next) => {
          setValues(endpoint.id, { [engineField]: next, model: "" });
          setCompare(false);
        }}
      />
    </div>
  );
}
