// Who serves a request, as a person thinks of it: the company, not the
// engine token. Each provider owns the engine tokens it answers to, in the
// order a screen should prefer them, so one choice sets every screen's
// engine: OpenAI is `openai` on completions, Sora on video, and Realtime
// for speech to speech.

import type { FieldSpec } from "@/endpoints/types";

export interface Provider {
  id: string;
  label: string;
  /** What it serves here, in a line. */
  about: string;
  /** The engine tokens it answers to, preferred first. */
  engines: readonly string[];
}

export const PROVIDERS: readonly Provider[] = [
  { id: "anthropic", label: "Anthropic", about: "Claude, from Anthropic's own API", engines: ["claude"] },
  {
    id: "openai",
    label: "OpenAI",
    about: "GPT, embeddings, Sora video, Realtime voice, transcription",
    engines: ["openai", "openai-realtime", "openai-responses"],
  },
  {
    id: "google",
    label: "Google",
    about: "Gemini, embeddings, Veo video, Cloud Speech",
    engines: ["google-gemini", "google"],
  },
  {
    id: "bedrock",
    label: "Amazon Bedrock",
    about: "Claude, Nova, Llama, and Mistral on AWS; Nova Reel and Nova Sonic",
    engines: ["bedrock", "nova-sonic", "anthropic", "mistral", "llama"],
  },
  { id: "azure", label: "Azure OpenAI", about: "OpenAI models deployed in your Azure account", engines: ["azure-openai"] },
  { id: "voyage", label: "Voyage AI", about: "Embeddings tuned for retrieval", engines: ["voyage"] },
];

export function providerById(id: string): Provider | undefined {
  return PROVIDERS.find((p) => p.id === id);
}

/** The provider an engine token belongs to. */
export function providerOf(engine: string): Provider | undefined {
  return PROVIDERS.find((p) => p.engines.includes(engine));
}

/** The engine a provider uses where these are offered, or none if it offers none of them. */
export function engineFor(providerId: string, offered: readonly string[]): string | undefined {
  return providerById(providerId)?.engines.find((e) => offered.includes(e));
}

/** The engine tokens an engine field offers, from its options or its described choices. */
export function offeredEngines(field: FieldSpec): string[] {
  if (field.choices) return field.choices.map((c) => c.value);
  return (field.options ?? []).map((o) => (Array.isArray(o) ? o[0] : (o as string))).filter(Boolean);
}
