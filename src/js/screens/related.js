// Related & rank: what embedding distance measures, by hand.
//
// Type a phrase. A chat model writes five sentences that relate to it to
// different degrees (POST /v1/structured, so the five come back as a list,
// not as prose to parse), the phrase and the five are embedded in one call
// (POST /v1/embeddings), and the page ranks the sentences by cosine
// similarity to the phrase. The sample console's embeddings screen does the
// same with the library directly.

import { h, table, usd, parseJson } from "../dom.js";
import * as form from "../form.js";
import * as http from "../http.js";
import * as pane from "../response.js";
import { EMBED_ENGINES } from "../fields.js";

const PREFIX = "rr";
const COUNT = 5;

const WRITER = {
  type: "object",
  properties: {
    // Exactly five. From gateway 1.45.3 (library 4.11.1) Claude takes these
    // bounds, but as guidance in the field's description rather than a
    // constraint, so the count is checked below and never trusted.
    sentences: { type: "array", items: { type: "string" }, minItems: COUNT, maxItems: COUNT },
  },
  required: ["sentences"],
  additionalProperties: false,
};

const SYSTEM =
  "Write five sentences that relate to the user's phrase to clearly different degrees: " +
  "one close paraphrase, one on the same topic, one loosely related, one sharing only a " +
  "surface word, and one unrelated. Shuffle them so their order gives nothing away.";

function cosine(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function bar(score, min, max) {
  const width = max > min ? ((score - min) / (max - min)) * 100 : 100;
  return h("span", { class: "bar" }, h("span", { style: `width:${Math.max(4, width).toFixed(0)}%` }));
}

export function related(container, { endpoint }) {
  const fields = [
    { name: "phrase", type: "text", value: "dogs like to sniff things" },
    { name: "embedding_engine", type: "engine", options: EMBED_ENGINES, value: "google-gemini" },
    { name: "embedding_model", type: "text", value: "", optional: true, placeholder: "engine default" },
    { name: "writer_engine", type: "engine", options: ["claude", "openai", "google-gemini"], value: "claude", more: true },
    { name: "writer_model", type: "model", engineField: "writer_engine", value: "claude-haiku-5-5", optional: true, more: true },
  ];
  const box = h("div");
  form.renderFields(box, fields, { prefix: PREFIX });
  const go = h("button", { type: "button", text: "Related & rank" });

  async function call(path, body) {
    http.withTags(endpoint, body);
    const started = performance.now();
    const response = await http.send(endpoint, { method: "POST", path, body });
    const parsed = parseJson(await response.text());
    const fake = { id: path === "/v1/structured" ? "structured" : "embeddings", label: `POST ${path}` };
    http.record(fake, { path, status: response.status, body: parsed, ms: Math.round(performance.now() - started), tags: body.tags || null });
    if (!response.ok) throw new Error(`${path} answered ${response.status}: ${(parsed && (parsed.detail || parsed.error)) || ""}`);
    return parsed;
  }

  go.onclick = async () => {
    const v = form.readFields(fields, { prefix: PREFIX });
    if (!v.phrase) return;
    go.disabled = true;
    pane.reset();
    const started = performance.now();
    try {
      pane.write("muted", "1/2 writing five related sentences…", "");
      const writer = { engine: v.writer_engine, prompt: v.phrase, system_prompt: SYSTEM, response_schema: WRITER, thinking: "off" };
      if (v.writer_model) writer.model = v.writer_model;
      const written = await call("/v1/structured", writer);
      const wrote = (written.data && written.data.sentences) || [];
      const sentences = wrote.slice(0, COUNT);
      if (!sentences.length) throw new Error(`the writer gave no sentences (finish ${written.finish_reason})`);
      const miscount = wrote.length === COUNT ? null :
        `The schema asked for exactly ${COUNT} sentences and ${written.engine} wrote ${wrote.length}` +
        (wrote.length > COUNT ? `; the first ${COUNT} are ranked. ` : ". ") +
        "Claude reads minItems and maxItems as guidance, not a constraint, so check counts yourself.";

      pane.write("muted", `2/2 embedding the phrase and ${sentences.length} sentences…`, "");
      const embed = { engine: v.embedding_engine, inputs: [v.phrase, ...sentences] };
      if (v.embedding_model) embed.model = v.embedding_model;
      const vectors = await call("/v1/embeddings", embed);
      const byIndex = [...vectors.vectors].sort((a, b) => a.index - b.index).map((x) => x.embedding);
      const ranked = sentences
        .map((text, i) => ({ text, score: cosine(byIndex[0], byIndex[i + 1]) }))
        .sort((a, b) => b.score - a.score);
      const min = Math.min(...ranked.map((r) => r.score));
      const max = Math.max(...ranked.map((r) => r.score));

      pane.extra(
        h("h3", { text: `Ranked by cosine similarity to “${v.phrase}”` }),
        table([
          { label: "#", value: (r) => ranked.indexOf(r) + 1, class: "num" },
          { label: "sentence", value: (r) => r.text },
          { label: "cosine", value: (r) => r.score.toFixed(4), class: "num" },
          { label: "", value: (r) => bar(r.score, min, max) },
        ], ranked),
        h("p", {
          class: "note",
          text:
            `${vectors.dimensions} dimensions from ${vectors.engine}${vectors.model ? ` · ${vectors.model}` : ""}. ` +
            "The writer was asked for five degrees of relatedness and to shuffle them; the ranking " +
            "is the embedding's opinion of which is which. Scores cluster high on some models: " +
            "the order matters more than the absolute value.",
        }),
        miscount ? h("p", { class: "note warn", text: miscount }) : null,
      );
      pane.write(
        "ok",
        `ranked in ${Math.round(performance.now() - started)} ms · writing cost ${usd(written.usd_cost) || "$0"}`,
        JSON.stringify({ sentences, asked: COUNT, written: wrote.length, writer: { engine: written.engine, model: written.model, usd_cost: written.usd_cost } }, null, 2),
      );
      pane.chips(written);
    } catch (error) {
      pane.write("err", "Related & rank failed", String(error));
    } finally {
      go.disabled = false;
    }
  };

  // The sample's "Similarity pair": two texts, one embeddings call, one score.
  const pairFields = [
    { name: "text_a", label: "text A", type: "text", value: "The cat sat on the mat." },
    { name: "text_b", label: "text B", type: "text", value: "A feline rested on a rug." },
  ];
  const pairBox = h("div", { class: "grid" });
  form.renderFields(pairBox, pairFields, { prefix: "rp" });
  const compare = h("button", { type: "button", class: "secondary", text: "Compare two texts" });
  compare.onclick = async () => {
    const v = form.readFields(fields, { prefix: PREFIX });
    const pair = form.readFields(pairFields, { prefix: "rp" });
    if (!pair.text_a || !pair.text_b) return;
    compare.disabled = true;
    pane.reset();
    try {
      const embed = { engine: v.embedding_engine, inputs: [pair.text_a, pair.text_b] };
      if (v.embedding_model) embed.model = v.embedding_model;
      const result = await call("/v1/embeddings", embed);
      const [a, b] = [...result.vectors].sort((x, y) => x.index - y.index).map((x) => x.embedding);
      const score = cosine(a, b);
      pane.extra(
        h("h3", { text: `Cosine similarity ${score.toFixed(4)}` }),
        h("p", {}, bar(score, 0, 1)),
        table([
          { label: "", value: (r) => h("strong", { text: r.k }) },
          { label: "text", value: (r) => r.v },
        ], [{ k: "A", v: pair.text_a }, { k: "B", v: pair.text_b }]),
        h("p", { class: "note", text: `${result.dimensions} dimensions from ${result.engine}. 1 is the same direction; unrelated text on most models still scores well above 0, so compare scores with each other rather than with a fixed line.` }),
      );
      pane.write("ok", `cosine ${score.toFixed(4)} from one POST /v1/embeddings`, "");
    } catch (error) {
      pane.write("err", "compare failed", String(error));
    } finally {
      compare.disabled = false;
    }
  };

  container.append(
    box,
    h("p", {
      class: "note",
      text:
        "Two calls: POST /v1/structured writes five sentences related to the phrase to different " +
        "degrees, then one POST /v1/embeddings embeds the phrase and all five, and the page ranks " +
        "them by cosine similarity.",
    }),
    h("div", { class: "actions" }, go),
    h("h4", { text: "Or compare two texts" }),
    pairBox,
    h("div", { class: "actions" }, compare),
    h("p", {
      class: "note",
      text: "The sample console also embeds pictures (Multimodal); gateway 1.45.3's embeddings route takes text only.",
    }),
  );
}
