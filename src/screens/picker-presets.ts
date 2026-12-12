// Starting points only the hand-built screens use: tool templates for the
// conversation and the embedding models grouped by engine for related &
// rank. Knobs every endpoint shares (thinking, retry, cache, tokens) live
// with the shared fields in endpoints/fields.ts and endpoints/examples.ts.

import type { Choice, Template } from "@/endpoints/types";
import { embeddingModelsFor } from "@/endpoints/examples";

const TOOL = (name: string, description: string, properties: Record<string, unknown>, required: string[]) =>
  JSON.stringify([{ name, description, input_schema: { type: "object", properties, required } }], null, 2);

export const TOOL_TEMPLATES: Template[] = [
  {
    label: "Weather",
    description: "get_weather(city): ask about the weather somewhere and type the result back.",
    value: TOOL("get_weather", "Current weather for a city.", { city: { type: "string", description: "A city name, such as Lisbon." } }, [
      "city",
    ]),
  },
  {
    label: "Calculator",
    description: "calculate(expression): ask for arithmetic and answer with the number.",
    value: TOOL(
      "calculate",
      "Evaluate an arithmetic expression.",
      { expression: { type: "string", description: "Such as 12 * (3 + 4)." } },
      ["expression"],
    ),
  },
  {
    label: "Order lookup",
    description: "find_order(order_id): ask where an order is and reply with its status.",
    value: TOOL(
      "find_order",
      "Look up an order's status and delivery date.",
      { order_id: { type: "string", description: "The order number, such as A-1001." } },
      ["order_id"],
    ),
  },
];

/** The embedding models each engine's library adapter knows, from the shared list. */
export const EMBED_MODELS: Record<string, Choice[]> = Object.fromEntries(
  ["google-gemini", "openai", "voyage"].map((engine) => [engine, embeddingModelsFor(engine)]),
);
