// Ready-made values for the forms. Some fields have valid values the gateway
// does not publish (image sizes, video models, embedding models), so these get
// described choices. Long fields nobody should have to write from a blank box
// (schemas, tools, routers, prompts) get starting points.
//
// The model and size lists follow the library the gateway pins (4.32.1). A
// picker built from one still takes a typed value it does not list.

import type { Choice, Option, Template } from "./types";

const json = (value: unknown) => JSON.stringify(value, null, 2);
const isoDay = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

// --- text ---------------------------------------------------------------------

export const SYSTEM_PROMPTS: Option[] = [
  ["Answer in one short sentence.", "One sentence"],
  ["You are a friendly pirate. Stay in character.", "Pirate"],
  ["Reply in French, whatever language the question is in.", "Reply in French"],
  ["You are a senior engineer. Be precise and cite trade-offs.", "Senior engineer"],
  ["Explain it to a curious ten-year-old.", "For a 10-year-old"],
];

export const TEXT_PROMPTS: Template[] = [
  { label: "Primary colors", value: "Name three primary colors." },
  { label: "Haiku", value: "Write a haiku about a server room at 3 a.m." },
  { label: "Explain", value: "Explain what a vector database is in three sentences." },
  {
    label: "Reason",
    value: "A bat and a ball cost $1.10 together. The bat costs $1.00 more than the ball. How much is the ball? Show your steps.",
  },
  { label: "Summarize", value: "Summarize the plot of Romeo and Juliet in two sentences for a busy executive." },
];

export const TOKEN_LIMITS: Option[] = [
  ["256", "256"],
  ["1024", "1K"],
  ["4096", "4K"],
  ["16384", "16K"],
];

export const TIMEOUTS: Option[] = [
  ["0.5", "0.5 s (fail fast)"],
  ["10", "10 s"],
  ["30", "30 s"],
  ["120", "2 min"],
];

/** Thinking levels; an optional picker adds "Default" for sending nothing. */
export const THINKING_CHOICES: Choice[] = [
  { value: "off", label: "Off", description: "No reasoning tokens: fastest and cheapest" },
  { value: "minimal", label: "Minimal", description: "A glance before answering" },
  { value: "low", label: "Low", description: "Brief reasoning" },
  { value: "medium", label: "Medium", description: "Balanced reasoning" },
  { value: "high", label: "High", description: "Thorough reasoning; slower and costlier" },
  { value: "max", label: "Max", description: "As much as the model allows" },
];

export const RETRY_CHOICES: Choice[] = [
  { value: "default", label: "Retry", description: "The SDK retries a failed call before giving up" },
  { value: "none", label: "One attempt", description: "A timeout surfaces at once and reaches the fallback chain" },
];

export const CACHE_CHOICES: Choice[] = [
  { value: "", label: "Off", description: "Nothing cached; every call pays for the whole prefix" },
  {
    value: "default",
    label: "5-minute cache",
    description: "The provider caches the system prompt and tools briefly as a reusable prefix",
  },
  { value: "extended", label: "1-hour cache", description: "The same prefix kept longer; writing it costs more" },
];

export const RESPONSE_CACHE: Choice[] = [
  { value: "on", label: "On" },
  { value: "off", label: "Off" },
  { value: "bypass", label: "Bypass" },
];

// The tier names most routers use. A deployment names its own.
export const TIER_NAMES: Option[] = ["easy", "medium", "hard"];

export const PROVIDER_OPTIONS: Template[] = [
  { label: "Stop sequence", description: "OpenAI's name for it; Claude takes stop_sequences", value: json({ stop: ["END"] }) },
  { label: "Claude stop", description: "Claude's name for a stop sequence", value: json({ stop_sequences: ["END"] }) },
  { label: "Top P", description: "Sample from the likeliest words that add up to this share", value: json({ top_p: 0.5 }) },
  { label: "Seed", description: "The same seed and prompt give a similar answer, where the engine takes one", value: json({ seed: 7 }) },
  { label: "Terse", description: "OpenAI's verbosity setting", value: json({ verbosity: "low" }) },
];

export const SCHEMAS: Template[] = [
  {
    label: "Person",
    fills: { prompt: "Extract the person: Jane Doe, age 34." },
    description: "A name and an age from free text",
    value: json({ type: "object", properties: { name: { type: "string" }, age: { type: "integer" } }, required: ["name", "age"] }),
  },
  {
    label: "Sentiment",
    fills: { prompt: "Classify: The update broke my workflow, but support fixed it within the hour." },
    description: "One label from a fixed set, with a confidence",
    value: json({
      type: "object",
      properties: { sentiment: { type: "string", enum: ["positive", "neutral", "negative"] }, confidence: { type: "number" } },
      required: ["sentiment", "confidence"],
    }),
  },
  {
    label: "Contact card",
    fills: { prompt: "Best,\nPriya Raman\nHead of Data, Northwind Labs\npriya@northwind.example | +1 415 555 0134" },
    description: "Name, email, phone, and company out of a signature block",
    value: json({
      type: "object",
      properties: {
        name: { type: "string" },
        email: { type: "string" },
        phone: { type: "string" },
        company: { type: "string" },
      },
      required: ["name"],
    }),
  },
  {
    label: "Invoice lines",
    fills: { prompt: "2 x USB-C cable at $9.50, 1 x 27-inch monitor at $329, 3 x notebook at $4.25" },
    description: "An array of objects: item, quantity, unit price",
    value: json({
      type: "object",
      properties: {
        lines: {
          type: "array",
          items: {
            type: "object",
            properties: { item: { type: "string" }, quantity: { type: "integer" }, unit_price: { type: "number" } },
            required: ["item", "quantity", "unit_price"],
          },
        },
        total: { type: "number" },
      },
      required: ["lines", "total"],
    }),
  },
];

// Engines that read input_type tell a stored document from a search query.
export const INPUT_TYPES: Choice[] = [
  { value: "query", label: "Query", description: "Text someone searches with" },
  { value: "document", label: "Document", description: "Text you store and search over" },
];

export const EMBEDDING_MODELS: Choice[] = [
  {
    value: "gemini-embedding-001",
    label: "gemini-embedding-001",
    description: "Google's default text embedding",
    group: "Google Gemini",
    fills: { engine: "google-gemini" },
  },
  {
    value: "gemini-embedding-2",
    label: "gemini-embedding-2",
    description: "Multimodal: text, images, video, audio",
    group: "Google Gemini",
    fills: { engine: "google-gemini" },
  },
  {
    value: "text-embedding-3-small",
    label: "text-embedding-3-small",
    description: "Cheap and fast, 1,536 dimensions",
    group: "OpenAI",
    fills: { engine: "openai" },
  },
  {
    value: "text-embedding-3-large",
    label: "text-embedding-3-large",
    description: "Most accurate OpenAI model, 3,072 dimensions",
    group: "OpenAI",
    fills: { engine: "openai" },
  },
  { value: "voyage-4", label: "voyage-4", description: "General purpose, retrieval-tuned", group: "Voyage", fills: { engine: "voyage" } },
  {
    value: "voyage-4-large",
    label: "voyage-4-large",
    description: "Highest retrieval quality",
    group: "Voyage",
    fills: { engine: "voyage" },
  },
  { value: "voyage-4-lite", label: "voyage-4-lite", description: "Lowest latency and cost", group: "Voyage", fills: { engine: "voyage" } },
  {
    value: "voyage-3.5",
    label: "voyage-3.5",
    description: "Previous generation, general purpose",
    group: "Voyage",
    fills: { engine: "voyage" },
  },
  {
    value: "voyage-3",
    label: "voyage-3",
    description: "The adapter's default",
    badges: ["default"],
    group: "Voyage",
    fills: { engine: "voyage" },
  },
  { value: "voyage-code-3", label: "voyage-code-3", description: "Tuned for source code", group: "Voyage", fills: { engine: "voyage" } },
  {
    value: "voyage-finance-2",
    label: "voyage-finance-2",
    description: "Tuned for finance text",
    group: "Voyage",
    fills: { engine: "voyage" },
  },
  { value: "voyage-law-2", label: "voyage-law-2", description: "Tuned for legal text", group: "Voyage", fills: { engine: "voyage" } },
];

export const EMBEDDING_INPUTS: Template[] = [
  { label: "Pets", value: "the cat sat on the mat\na feline rested on a rug\nthe stock market fell sharply" },
  {
    label: "Support tickets",
    value: "I can't log in after resetting my password\nThe login page rejects my new password\nHow do I export my invoices to CSV?",
  },
  { label: "Languages", value: "good morning\nbuenos días\nbonjour\nthe weather is cold" },
];

const tier = (name: string, description: string, ...candidates: [engine: string, model: string][]) => ({
  name,
  description,
  candidates: candidates.map(([engine, model]) => ({ engine, model })),
});
const ROUTER_CLASSIFIER = {
  engine: "google-gemini-decisions",
  model: "gemini-decision-1",
  fallbacks: [{ engine: "claude", model: "claude-haiku-5-5" }],
};

export const ROUTERS: Template[] = [
  {
    label: "Two tiers",
    description: "Cheap model for easy prompts, strong model for hard ones",
    value: json({
      tiers: [
        tier("easy", "A one-line answer, a lookup, or a small edit to one place.", ["claude", "claude-haiku-5-5"]),
        tier("hard", "Multi-step reasoning, design across modules, or long careful work.", ["claude", "claude-opus-5-6"]),
      ],
      default_tier: "easy",
      classifier: ROUTER_CLASSIFIER,
    }),
  },
  {
    label: "Three tiers, mixed vendors",
    description: "Gemini Flash, then Sonnet, then Opus with a GPT to fall back on",
    value: json({
      tiers: [
        tier("easy", "A one-line answer or a lookup.", ["google-gemini", "gemini-3.8-flash"]),
        tier("medium", "One self-contained task that takes a few steps.", ["claude", "claude-sonnet-5-6"]),
        tier("hard", "Multi-step reasoning or long careful work.", ["claude", "claude-opus-5-6"], ["openai", "gpt-6.2-sol"]),
      ],
      default_tier: "medium",
      classifier: ROUTER_CLASSIFIER,
    }),
  },
];

export const ROUTE_PROMPTS: Template[] = [
  { label: "Easy", value: "What is the capital of France?" },
  { label: "Medium", value: "Write a SQL query that returns each customer's three most recent orders." },
  {
    label: "Hard",
    value: "Prove that there are infinitely many primes of the form 4k + 3, then explain the proof's key idea in plain words.",
  },
];

// --- batches ------------------------------------------------------------------

export const BATCHES: Template[] = [
  {
    label: "Sentiment, 2 rows",
    value: json([
      { custom_id: "row-1", prompt: "Classify as positive or negative: great." },
      { custom_id: "row-2", prompt: "Classify as positive or negative: awful." },
    ]),
  },
  {
    label: "Translate, 3 rows",
    value: json([
      { custom_id: "fr", prompt: "Translate to French: Where is the train station?" },
      { custom_id: "de", prompt: "Translate to German: Where is the train station?" },
      { custom_id: "ja", prompt: "Translate to Japanese: Where is the train station?" },
    ]),
  },
  {
    label: "With a system prompt",
    value: json([
      { custom_id: "a", system_prompt: "Answer in one word.", prompt: "Largest planet?" },
      { custom_id: "b", system_prompt: "Answer in one word.", prompt: "Smallest planet?", max_response_tokens: 20 },
    ]),
  },
  {
    label: "Thinking per row",
    description: "Each row may set its own thinking level",
    value: json([
      { custom_id: "quick", thinking: "off", prompt: "What is 17 + 25?" },
      { custom_id: "careful", thinking: "high", prompt: "How many primes are there below 200? Show the count only." },
    ]),
  },
];

// --- images and video ---------------------------------------------------------

export const IMAGE_MODELS: Choice[] = [
  {
    value: "gemini-nano-banana-3",
    label: "Nano Banana 3",
    description: "Google's newest image model; this deployment's default",
    badges: ["default"],
  },
  { value: "gemini-nano-banana-2.1", label: "Nano Banana 2.1", description: "Fast, follows edits well" },
  { value: "gemini-3-pro-image", label: "Nano Banana Pro", description: "Gemini 3 Pro image: best text in images, slower" },
  { value: "gemini-3.1-flash-lite-image", label: "Nano Banana 2 Lite", description: "Cheapest and quickest drafts" },
];

// Width and height as a person thinks of them. Gemini reads the ratio from
// the pair; OpenAI takes only the first three.
export const IMAGE_SIZES: Choice[] = [
  { value: "1024x1024", label: "Square", description: "1:1 · 1024×1024. Avatars, product shots", fills: { width: "1024", height: "1024" } },
  { value: "1536x1024", label: "Landscape", description: "4:3 · 1536×1024. Scenes, slides", fills: { width: "1536", height: "1024" } },
  { value: "1024x1536", label: "Portrait", description: "3:4 · 1024×1536. People, posters", fills: { width: "1024", height: "1536" } },
  {
    value: "1792x1024",
    label: "Widescreen",
    description: "16:9 · 1792×1024. Banners, video stills. Not on OpenAI",
    fills: { width: "1792", height: "1024" },
  },
  {
    value: "1024x1792",
    label: "Tall",
    description: "9:16 · 1024×1792. Phone wallpapers, stories. Not on OpenAI",
    fills: { width: "1024", height: "1792" },
  },
];

export const IMAGE_QUALITY: Choice[] = [
  { value: "low", label: "Low", description: "Fastest and cheapest, for drafts" },
  { value: "medium", label: "Medium", description: "Balanced detail and cost" },
  { value: "high", label: "High", description: "Most detail; slowest and costs most" },
  { value: "auto", label: "Auto", description: "The provider decides from the prompt" },
];

export const IMAGE_PROMPTS: Template[] = [
  { label: "Bicycle", value: "A red bicycle against a white wall." },
  {
    label: "Product shot",
    value: "A matte black coffee grinder on a marble counter, soft morning window light, shallow depth of field, studio product photo.",
  },
  { label: "Watercolor", value: "A watercolor of a lighthouse on a rocky coast at dusk, loose brushstrokes, muted blues and warm orange." },
  {
    label: "Isometric",
    value: "An isometric 3D illustration of a tiny server room with glowing racks, pastel colors, clean vector style.",
  },
  { label: "Logo", value: "A minimalist flat logo of a fox made of geometric triangles, orange on white, no text." },
];

// OpenAI shut down Sora on 2026-09-24, and Amazon retired Nova Reel on
// 2026-09-30. Google took the Veo models off the Gemini API on 2026-10-22.
// Veo still runs on Vertex AI, which the gateway's shipped config does not use.
export const VIDEO_ENGINES: Choice[] = [
  {
    value: "google-gemini",
    label: "Google Gemini",
    description: "Omni: 3 to 15 seconds with sound. Veo needs a gateway on Vertex AI",
    badges: ["default"],
  },
];

export const ASPECTS: Choice[] = ["1:1", "3:4", "4:3", "9:16", "16:9"].map((value) => ({ value, label: value }));

export const PEOPLE: Choice[] = [
  { value: "dont_allow", label: "None", description: "No people" },
  { value: "allow_adult", label: "Adults", description: "Adults only" },
  { value: "allow_all", label: "Anyone", description: "Anyone; images only" },
];

export const YES_NO: Choice[] = [
  { value: "true", label: "Yes" },
  { value: "false", label: "No" },
];

export const VIDEO_DURATIONS: Choice[] = [
  { value: "4", label: "4 s" },
  { value: "6", label: "6 s" },
  { value: "8", label: "8 s", description: "Veo's longest" },
  { value: "12", label: "12 s" },
  { value: "15", label: "15 s", description: "Gemini Omni's longest" },
];

export const ASPECT_RATIOS: Choice[] = [
  { value: "16:9", label: "16:9 landscape" },
  { value: "9:16", label: "9:16 portrait" },
];

export const RESOLUTIONS: Choice[] = [
  { value: "720p", label: "720p" },
  { value: "1080p", label: "1080p" },
];

export const VIDEO_PROMPTS: Template[] = [
  { label: "Sunset", value: "A sunset over calm water." },
  { label: "Drone shot", value: "A slow drone shot rising over a misty pine forest at sunrise, revealing a mountain lake." },
  { label: "Close-up", value: "Close-up of espresso pouring into a white cup in slow motion, steam curling, warm cafe light." },
  {
    label: "City at night",
    value: "A tracking shot along a rain-soaked neon street at night, reflections in puddles, people with umbrellas.",
  },
];

// --- speech-to-speech ---------------------------------------------------------

export const S2S_MODELS: Choice[] = [
  {
    value: "amazon.nova-2-5-sonic",
    label: "Nova Sonic 2.5",
    description: "Amazon, on Bedrock; this deployment's default",
    badges: ["default"],
  },
  { value: "gpt-realtime-2.1", label: "GPT Realtime 2.1", description: "OpenAI Realtime; also takes pictures" },
  { value: "gpt-realtime-2.1-mini", label: "GPT Realtime 2.1 mini", description: "OpenAI Realtime at about a third of the price" },
];

// --- OpenAI-compatible --------------------------------------------------------

export const CHAT_PROMPTS: Template[] = [
  { label: "Explain", value: "Explain in two sentences what an OpenAI-compatible endpoint lets a team do." },
  { label: "Compare", value: "Compare REST and GraphQL in a short table." },
  { label: "Weather tool", value: "What's the weather in Lisbon right now? Use a tool if you have one." },
  { label: "JSON", value: "List three European capitals with their populations, as JSON." },
];

export const RESPONSE_FORMATS: Template[] = [
  { label: "Any JSON", description: "response_format json_object: valid JSON, any shape", value: json({ type: "json_object" }) },
  {
    label: "Schema: city",
    description: "response_format json_schema: exactly this shape",
    value: json({
      type: "json_schema",
      json_schema: {
        name: "city",
        schema: { type: "object", properties: { city: { type: "string" }, country: { type: "string" } }, required: ["city", "country"] },
      },
    }),
  },
];

export const TEXT_FORMATS: Template[] = [
  { label: "Any JSON", value: json({ type: "json_object" }) },
  {
    label: "Schema: city",
    value: json({
      type: "json_schema",
      name: "city",
      schema: { type: "object", properties: { city: { type: "string" }, country: { type: "string" } }, required: ["city", "country"] },
    }),
  },
];

const weatherParams = { type: "object", properties: { city: { type: "string" } }, required: ["city"] };
const ticketParams = { type: "object", properties: { ticket_id: { type: "string" } }, required: ["ticket_id"] };

export const CHAT_TOOLS: Template[] = [
  {
    label: "Weather",
    value: json([
      { type: "function", function: { name: "get_weather", description: "Current weather for a city", parameters: weatherParams } },
    ]),
  },
  {
    label: "Weather + tickets",
    value: json([
      { type: "function", function: { name: "get_weather", description: "Current weather for a city", parameters: weatherParams } },
      { type: "function", function: { name: "lookup_ticket", description: "A support ticket's status", parameters: ticketParams } },
    ]),
  },
];

export const RESPONSES_TOOLS: Template[] = [
  {
    label: "Weather",
    value: json([{ type: "function", name: "get_weather", description: "Current weather for a city", parameters: weatherParams }]),
  },
  {
    label: "Weather + tickets",
    value: json([
      { type: "function", name: "get_weather", description: "Current weather for a city", parameters: weatherParams },
      { type: "function", name: "lookup_ticket", description: "A support ticket's status", parameters: ticketParams },
    ]),
  },
];

export const TOOL_CHOICES: Choice[] = [
  { value: "auto", label: "Auto", description: "The model decides" },
  { value: "none", label: "None", description: "Never call a tool" },
  { value: "required", label: "Required", description: "Must call one" },
];

/** The embedding models an engine's library adapter knows, for one engine. */
export function embeddingModelsFor(engine: string): Choice[] {
  return EMBEDDING_MODELS.filter((m) => m.fills?.engine === engine).map(({ group: _group, fills: _fills, ...m }) => m);
}

export const OPENAI_EMBED_MODELS: Choice[] = [
  { value: "google-gemini", label: "google-gemini", description: "The engine's default embedding model" },
  { value: "openai", label: "openai", description: "The engine's default embedding model" },
  { value: "voyage", label: "voyage", description: "The engine's default embedding model" },
  ...EMBEDDING_MODELS.map((m) => ({ ...m, value: `${m.fills?.engine}:${m.value}`, badges: [], fills: undefined })),
];

// --- spend and access ---------------------------------------------------------

export const PERIODS: Choice[] = [
  { value: "today", label: "Today", fills: { from: isoDay(), to: isoDay() } },
  { value: "7d", label: "Last 7 days", fills: { from: isoDay(-6), to: isoDay() } },
  { value: "30d", label: "Last 30 days", fills: { from: isoDay(-29), to: isoDay() } },
  { value: "month", label: "This month", fills: { from: `${isoDay().slice(0, 8)}01`, to: isoDay() } },
];

export const GROUP_BY: Choice[] = [
  { value: "project", label: "Project" },
  { value: "team", label: "Team" },
  { value: "user", label: "User" },
  { value: "key", label: "API key" },
  { value: "model", label: "Model" },
];

export const SPEND_LIMITS: Option[] = [
  ["0.01", "$0.01"],
  ["0.05", "$0.05"],
  ["0.25", "$0.25"],
  ["1.00", "$1"],
  ["10.00", "$10"],
];

export const TTLS: Option[] = [
  ["300", "5 min"],
  ["900", "15 min"],
  ["3600", "1 hour"],
  ["86400", "1 day"],
];

export const TOKEN_TTLS: Option[] = [
  ["60", "1 min"],
  ["300", "5 min"],
  ["900", "15 min"],
  ["3600", "1 hour"],
];

export const CAPABILITIES: Choice[] = [
  { value: "completions", label: "Completions", description: "Completions, structured output, conversations, token counts, OpenAI chat" },
  { value: "embeddings", label: "Embeddings", description: "Both embeddings routes" },
  { value: "images", label: "Images", description: "Image generation" },
  { value: "videos", label: "Videos", description: "Video jobs" },
  { value: "speech", label: "Speech", description: "Text to speech, dialogues, and transcription" },
  { value: "classification", label: "Classification", description: "The three classify routes" },
  { value: "speech_to_speech", label: "Speech to speech", description: "Live voice sessions" },
];

export const PROFILES: Template[] = [
  {
    label: "Haiku only",
    description: "Pin the user to the cheapest Claude model",
    value: json({ providers: { anthropic: { completions: { model: "claude-haiku-5-5" } } } }),
  },
  {
    label: "Gemini Flash",
    description: "Send completions to Gemini Flash",
    value: json({ providers: { "google-gemini": { completions: { model: "gemini-3.8-flash" } } } }),
  },
];

export const CACHE_LIMITS: Option[] = [
  ["10", "10"],
  ["100", "100"],
  ["1000", "1000"],
];

// --- classification -------------------------------------------------------------

export const CLASSIFY_CHOICES: Template[] = [
  {
    label: "Support desk",
    description: "Which team a message belongs to",
    fills: { text: "I was charged twice for my October invoice." },
    value: json([
      { value: "billing", description: "Charges, invoices, refunds, and payment methods." },
      { value: "technical", description: "Something is broken, slow, or shows an error." },
      { value: "sales", description: "Plans, pricing, and buying more." },
    ]),
  },
  {
    label: "Sentiment",
    description: "How a review feels",
    fills: { text: "The update broke my workflow, but support fixed it within the hour." },
    value: json([
      { value: "positive", description: "Pleased overall." },
      { value: "mixed", description: "Good and bad in one." },
      { value: "negative", description: "Unhappy overall." },
    ]),
  },
];

export const CLASSIFY_CONDITIONS: Template[] = [
  {
    label: "Wants a refund",
    value: "The customer is asking for their money back.",
    fills: { text: "The headphones stopped working after two days. How do I return them?" },
  },
  {
    label: "Personal data",
    value: "The text holds a phone number, an email address, or a street address.",
    fills: { text: "Leave the parcel with the neighbor at 14 Elm Road, please." },
  },
  {
    label: "Sarcasm",
    value: "The writer means the opposite of what they say.",
    fills: { text: "Oh wonderful, my flight is delayed again. Best day ever." },
  },
];

export const CLASSIFY_LEVELS: Template[] = [
  {
    label: "Urgency",
    description: "How soon someone must act",
    fills: { text: "ERROR checkout-api: every request failing with 502 for four minutes" },
    value: json([
      { label: "routine", description: "Nobody needs to act." },
      { label: "soon", description: "Look at it today." },
      { label: "now", description: "Customers are affected; wake someone up." },
    ]),
  },
  {
    label: "Spice",
    description: "How hot a dish is",
    fills: { text: "Chicken tikka masala, medium heat." },
    value: json([
      { label: "mild", description: "No heat at all." },
      { label: "warm", description: "A gentle kick." },
      { label: "hot", description: "Clearly spicy." },
      { label: "fiery", description: "Painful for most people." },
    ]),
  },
];

// --- dialogues --------------------------------------------------------------------

const script = (voices: Record<string, string>, ...turns: [speaker: string, text: string, style?: string][]) =>
  json({ turns: turns.map(([speaker, text, style]) => ({ speaker, text, ...(style ? { style } : {}) })), speaker_voices: voices });

export const DIALOGUES: Template[] = [
  {
    label: "Podcast opening",
    value: script(
      { Maya: "Kore", Leo: "Puck" },
      ["Maya", "Welcome back. Today we ask why cats knock things off tables.", "warm, upbeat"],
      ["Leo", "Because the table was asking for it.", "deadpan"],
      ["Maya", "That is one theory."],
    ),
  },
  {
    label: "Support call",
    value: script(
      { Agent: "Achernar", Caller: "Charon" },
      ["Agent", "Thanks for calling. How can I help?", "calm and friendly"],
      ["Caller", "My order says delivered, but there is nothing here.", "a little annoyed"],
      ["Agent", "I am sorry about that. Let me look it up for you.", "reassuring"],
    ),
  },
];
