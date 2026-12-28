// What a call cost and who served it, read from the fields the gateway uses
// on every route that has them. Cache writes get their own chip because they
// are the counterintuitive part: writing to a prompt cache bills above the
// input rate.

import { usd } from "@/lib/format";
import { kindLabel } from "@/lib/builtin-tools";
import { unfinished } from "@/lib/request-record";
import type { ResponseHeaders } from "@/lib/http";

export type ChipTone = "default" | "cost" | "ok" | "warn" | "muted";

export interface Chip {
  text: string;
  tone: ChipTone;
  title?: string;
}

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export function chipsFor(body: unknown, headers: Partial<ResponseHeaders> = {}): Chip[] {
  const out: Chip[] = [];
  const add = (text: string, tone: ChipTone = "default", title?: string) => out.push({ text, tone, title });
  const b: Loose = body && typeof body === "object" ? (body as Loose) : {};
  const outcome: Loose = b.ai_api_unified || {};
  const engine = b.engine || outcome.engine;
  const model = outcome.model || b.model; // OpenAI's model field already names the engine
  if (engine || model) add([engine, model].filter(Boolean).join(" · "), "default", "engine and model that answered");
  if (b.served_by_fallback || outcome.served_by_fallback)
    add("served by fallback", "warn", "the requested model could not serve this; a model from the chain did");
  const at = (name: string) => b[name] ?? outcome[name];
  if (at("route_tier")) {
    const sure = at("route_confidence");
    add(
      `tier ${at("route_tier")} (${at("route_method") || "?"}${typeof sure === "number" ? `, ${Math.round(sure * 100)}%` : ""})`,
      "default",
      "difficulty routing: the tier, how it was chosen, and the classifier's confidence",
    );
  }
  if (at("model_pin")) add(`pinned ${at("model_pin")}`, "default", "model_pin: the router was not asked");
  if (b.cache_hit) add(`cache hit, saved ${usd(b.usd_saved)}`, "ok", "answered from the response cache");
  const cost = b.usd_cost ?? outcome.usd_cost ?? headers.cost;
  const toolUses: [string, number][] =
    b.builtin_tool_uses && typeof b.builtin_tool_uses === "object" ? Object.entries(b.builtin_tool_uses) : [];
  const failed = Boolean(b.error);
  const reported = "usd_cost" in b || "usd_cost" in outcome;
  if (cost !== undefined && cost !== null) add(usd(cost), "cost", "usd_cost: the answering call, any built-in tool fee included");
  else if (reported && !failed && !unfinished(b))
    add(
      "cost unknown",
      "warn",
      toolUses.length
        ? "usd_cost is null: the model or a built-in tool here has no price. The provider may still bill it"
        : "usd_cost is null: the model has no price on record, or the provider reported nothing to price. It is not free",
    );
  if (toolUses.length)
    add(
      toolUses.map(([kind, n]) => `${kindLabel(kind)} ×${n}`).join(", "),
      "default",
      "builtin_tool_uses: how often each built-in tool ran",
    );
  if (b.builtin_tool_usd !== undefined && b.builtin_tool_usd !== null && toolUses.length)
    add(`tools ${usd(b.builtin_tool_usd)}`, "cost", "builtin_tool_usd: the tools' fee, already inside the cost");
  const total = at("usd_total");
  if (failed && total !== undefined && total !== null)
    add(
      Number(total) ? `failed, cost ${usd(total)}` : "failed, no charge",
      Number(total) ? "warn" : "muted",
      "usd_total: what the provider charged for the calls before the failure",
    );
  else if (failed && at("unpriced_calls") > 0) add("failed, cost unknown", "warn", "a billed call has no price on record");
  else if (total !== undefined && total !== null && Number(total) !== Number(cost))
    add(`total ${usd(total)}`, "cost", "usd_total: every call the request made");
  // A failure wasted all it cost, which its own chip already says.
  if (!failed && Number(at("usd_wasted")) > 0)
    add(`${usd(at("usd_wasted"))} wasted`, "warn", "usd_wasted: billed for answers the request did not return, part of the total");
  if (Number(at("usd_classifier")) > 0)
    add(`classifier ${usd(at("usd_classifier"))}`, "cost", "usd_classifier: what the router's own calls cost, part of the total");
  if (at("estimated_calls") > 0)
    add("cost estimated", "warn", "estimated_calls: the provider did not report its tokens in full, so the library estimated them");
  const usage: Loose | undefined = b.usage;
  if (usage) {
    const tokens = usage.total_tokens || (usage.input_tokens || 0) + (usage.output_tokens || 0);
    if (tokens) add(`${tokens} tokens`);
    // Anthropic's 5-minute and 1-hour writes; from gateway 2.3.0 also OpenAI's
    // 30-minute and 12-hour ones, which input_tokens already counts.
    const writes =
      (usage.cache_write_5m_tokens || 0) +
      (usage.cache_write_1h_tokens || 0) +
      (usage.cache_write_30m_tokens || 0) +
      (usage.cache_write_12h_tokens || 0);
    if (writes) add(`${writes} cache-write`, "warn", "cache writes bill above the input rate");
    if (usage.cached_input_tokens) add(`${usage.cached_input_tokens} cached`, "ok");
    if (usage.reasoning_tokens) add(`${usage.reasoning_tokens} reasoning`, "default", "tokens spent thinking, billed as output");
    if (usage.audio_input_tokens)
      add(
        `${usage.audio_input_tokens} audio in${usage.cached_audio_input_tokens ? `, ${usage.cached_audio_input_tokens} cached` : ""}`,
        "default",
        "audio_input_tokens: priced at the model's audio rate",
      );
  }
  const level = at("thinking");
  const resolved = at("thinking_resolution") as Loose | null | undefined;
  if (resolved && resolved.exact === false)
    add(
      `thinking ${resolved.requested} → ${resolved.applied ?? "none"}`,
      "warn",
      `asked for ${resolved.requested}, ran with ${resolved.applied ?? "no thinking control"}${resolved.reason ? `: ${String(resolved.reason).replaceAll("_", " ")}` : ""}`,
    );
  else if (typeof level === "string") add(`thinking ${level}`);
  if (b.finish_reason && b.finish_reason !== "complete") add(`finish ${b.finish_reason}`, "warn");
  if (b.temperature && typeof b.temperature === "object") {
    const t = b.temperature as Loose;
    add(
      t.applied === null ? `temperature dropped (${t.reason || "engine default"})` : `temperature ${t.applied}`,
      t.applied === null ? "warn" : "default",
    );
  }
  if (Array.isArray(b.guardrail_flags) && b.guardrail_flags.length) add(`guardrail flagged: ${b.guardrail_flags.join(", ")}`, "warn");
  if (b.run_grant) add(`run spent ${usd(b.run_grant.spent_usd)} of ${usd(b.run_grant.spend_limit_usd)}`, "warn");
  if (headers.remaining !== null && headers.remaining !== undefined)
    add(`rate ${headers.remaining}/${headers.limit} left`, "muted", "X-RateLimit-Remaining");
  if (headers.retryAfter) add(`retry after ${headers.retryAfter}s`, "warn");
  return out;
}
