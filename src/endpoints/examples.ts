// Ready-made values for the forms. Some fields have valid values the gateway
// does not publish (image sizes, video models, embedding models), so these get
// described choices. Long fields nobody should have to write from a blank box
// (schemas, tools, routers, prompts) get starting points.
//
// The model and size lists follow the library the gateway pins (4.13.0). A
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

export const ROUTERS: Template[] = [
  {
    label: "Two tiers",
    description: "Cheap model for easy prompts, strong model for hard ones",
    value: json({
      tiers: [
        { name: "easy", engine: "claude", model: "claude-haiku-5-5" },
        { name: "hard", engine: "claude", model: "claude-opus-5-5" },
      ],
    }),
  },
  {
    label: "Three tiers, mixed vendors",
    description: "Gemini Flash, then Sonnet, then Opus",
    value: json({
      tiers: [
        { name: "easy", engine: "google-gemini", model: "gemini-3.8-flash" },
        { name: "medium", engine: "claude", model: "claude-sonnet-5-5" },
        { name: "hard", engine: "claude", model: "claude-opus-5-5" },
      ],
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
];

// --- images and video ---------------------------------------------------------

export const IMAGE_MODELS: Choice[] = [
  {
    value: "imagen-4.0-ultra-generate-001",
    label: "Imagen 4 Ultra",
    description: "Highest fidelity; this deployment's default",
    badges: ["default"],
  },
  { value: "gemini-nano-banana-2.1", label: "Nano Banana 2.1", description: "Gemini image model: fast, follows edits well" },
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

export const VIDEO_ENGINES: Choice[] = [
  { value: "google-gemini", label: "Google Veo", description: "Veo 3.1 with native audio; this deployment's default", badges: ["default"] },
  { value: "openai", label: "OpenAI Sora", description: "Sora 2: 4, 8, or 12 seconds" },
  { value: "bedrock", label: "Amazon Nova Reel", description: "6 to 120 seconds in 6-second steps, 720p at 24 fps" },
];

export const VIDEO_MODELS: Choice[] = [
  {
    value: "veo-3.1-generate-preview",
    label: "Veo 3.1",
    description: "Best quality, with audio",
    group: "Google Veo",
    fills: { engine: "google-gemini" },
  },
  {
    value: "veo-3.1-fast-generate-preview",
    label: "Veo 3.1 Fast",
    description: "Quicker and cheaper, with audio",
    group: "Google Veo",
    fills: { engine: "google-gemini" },
  },
  {
    value: "veo-3.1-lite-generate-preview",
    label: "Veo 3.1 Lite",
    description: "Cheapest; this deployment's default",
    badges: ["default"],
    group: "Google Veo",
    fills: { engine: "google-gemini" },
  },
  { value: "sora-2", label: "Sora 2", description: "Fast, good for drafts", group: "OpenAI Sora", fills: { engine: "openai" } },
  { value: "sora-2-pro", label: "Sora 2 Pro", description: "Higher fidelity, slower", group: "OpenAI Sora", fills: { engine: "openai" } },
  {
    value: "amazon.nova-reel-v1:1",
    label: "Nova Reel",
    description: "Long clips in 6-second steps",
    group: "Amazon",
    fills: { engine: "bedrock" },
  },
];

export const VIDEO_DURATIONS: Choice[] = [
  { value: "4", label: "4 s" },
  { value: "6", label: "6 s" },
  { value: "8", label: "8 s" },
  { value: "12", label: "12 s", description: "Sora only" },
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
  { value: "speech", label: "Speech", description: "Text to speech and transcription" },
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
