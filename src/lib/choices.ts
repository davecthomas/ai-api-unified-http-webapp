// Catalogues as choices a person can read. Each function turns what the
// gateway (or this console) knows into a name, a line on what it means, and
// short marks, so a picker never shows a bare identifier on its own.

import type { Choice } from "@/endpoints/types";
import type { Recent, RecentKind } from "@/stores/recents";

// --- engines ----------------------------------------------------------------

const ENGINE_ABOUT: Record<string, string> = {
  claude: "Anthropic's Claude API",
  openai: "OpenAI API",
  "openai-responses": "OpenAI Responses API",
  "google-gemini": "Google Gemini API",
  google: "Google Cloud Speech",
  bedrock: "Amazon Bedrock: Claude, Nova, and more",
  "azure-openai": "Azure OpenAI; the model is your deployment name",
  anthropic: "Claude models hosted on Bedrock",
  mistral: "Mistral models hosted on Bedrock",
  llama: "Llama models hosted on Bedrock",
  voyage: "Voyage AI embeddings, tuned for retrieval",
  auto: "The router picks a model by how hard the prompt is",
  "nova-sonic": "Amazon Nova Sonic on Bedrock",
  "openai-realtime": "OpenAI Realtime",
};

export function engineChoices(engines: readonly string[]): Choice[] {
  return engines.map((value) => ({ value, label: value, description: ENGINE_ABOUT[value] }));
}

// --- voices -----------------------------------------------------------------

export interface VoiceEntry {
  voice_id: string;
  voice_name?: string;
  locale?: string;
  language?: string;
  accent?: string;
  gender?: string;
}

export interface AudioFormat {
  key: string;
  description: string;
  file_extension?: string;
  sample_rate_hz?: number;
}

export interface VoiceModel {
  name: string;
  display_name?: string;
  description?: string;
  is_default?: boolean;
  capabilities?: Record<string, boolean | number>;
}

export interface VoiceCatalogue {
  engine?: string;
  /** The model this catalogue describes (gateway 1.46.0 and later). */
  model?: string;
  models?: VoiceModel[];
  default_model?: string;
  /** False where the engine takes the model from the voice and refuses a model field. */
  model_selectable?: boolean;
  default_voice_id?: string;
  default_audio_format?: string;
  voices: VoiceEntry[];
  audio_formats: AudioFormat[];
  /** What `model` supports. */
  capabilities?: Record<string, boolean | number>;
}

const regionNames = (() => {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" });
  } catch {
    return null;
  }
})();

/** "en-US" as "English (United States)"; the code itself when the browser cannot say. */
export function localeName(locale: string | undefined): string {
  if (!locale) return "Any language";
  try {
    return regionNames?.of(locale) ?? locale;
  } catch {
    return locale;
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function voiceChoices(catalogue: VoiceCatalogue | null): Choice[] {
  if (!catalogue) return [];
  return catalogue.voices.map((v) => {
    const isDefault = v.voice_id === catalogue.default_voice_id;
    const traits = [v.gender && cap(v.gender), v.accent && cap(v.accent)].filter(Boolean).join(" · ");
    return {
      value: v.voice_id,
      label: v.voice_name || cap(v.voice_id),
      description: traits || undefined,
      badges: isDefault ? ["default"] : [],
      group: localeName(v.locale),
      meta: { locale: v.locale ?? "", gender: v.gender ?? "", accent: v.accent ?? "" },
    };
  });
}

/**
 * Speech models as a listener would choose them: the friendly name, what it
 * is for, and marks for the default, emotion control, SSML, and a shutdown
 * date the gateway's description announces.
 */
export function voiceModelChoices(catalogue: VoiceCatalogue | null): Choice[] {
  if (!catalogue?.models?.length || catalogue.model_selectable === false) return [];
  return catalogue.models.map((m) => {
    let description = m.description ?? "";
    const retires = description.match(/shuts? (?:it )?down on (\d{4}-\d{2}-\d{2})/)?.[1];
    if (retires) description = description.replace(/^Deprecated:[^.]*\.\s*/, "");
    const caps = m.capabilities ?? {};
    const name = (m.display_name || m.name).replace(/^(OpenAI|Azure|Google|AWS|Amazon)\s+/, "").replace(/\s+model$/i, "");
    return {
      value: m.name,
      label: name,
      code: name.toLowerCase() === m.name.toLowerCase() ? undefined : m.name,
      description: description || undefined,
      badges: [
        m.is_default || m.name === catalogue.default_model ? "default" : "",
        caps.supports_emotion_control ? "emotion" : "",
        caps.supports_ssml ? "SSML" : "",
        retires ? `retires ${retires}` : "",
      ].filter(Boolean),
    };
  });
}

// What each codec trades, in a listener's terms.
const CODECS: Record<string, { name: string; about: string; mark: string }> = {
  mp3: { name: "MP3", about: "Compressed. Plays everywhere.", mark: "compressed" },
  opus: { name: "Opus", about: "Compressed, smallest for its quality. Best for streaming and calls.", mark: "compressed" },
  aac: { name: "AAC", about: "Compressed. Native on Apple devices.", mark: "compressed" },
  flac: { name: "FLAC", about: "Lossless: every sample kept, about half the size of WAV.", mark: "lossless" },
  wav: { name: "WAV", about: "Uncompressed. Largest file, simplest to edit.", mark: "uncompressed" },
  pcm: { name: "PCM", about: "Raw samples with no header, for audio pipelines.", mark: "uncompressed" },
  ulaw: { name: "μ-law", about: "Telephone quality, 8-bit. For phone systems.", mark: "telephony" },
  alaw: { name: "A-law", about: "Telephone quality, 8-bit. For phone systems.", mark: "telephony" },
};

export function formatChoices(catalogue: VoiceCatalogue | null): Choice[] {
  if (!catalogue) return [];
  return catalogue.audio_formats.map((f) => {
    const [codec = f.key, rate] = f.key.split("_");
    const known = CODECS[codec.toLowerCase()];
    const hz = f.sample_rate_hz ?? (rate ? Number(rate) : undefined);
    const khz = hz ? `${(hz / 1000).toLocaleString("en", { maximumFractionDigits: 1 })} kHz` : "";
    return {
      value: f.key,
      label: [known?.name ?? codec.toUpperCase(), khz].filter(Boolean).join(" · "),
      description: known?.about ?? f.description,
      badges: [known?.mark, f.key === catalogue.default_audio_format ? "default" : ""].filter(Boolean) as string[],
    };
  });
}

export function localeChoices(catalogue: VoiceCatalogue | null): Choice[] {
  if (!catalogue) return [];
  const counts = new Map<string, number>();
  for (const v of catalogue.voices) if (v.locale) counts.set(v.locale, (counts.get(v.locale) ?? 0) + 1);
  return [...counts].map(([value, n]) => ({
    value,
    label: localeName(value),
    description: value,
    badges: [`${n} voice${n === 1 ? "" : "s"}`],
  }));
}

// --- models -----------------------------------------------------------------

export interface CatalogEntry {
  model: string;
  provider: string;
  status?: string;
  sunset_date?: string | null;
  recommended_replacement?: string | null;
  pricing?: { token_rates?: { input_per_1m: string; output_per_1m?: string | null } };
}

const dollars = (s: string) => `$${Number(s).toLocaleString("en", { maximumFractionDigits: 3 })}`;

/**
 * Current models first, then deprecated ones (they run until their shutdown
 * date), then ones the provider lists that the price list does not. Retired
 * models are left out: the gateway refuses them.
 */
export function modelChoices(body: { catalog?: CatalogEntry[]; models?: string[] } | null): Choice[] {
  if (!body) return [];
  const seen = new Map<string, Choice>();
  for (const entry of body.catalog || []) {
    if (entry.status === "retired") continue;
    const rates = entry.pricing?.token_rates;
    const price = rates
      ? `${dollars(rates.input_per_1m)} in${rates.output_per_1m ? ` · ${dollars(rates.output_per_1m)} out` : ""} per 1M tokens`
      : "No price listed";
    const deprecated = entry.status === "deprecated";
    seen.set(entry.model, {
      value: entry.model,
      label: entry.model,
      description: deprecated && entry.recommended_replacement ? `${price}. Replaced by ${entry.recommended_replacement}` : price,
      badges: deprecated ? [entry.sunset_date ? `shuts down ${entry.sunset_date}` : "deprecated"] : [],
      group: deprecated ? "Deprecated" : "Current",
    });
  }
  for (const model of body.models || [])
    if (!seen.has(model))
      seen.set(model, {
        value: model,
        label: model,
        description: "Listed by the provider, not priced: cost reads null",
        group: "Not in the price list",
      });
  return [...seen.values()];
}

// --- this console's own records -----------------------------------------------

const ago = (ts: number) => {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
};

export function recentChoices(items: Recent[], kind: RecentKind): Choice[] {
  return items
    .filter((r) => r.kind === kind)
    .map((r) => ({
      value: r.id,
      label: r.label || r.id,
      description: `${r.id.length > 28 ? `${r.id.slice(0, 12)}…${r.id.slice(-8)}` : r.id} · ${ago(r.ts)}`,
      fills: r.fills,
    }));
}

export function listChoices(values: string[], description?: string): Choice[] {
  return values.map((value) => ({ value, label: value, description }));
}
