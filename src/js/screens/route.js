// What POST /v1/route decided, drawn as one line a reader can take in.

import { h, usd } from "../dom.js";
import * as pane from "../response.js";

export function routeResult(body) {
  if (!body || !body.tier) return;
  const confidence = typeof body.confidence === "number" ? ` at ${(body.confidence * 100).toFixed(1)}% confidence` : "";
  pane.extra(
    h("p", {},
      h("strong", { text: `Tier: ${body.tier}` }),
      ` — chosen by ${body.method}${confidence}`,
      body.classifier ? `, from ${body.classifier}` : "",
      `. Classifying cost ${usd(body.usd_cost) || "$0"}.`),
    h("p", {}, "Candidates, in order: ", h("code", { text: (body.candidates || []).join("  →  ") || "(none)" })),
    body.thinking ? h("p", { class: "note", text: `The tier asks for thinking level ${body.thinking}.` }) : null,
  );
}
