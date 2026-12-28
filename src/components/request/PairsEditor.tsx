// Named options with a description each: a classifier's choices or levels.
// Rows to fill in rather than JSON to get right.

import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TemplateChips } from "@/components/pickers/ValueHelpers";
import { parseJson } from "@/lib/format";
import type { FieldSpec, Template } from "@/endpoints/types";

type Row = Record<string, string>;

export function PairsEditor({
  id,
  field,
  value,
  onChange,
  onTemplate,
}: {
  id: string;
  field: FieldSpec;
  value: string;
  onChange: (value: string) => void;
  onTemplate: (value: string, template: Template) => void;
}) {
  const { keys, labels, min, ordered } = field.pair!;
  const rows = parseJson<Row[]>(value) ?? [];
  const save = (next: Row[]) => onChange(JSON.stringify(next, null, 2));
  const edit = (i: number, key: string, text: string) => save(rows.map((r, j) => (j === i ? { ...r, [key]: text } : r)));
  const move = (i: number, by: number) => {
    const next = [...rows];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    save(next);
  };
  return (
    <div className="space-y-2">
      {field.templates && <TemplateChips templates={field.templates} value={value} onPick={onTemplate} />}
      <ol id={id} className="space-y-2">
        {rows.map((row, i) => (
          <li key={i} className="flex items-start gap-1.5 rounded-lg border bg-card/40 p-2">
            <div className="grid min-w-0 flex-1 gap-1.5 @md:grid-cols-[minmax(7rem,1fr)_2.5fr]">
              {keys.map((key, k) => (
                <Input
                  key={key}
                  value={row[key] ?? ""}
                  aria-label={`${labels[k]} ${i + 1}`}
                  placeholder={labels[k]}
                  onChange={(e) => edit(i, key, e.target.value)}
                  className={k === 0 ? "h-8 font-mono text-[13px]" : "h-8 text-[13px]"}
                />
              ))}
            </div>
            {ordered && (
              <>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={i === 0}
                  aria-label={`Move ${labels[0]} ${i + 1} down the scale`}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={i === rows.length - 1}
                  aria-label={`Move ${labels[0]} ${i + 1} up the scale`}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown />
                </Button>
              </>
            )}
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={rows.length <= min}
              aria-label={`Remove ${labels[0]} ${i + 1}`}
              onClick={() => save(rows.filter((_, j) => j !== i))}
            >
              <X />
            </Button>
          </li>
        ))}
      </ol>
      <Button variant="outline" size="xs" onClick={() => save([...rows, Object.fromEntries(keys.map((k) => [k, ""]))])}>
        <Plus /> Add
      </Button>
    </div>
  );
}
