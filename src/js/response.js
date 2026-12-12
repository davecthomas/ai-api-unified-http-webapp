// The response pane: a status line, a row of chips that says what a call
// cost and who answered it, the raw body, and the media area.

import { h, kb, pretty, usd } from "./dom.js";

export const els = {
  status: document.getElementById("status"),
  chips: document.getElementById("chips"),
  out: document.getElementById("out"),
  extra: document.getElementById("extra"),
  phases: document.getElementById("phases"),
  generate: document.getElementById("phase-generate"),
  generateBar: document.getElementById("generate-bar"),
  generateDetail: document.getElementById("generate-detail"),
  transfer: document.getElementById("phase-transfer"),
  transferBar: document.getElementById("transfer-bar"),
  transferDetail: document.getElementById("transfer-detail"),
  preview: document.getElementById("preview"),
};

export function cssClass(status) {
  if (status >= 200 && status < 300) return "ok";
  if (status >= 400 && status < 500) return "warn";
  return "err";
}

export function write(kind, heading, body) {
  els.status.className = kind;
  els.status.textContent = heading;
  if (body !== undefined) els.out.textContent = typeof body === "string" ? body : pretty(body);
}

export function status(kind, heading) {
  els.status.className = kind;
  els.status.textContent = heading;
}

export function out(text) {
  els.out.textContent = text;
}

export function reset() {
  els.chips.replaceChildren();
  els.extra.replaceChildren();
  els.extra.hidden = true;
  els.phases.hidden = true;
  els.generate.hidden = true;
  els.transfer.hidden = true;
  els.generate.classList.remove("estimated");
  els.generateBar.value = 0;
  els.transferBar.value = 0;
  els.generateDetail.textContent = "";
  els.transferDetail.textContent = "";
  els.preview.hidden = true;
  els.preview.replaceChildren();
}

// A panel above the raw JSON for screens that render something richer than
// the body: a transcript, a ranking, a comparison table.
export function extra(...nodes) {
  els.extra.hidden = false;
  els.extra.replaceChildren(...nodes.flat().filter((n) => n !== null && n !== undefined && n !== false));
  return els.extra;
}

function chip(text, kind = "", title = "") {
  return h("span", { class: `chip ${kind}`.trim(), text, title: title || undefined });
}

// What a call cost and who served it, read from the fields the gateway uses
// on every route that has them. Cache writes get their own chip because they
// are the counterintuitive part: writing to a prompt cache bills above the
// input rate.
export function chips(body, headers = {}) {
  const nodes = [];
  const b = body && typeof body === "object" ? body : {};
  const outcome = b.ai_api_unified || {};
  const engine = b.engine || outcome.engine;
  const model = outcome.model || b.model; // OpenAI's model field already names the engine
  if (engine || model) {
    nodes.push(chip([engine, model].filter(Boolean).join(" · "), "", "engine and model that answered"));
  }
  if (b.served_by_fallback || outcome.served_by_fallback) {
    nodes.push(chip("served by fallback", "warn-chip", "the requested model could not serve this; a model from the chain did"));
  }
  if (b.route_tier || outcome.route_tier) {
    nodes.push(chip(`tier ${b.route_tier || outcome.route_tier} (${b.route_method || outcome.route_method || "?"})`, "", "difficulty routing"));
  }
  if (b.cache_hit) nodes.push(chip(`cache hit, saved ${usd(b.usd_saved)}`, "ok-chip", "answered from the response cache"));
  const cost = b.usd_cost ?? outcome.usd_cost ?? headers.cost;
  if (cost !== undefined && cost !== null) nodes.push(chip(usd(cost), "cost", "usd_cost: the answering call"));
  else if ("usd_cost" in b) nodes.push(chip("unpriced", "warn-chip", "usd_cost is null: the model has no rates in the registry"));
  const total = b.usd_total ?? outcome.usd_total;
  if (total !== undefined && total !== null && String(total) !== String(cost)) {
    nodes.push(chip(`total ${usd(total)}`, "cost", "usd_total: every call the request made"));
  }
  const usage = b.usage;
  if (usage) {
    const tokens = usage.total_tokens || (usage.input_tokens || 0) + (usage.output_tokens || 0);
    if (tokens) nodes.push(chip(`${tokens} tokens`));
    const writes = (usage.cache_write_5m_tokens || 0) + (usage.cache_write_1h_tokens || 0);
    if (writes) nodes.push(chip(`${writes} cache-write`, "warn-chip"));
    if (usage.cached_input_tokens) nodes.push(chip(`${usage.cached_input_tokens} cached`, "ok-chip"));
    if (usage.reasoning_tokens) nodes.push(chip(`${usage.reasoning_tokens} reasoning`));
  }
  if (b.thinking || outcome.thinking) nodes.push(chip(`thinking ${b.thinking || outcome.thinking}`));
  if (b.finish_reason && b.finish_reason !== "complete") {
    nodes.push(chip(`finish ${b.finish_reason}`, "warn-chip"));
  }
  if (b.temperature && typeof b.temperature === "object") {
    const t = b.temperature;
    nodes.push(chip(
      t.applied === null ? `temperature dropped (${t.reason || "engine default"})` : `temperature ${t.applied}`,
      t.applied === null ? "warn-chip" : "",
    ));
  }
  if (b.guardrail_flags && b.guardrail_flags.length) {
    nodes.push(chip(`guardrail flagged: ${b.guardrail_flags.join(", ")}`, "warn-chip"));
  }
  if (b.run_grant) {
    nodes.push(chip(`run spent ${usd(b.run_grant.spent_usd)} of ${usd(b.run_grant.spend_limit_usd)}`, "warn-chip"));
  }
  if (headers.remaining !== null && headers.remaining !== undefined) {
    nodes.push(chip(`rate ${headers.remaining}/${headers.limit} left`, "muted-chip", "X-RateLimit-Remaining"));
  }
  if (headers.retryAfter) nodes.push(chip(`retry after ${headers.retryAfter}s`, "warn-chip"));
  els.chips.replaceChildren(...nodes);
}

// One sentence on the failures a reader most often needs explained.
export function explain(status, text) {
  if (status === 401) return "\n\nThe credential was missing, wrong, expired, or revoked. Check the key field above.";
  if (status === 403 && text.includes("admin")) return "\n\nThis route needs an admin key (HTTP_ADMIN_KEYS), not a client key.";
  if (status === 403) return "\n\nThe credential is valid but does not open this route: a user token without the capability, or a grant key off the turn route.";
  if (status === 400 && text.includes("invalid_tags")) return "\n\nThe gateway refused a tag. Fix it under Acting as.";
  if (status === 400 && text.includes("treaming")) {
    return "\n\nEither these fields cannot be applied to a stream, or PII redaction is on in the gateway's middleware: the library refuses to stream while redaction is on.";
  }
  if (status === 503 && /redis|rollup|grant|profile|secret/i.test(text)) {
    return "\n\nThis feature needs HTTP_REDIS_URL (and, for profiles, HTTP_SECRET_BACKEND) on the gateway.";
  }
  if (status === 429) return "\n\nRate limited. Retry-After says when to try again.";
  if (/needs a model/i.test(text)) {
    return "\n\nThis engine has no default model: name one (for azure-openai, the deployment's name). From library 4.12.0 the gateway answers this with a 400.";
  }
  return "";
}

// --- Generated media --------------------------------------------------------
//
// Progress means two different things here and they are measured two
// different ways, which is why there are two bars. While a video generates
// there are no bytes, so the service publishes a figure and says whether it
// measured it. While an artifact downloads, Content-Length plus the bytes read
// is the whole answer.

export function showPhase(phase) {
  els.phases.hidden = false;
  phase.hidden = false;
}

export function trackTransfer(label) {
  showPhase(els.transfer);
  return (received, total) => {
    els.transferBar.value = total ? (received / total) * 100 : 0;
    els.transferBar.max = 100;
    els.transferDetail.textContent = total
      ? `${label}${kb(received)} of ${kb(total)}`
      : `${label}${kb(received)}`;
  };
}

export function preview(blob, mime, caption) {
  const url = URL.createObjectURL(blob);
  let node;
  if (mime.startsWith("video/")) node = h("video", { src: url, controls: true });
  else if (mime.startsWith("audio/")) node = h("audio", { src: url, controls: true });
  else node = h("img", { src: url, alt: caption });
  els.preview.hidden = false;
  els.preview.append(h("figure", {}, node, h("figcaption", { text: caption })));
  return node;
}
