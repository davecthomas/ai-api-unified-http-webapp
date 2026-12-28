// One declared field as a control. The declaration says what kind of value
// it holds and where its choices come from. This picks the control a person
// would want for that (voice cards, a slider, a described list, buttons in a
// row). It keeps the raw value in the form store.

import { useEffect, type ReactNode } from "react";
import { Paperclip, TriangleAlert, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Why } from "@/components/app/Why";
import { Combobox } from "@/components/pickers/Combobox";
import { ChoiceCards, MultiChoice, Segmented } from "@/components/pickers/ChoiceButtons";
import { VoicePicker } from "@/components/pickers/VoicePicker";
import { QuickValues, RangeField, TemplateChips, optionPairs } from "@/components/pickers/ValueHelpers";
import { useApplies, useChoices, useGate, useRange, useVoiceQuery } from "@/components/pickers/useChoices";
import { DialogueEditor } from "@/components/voice/DialogueEditor";
import { SpeakersField } from "@/components/voice/SpeakersField";
import { LabeledField } from "./LabeledField";
import { PairsEditor } from "./PairsEditor";
import { readFiles } from "@/lib/files";
import { humanize, kb } from "@/lib/format";
import { cn } from "@/lib/utils";
import { dependents, useField, useForms } from "@/stores/forms";
import { BuiltinToolsPicker } from "@/components/builtin/BuiltinToolsPicker";
import { useUi } from "@/stores/ui";
import { engineFor, offeredEngines, providerById } from "@/lib/providers";
import type { Choice, EndpointSpec, FieldSpec, FileData } from "@/endpoints/types";

export function isWide(field: FieldSpec): boolean {
  if (
    ["textarea", "json", "lines", "file", "builtin_tools", "pairs", "dialogue", "speakers"].includes(field.type) ||
    field.display === "voices" ||
    field.display === "cards"
  )
    return true;
  // A row of buttons that will not fit half the form takes the whole width.
  if (field.display === "segmented") {
    const labels = field.choices?.map((c) => c.label) ?? optionPairs(field.options).map(([, l]) => l);
    const buttons = labels.length + (field.optional ? 1 : 0);
    return buttons > 5 || labels.join("").length + (field.optional ? 7 : 0) > 26;
  }
  return false;
}

/** Whether a field is drawn as a picker rather than a box to type in. */
function isPicker(field: FieldSpec): boolean {
  return Boolean(
    field.choices || field.source || field.options || field.type === "engine" || field.type === "model" || field.type === "select",
  );
}

// Short labels with nothing to explain fit in a row of buttons.
function autoDisplay(field: FieldSpec, choices: Choice[]): NonNullable<FieldSpec["display"]> {
  if (field.display) return field.display;
  if (field.type === "model" || field.source) return "list";
  const short = choices.every((c) => c.label.length <= 14 && !c.description);
  if (choices.length && choices.length <= 5 && short) return "segmented";
  return "list";
}

const NONE_LABEL: Record<string, string> = {
  model: "the engine's default model",
};

function Picker({
  endpoint,
  field,
  id,
  value,
  set,
  disabled,
}: {
  endpoint: EndpointSpec;
  field: FieldSpec;
  id: string;
  value: string;
  set: (v: string) => void;
  disabled?: boolean;
}) {
  const { choices, loading } = useChoices(endpoint, field);
  const { engine, model } = useVoiceQuery(endpoint);
  const setValues = useForms((s) => s.setValues);
  const pick = (v: string, choice?: Choice) => {
    set(v);
    // What belongs to the old engine goes first; the choice may then fill it.
    const emptied = v === value ? {} : dependents(endpoint.fields ?? [], field.name);
    if (choice?.fills || Object.keys(emptied).length) setValues(endpoint.id, { ...emptied, ...choice?.fills });
  };
  const display = autoDisplay(field, choices);
  // An optional field with no empty choice of its own can still send nothing.
  const hasEmpty = choices.some((c) => c.value === "");
  const noneLabel = field.optional && !hasEmpty ? "Default" : undefined;

  if (field.type === "lines") return <MultiChoice id={id} value={value} onChange={set} choices={choices} />;
  if (display === "voices")
    return <VoicePicker id={id} value={value} onChange={set} choices={choices} loading={loading} engine={engine} model={model} />;
  if (display === "segmented")
    return <Segmented id={id} value={value} onChange={pick} choices={choices} noneLabel={noneLabel} disabled={disabled} />;
  if (display === "cards")
    return <ChoiceCards id={id} value={value} onChange={pick} choices={choices} noneLabel={noneLabel} disabled={disabled} />;
  const custom = field.custom ?? (field.type !== "select" && field.type !== "engine");
  const empty = choices.find((c) => c.value === "");
  return (
    <Combobox
      id={id}
      value={value}
      onChange={pick}
      choices={choices.filter((c) => c.value !== "")}
      loading={loading}
      custom={custom}
      clearable={field.optional || hasEmpty}
      disabled={disabled}
      placeholder={
        empty?.label ||
        field.placeholder ||
        NONE_LABEL[field.type] ||
        (field.source?.startsWith("recent-") ? "Pick one from this session, or paste an ID" : "Choose…")
      }
    />
  );
}

/**
 * An optional box a person types in, with a button that empties it. The
 * button shows only while there is something to clear, and hands focus back
 * to the box so the next keystroke starts the new value.
 */
function Clearable({
  id,
  label,
  show,
  multiline,
  onClear,
  children,
}: {
  id: string;
  label: string;
  show: boolean;
  multiline?: boolean;
  onClear: () => void;
  children: ReactNode;
}) {
  return (
    <div className="relative">
      {children}
      {show && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={`Clear ${label}`}
          title="Clear: not sent"
          onClick={() => {
            onClear();
            document.getElementById(id)?.focus();
          }}
          className={cn("absolute right-1 text-muted-foreground hover:text-foreground", multiline ? "top-1.5" : "top-1/2 -translate-y-1/2")}
        >
          <X />
        </Button>
      )}
    </div>
  );
}

/**
 * How an engine field stands against the provider switch. It is set by the
 * switch, set apart from it on this screen (with a way back), or out of its
 * reach.
 */
function ProviderNote({ endpoint, field, value }: { endpoint: EndpointSpec; field: FieldSpec; value: string }) {
  const provider = providerById(useUi((s) => s.provider));
  const setValues = useForms((s) => s.setValues);
  if (!provider) return null;
  const engine = engineFor(provider.id, offeredEngines(field));
  if (!engine) return <>{provider.label} has no engine for this, so this screen keeps its own.</>;
  if (value === engine) return <>Set by the provider switch: {provider.label}. A change here is for this screen only.</>;
  return (
    <>
      Set apart from the provider switch ({provider.label}).{" "}
      <button
        type="button"
        className="font-medium text-primary underline-offset-2 hover:underline"
        onClick={() => setValues(endpoint.id, { [field.name]: engine, ...dependents(endpoint.fields ?? [], field.name) })}
      >
        Use {engine}
      </button>
    </>
  );
}

export function FieldControl({ endpoint, field }: { endpoint: EndpointSpec; field: FieldSpec }) {
  const [raw, setRaw] = useField(endpoint, field.name);
  const setValues = useForms((s) => s.setValues);
  const ruledOut = useGate(endpoint, field);
  const range = useRange(endpoint, field);
  const applicable = useApplies(endpoint, field);
  const provider = useUi((s) => s.provider);
  // A blocking gate disables the control, and a warning gate leaves it usable.
  // A hiding gate leaves it out, as a choice this deployment does not offer.
  const gate = field.gate?.warn ? null : ruledOut;
  const warning = field.gate?.warn ? ruledOut : null;
  const id = `${endpoint.id}-${field.name}`;
  const label = field.label || humanize(field.name);
  const apiName = field.name;
  const hidden = Boolean(ruledOut && field.gate?.hide);
  // A field the deployment does not offer sends nothing, even if it held a
  // value from another gateway.
  useEffect(() => {
    if (hidden && raw) setRaw("");
  }, [hidden, raw, setRaw]);

  if (hidden || !applicable) return null;

  if (field.type === "builtin_tools") return <BuiltinToolsPicker endpoint={endpoint} field={field} />;

  if (field.type === "checkbox") {
    return (
      <Why reason={gate} className="block">
        <div className={cn("flex items-start gap-3 rounded-lg border border-input bg-card/40 px-3 py-2.5", gate && "opacity-50")}>
          <Switch id={id} checked={Boolean(raw)} disabled={Boolean(gate)} onCheckedChange={(v) => setRaw(v)} className="mt-0.5" />
          <div className="space-y-0.5">
            <Label htmlFor={id} className="text-[13px]">
              {label}
              {label.toLowerCase() !== apiName.replaceAll("_", " ") && (
                <code className="ml-1.5 text-[11px] font-normal text-muted-foreground">{apiName}</code>
              )}
            </Label>
            {(gate || field.hint) && <p className="text-xs text-muted-foreground">{gate || field.hint}</p>}
          </div>
        </div>
      </Why>
    );
  }

  let control;
  const text = typeof raw === "string" ? raw : "";
  const disabled = Boolean(gate);
  // Identifiers and numbers read best in mono; words a person writes do not.
  const mono = field.type === "number" || field.type === "date" || /(^|_)ids?$/.test(field.name);
  // Optional words can be emptied in one click. Number and date boxes keep
  // their own browser controls at the right edge, so they go without.
  const clearable = Boolean(field.optional) && !disabled && field.type !== "number" && field.type !== "date";
  const clearing = clearable && text !== "";

  if (field.type === "pairs") {
    control = (
      <PairsEditor
        id={id}
        field={field}
        value={text}
        onChange={(v) => setRaw(v)}
        onTemplate={(v, t) => setValues(endpoint.id, { [field.name]: v, ...t.fills })}
      />
    );
  } else if (field.type === "dialogue") {
    control = <DialogueEditor endpoint={endpoint} field={field} id={id} value={text} onChange={(v) => setRaw(v)} />;
  } else if (field.type === "speakers") {
    control = <SpeakersField endpoint={endpoint} field={field} id={id} value={text} onChange={(v) => setRaw(v)} />;
  } else if (field.type === "file") {
    const files = (raw as FileData[]) || [];
    control = (
      <div className="space-y-2">
        <label
          htmlFor={id}
          className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-input px-3 py-2.5 text-sm text-muted-foreground hover:border-primary/50 hover:text-foreground"
        >
          <Paperclip className="size-4" />
          {files.length ? `${files.length} file(s) attached, choose again to replace` : field.multiple ? "Choose files…" : "Choose a file…"}
          <input
            id={id}
            type="file"
            className="sr-only"
            accept={field.accept || "image/*"}
            multiple={field.multiple}
            onChange={async (e) => setRaw(await readFiles(e.target.files))}
          />
        </label>
        {files.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {files.map((f, i) => (
              <li
                key={`${f.filename}-${i}`}
                className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 font-mono text-[11px]"
              >
                {f.filename} · {kb(f.size)}
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Remove ${f.filename}`}
                  onClick={() => setRaw(files.filter((_, j) => j !== i))}
                >
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  } else if (isPicker(field) && field.type !== "textarea" && field.type !== "json") {
    control = <Picker endpoint={endpoint} field={field} id={id} value={text} set={(v) => setRaw(v)} disabled={disabled} />;
  } else if (field.type === "number" && field.range) {
    const rest = field.placeholder !== undefined && field.placeholder !== "" ? Number(field.placeholder) : undefined;
    control = (
      <RangeField
        id={id}
        value={text}
        onChange={(v) => setRaw(v)}
        range={range ?? field.range}
        rest={rest}
        optional={field.optional}
        disabled={disabled}
      />
    );
  } else if (field.type === "textarea" || field.type === "json" || field.type === "lines") {
    control = (
      <div className="space-y-2">
        {field.templates && (
          <TemplateChips
            templates={field.templates}
            value={text}
            onPick={(v, t) => {
              setRaw(v);
              if (t.fills) setValues(endpoint.id, t.fills);
            }}
          />
        )}
        <Clearable id={id} label={label} show={clearing} multiline onClear={() => setRaw("")}>
          <Textarea
            id={id}
            value={text}
            rows={field.rows || (field.type === "json" ? 10 : 4)}
            spellCheck={field.type === "textarea"}
            disabled={disabled}
            placeholder={field.placeholder}
            onChange={(e) => setRaw(e.target.value)}
            className={cn(
              "resize-y text-[13px]",
              field.type !== "textarea" && "font-mono text-[12.5px] leading-relaxed",
              clearable && "pr-9",
            )}
          />
        </Clearable>
      </div>
    );
  } else {
    control = (
      <Clearable id={id} label={label} show={clearing} onClear={() => setRaw("")}>
        <Input
          id={id}
          type={field.type === "number" ? "number" : field.type === "date" ? "date" : "text"}
          step={field.step ?? (field.type === "number" ? "any" : undefined)}
          value={text}
          placeholder={field.placeholder}
          spellCheck={!mono}
          autoComplete="off"
          disabled={disabled}
          onChange={(e) => setRaw(e.target.value)}
          className={cn("text-[13px]", mono && "font-mono", clearable && "pr-8")}
        />
      </Clearable>
    );
  }

  // One-click values sit under any typed control that declares them.
  const quick = field.quick && !isPicker(field) && field.type !== "file" && !disabled && (
    <QuickValues options={field.quick} value={text} onPick={(v) => setRaw(v)} />
  );

  return (
    <LabeledField
      id={id}
      label={label}
      apiName={apiName}
      optional={field.optional}
      hint={gate || (field.followsProvider && provider ? <ProviderNote endpoint={endpoint} field={field} value={text} /> : field.hint)}
      muted={Boolean(gate)}
    >
      <Why reason={gate} className="block">
        <div className="space-y-2">
          {control}
          {quick}
          {warning && (
            <p className="flex items-start gap-1.5 text-xs text-amber-600 dark:text-amber-400">
              <TriangleAlert className="mt-px size-3.5 shrink-0" />
              {warning}
            </p>
          )}
        </div>
      </Why>
    </LabeledField>
  );
}
