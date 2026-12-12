// One declared field as a control. The declaration says what kind of value
// it holds; this picks the control and keeps the raw value in the form store.

import { useQuery } from "@tanstack/react-query";
import { Paperclip, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { SuggestInput } from "./SuggestInput";
import { useModels } from "./ModelInput";
import { LabeledField } from "./LabeledField";
import { readFiles } from "@/lib/files";
import { kb } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useField, useForms } from "@/stores/forms";
import type { EndpointSpec, FieldSpec, FileData, Option } from "@/endpoints/types";

// Radix Select refuses an empty value, and "" means "send nothing" here.
const NONE = "__none__";

function pairs(options: readonly Option[] = []): [string, string][] {
  return options.map((o) => (Array.isArray(o) ? [o[0], o[1]] : [o as string, o === "" ? "(default)" : (o as string)]));
}

export function isWide(field: FieldSpec): boolean {
  return ["textarea", "json", "lines", "file"].includes(field.type);
}

function Suggesting({
  endpoint,
  field,
  id,
  value,
  onChange,
}: {
  endpoint: EndpointSpec;
  field: FieldSpec;
  id: string;
  value: string;
  onChange: (v: string) => void;
}) {
  // A model field follows the engine field beside it.
  const engineName = field.engineField || "engine";
  const engineField = (endpoint.fields || []).find((f) => f.name === engineName);
  const engine = useForms((s) => {
    if (field.type !== "model") return "";
    const held = s.forms[endpoint.id];
    if (held && Object.hasOwn(held, engineName)) return String(held[engineName] ?? "");
    return engineField ? String(engineField.value ?? "") : field.engine || "";
  });
  const models = useModels(field.type === "model" ? engine : "");
  const custom = useQuery({
    queryKey: ["suggest", endpoint.id, field.name],
    queryFn: () => (field.suggest ? field.suggest() : Promise.resolve([])),
    enabled: field.type !== "model" && Boolean(field.suggest),
    staleTime: 5 * 60_000,
  });
  const query = field.type === "model" ? models : custom;
  const suggestions = field.type === "engine" ? pairs(field.options).map(([v]) => ({ value: v })) : query.data || [];
  return (
    <SuggestInput
      id={id}
      value={value}
      onChange={onChange}
      suggestions={suggestions}
      loading={query.isFetching}
      placeholder={field.placeholder || (field.type === "model" ? "engine default" : undefined)}
    />
  );
}

export function FieldControl({ endpoint, field }: { endpoint: EndpointSpec; field: FieldSpec }) {
  const [raw, setRaw] = useField(endpoint, field.name);
  const id = `${endpoint.id}-${field.name}`;
  const label = field.label || field.name;

  if (field.type === "checkbox") {
    return (
      <div className="flex items-start gap-3 rounded-lg border bg-card/40 px-3 py-2.5">
        <Switch id={id} checked={Boolean(raw)} onCheckedChange={(v) => setRaw(v)} className="mt-0.5" />
        <div className="space-y-0.5">
          <Label htmlFor={id} className="font-mono text-[12.5px]">
            {label}
          </Label>
          {field.hint && <p className="text-xs text-muted-foreground">{field.hint}</p>}
        </div>
      </div>
    );
  }

  let control;
  const text = typeof raw === "string" ? raw : "";
  if (field.type === "select") {
    control = (
      <Select value={text === "" ? NONE : text} onValueChange={(v) => setRaw(v === NONE ? "" : v)}>
        <SelectTrigger id={id} className="w-full font-mono text-[13px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {pairs(field.options).map(([v, l]) => (
            <SelectItem key={v || NONE} value={v === "" ? NONE : v} className="font-mono text-[13px]">
              {l}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  } else if (field.type === "textarea" || field.type === "json" || field.type === "lines") {
    control = (
      <Textarea
        id={id}
        value={text}
        rows={field.rows || (field.type === "json" ? 10 : 4)}
        spellCheck={field.type === "textarea"}
        onChange={(e) => setRaw(e.target.value)}
        className={cn("resize-y text-[13px]", field.type !== "textarea" && "font-mono text-[12.5px] leading-relaxed")}
      />
    );
  } else if (field.type === "file") {
    const files = (raw as FileData[]) || [];
    control = (
      <div className="space-y-2">
        <label
          htmlFor={id}
          className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 py-2.5 text-sm text-muted-foreground hover:border-primary/50 hover:text-foreground"
        >
          <Paperclip className="size-4" />
          {files.length ? `${files.length} file(s) attached, choose again to replace` : "Choose files…"}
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
  } else if (field.type === "engine" || field.type === "model" || field.suggest) {
    control = <Suggesting endpoint={endpoint} field={field} id={id} value={text} onChange={(v) => setRaw(v)} />;
  } else {
    control = (
      <Input
        id={id}
        type={field.type === "number" ? "number" : "text"}
        step={field.step ?? (field.type === "number" ? "any" : undefined)}
        value={text}
        placeholder={field.placeholder}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => setRaw(e.target.value)}
        className="font-mono text-[13px]"
      />
    );
  }

  return (
    <LabeledField id={id} label={label} optional={field.optional} hint={field.hint}>
      {control}
    </LabeledField>
  );
}
