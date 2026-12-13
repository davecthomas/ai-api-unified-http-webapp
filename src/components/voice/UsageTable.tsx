// A session's running usage, as the gateway's usage frames report it. It covers
// tokens by modality, the cached part of each input, transcribed seconds, and
// the cost so far.

import { DataTable, type Column } from "@/components/app/DataTable";
import { usd } from "@/lib/format";
import type { Usage } from "@/lib/realtime";

interface Row {
  modality: string;
  input?: number;
  cached?: number;
  output?: number;
}

const n = (v?: number) => (v === undefined ? "—" : v.toLocaleString());

const COLUMNS: Column<Row>[] = [
  { label: "Tokens", value: (r) => r.modality },
  { label: "Input", value: (r) => n(r.input), numeric: true },
  { label: "Cached input", value: (r) => n(r.cached), numeric: true },
  { label: "Output", value: (r) => n(r.output), numeric: true },
];

export function UsageTable({ usage }: { usage: Usage }) {
  const rows: Row[] = [
    {
      modality: "Speech",
      input: usage.input_speech_tokens ?? 0,
      cached: usage.cached_input_speech_tokens ?? 0,
      output: usage.output_speech_tokens ?? 0,
    },
    {
      modality: "Text",
      input: usage.input_text_tokens ?? 0,
      cached: usage.cached_input_text_tokens ?? 0,
      output: usage.output_text_tokens ?? 0,
    },
    { modality: "Image", input: usage.input_image_tokens ?? 0, cached: usage.cached_input_image_tokens ?? 0 },
  ];
  const seconds = Number(usage.transcription_audio_seconds || 0);
  return (
    <div className="space-y-3">
      <DataTable columns={COLUMNS} rows={rows} />
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border bg-muted/30 px-3 py-2">
          <div className="text-[11px] text-muted-foreground">Transcribed audio</div>
          <div className="font-mono text-lg font-semibold tabular">{seconds.toFixed(1)} s</div>
        </div>
        <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
          <div className="text-[11px] text-muted-foreground">Cost so far</div>
          <div className="font-mono text-lg font-semibold tabular">
            {usage.usd_cost === null || usage.usd_cost === undefined ? (
              <span className="text-sm text-amber-600 dark:text-amber-400">unpriced</span>
            ) : (
              usd(usage.usd_cost) || "$0"
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
