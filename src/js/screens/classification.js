// Classification through the gateway: the sample console's screen, in a page.
//
// A classifier answers one narrow question about an input: which option fits
// (pick one), whether a condition holds (yes / no), or where it sits on an
// ordered scale. The library's dedicated classifier engines (Gemini
// Decisions, OpenAI Decisions, Jev) report calibrated probabilities, but
// gateway 1.45.2 uses them only inside routing and guardrails and exposes no
// route for them. What it does expose is POST /v1/structured, which is how
// the sample asks a chat model to classify: a JSON schema whose only field is
// an enum of the allowed answers, so the model cannot answer anything else.
// Those are hard answers, with no probability, and this screen says so.
//
// Pictures go to the model directly, as media parts in a structured
// request's messages, where the sample has to describe each picture first
// because no classifier engine reads images.

import { h, table, usd, parseJson } from "../dom.js";
import * as form from "../form.js";
import * as http from "../http.js";
import * as pane from "../response.js";
import { CASES } from "../classification-cases.js";
import { ENGINES } from "../fields.js";

const PREFIX = "cl";
const PATH = "/v1/structured";
const COMPARE = [
  { engine: "claude", model: "claude-haiku-5-5" },
  { engine: "google-gemini", model: null },
  { engine: "openai", model: null },
];
const KIND = { choice: "pick one", predicate: "yes / no", score: "scale" };
const PARALLEL = 4;

let caseKey = CASES[0].key;

// --- Building one request ------------------------------------------------------

function schemaFor(c) {
  if (c.kind === "predicate") {
    return { type: "object", properties: { answer: { type: "boolean" } }, required: ["answer"], additionalProperties: false };
  }
  const values = c.options.map((o) => o.value);
  return { type: "object", properties: { answer: { type: "string", enum: values } }, required: ["answer"], additionalProperties: false };
}

function systemFor(c) {
  const lines = ["You classify one input at a time and answer with the schema only.", c.question];
  if (c.kind === "choice") {
    lines.push("Options:", ...c.options.map((o) => `- ${o.value}: ${o.description}`));
  } else if (c.kind === "score") {
    lines.push("Levels, lowest first:", ...c.options.map((o) => `- ${o.value}: ${o.description}`));
  } else {
    lines.push("Answer true for yes and false for no.");
  }
  if (c.describe) lines.push(`When the input is a picture, look at: ${c.describe}`);
  return lines.join("\n");
}

const pictures = new Map();
async function picture(path) {
  if (!pictures.has(path)) {
    pictures.set(path, fetch(path)
      .then((r) => r.blob())
      .then((blob) => new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve({ mime_type: blob.type || "image/png", data: String(reader.result).split(",", 2)[1] });
        reader.readAsDataURL(blob);
      })));
  }
  return pictures.get(path);
}

function display(c, answer) {
  if (answer === undefined || answer === null) return "";
  if (c.kind === "predicate") return answer ? "yes" : "no";
  return String(answer);
}

async function ask(endpoint, c, item, { engine, model, thinking }) {
  const body = {
    engine,
    system_prompt: systemFor(c),
    response_schema: schemaFor(c),
    max_response_tokens: 256,
  };
  if (model) body.model = model;
  if (thinking) body.thinking = thinking;
  if (item.image) {
    const pic = await picture(item.image);
    body.messages = [{
      role: "user",
      content: [
        { type: "text", text: `Classify this picture (${item.label}).` },
        { type: "media", mime_type: pic.mime_type, data: pic.data },
      ],
    }];
  } else {
    body.prompt = item.text;
  }
  http.withTags(endpoint, body);

  const started = performance.now();
  try {
    const response = await http.send(endpoint, { path: PATH, body });
    const parsed = parseJson(await response.text());
    const ms = Math.round(performance.now() - started);
    http.record(endpoint, { path: PATH, status: response.status, body: parsed, ms, tags: body.tags || null });
    if (!response.ok) {
      return { error: (parsed && (parsed.error || parsed.detail)) || `HTTP ${response.status}`, ms, status: response.status };
    }
    const data = parsed.data;
    if (!data || parsed.finish_reason !== "complete") {
      return { error: `no answer (finish ${parsed.finish_reason})`, ms, usd: parsed.usd_cost };
    }
    return { answer: data.answer, ms, usd: parsed.usd_cost, model: parsed.model, cache: parsed.cache_hit };
  } catch (error) {
    return { error: String(error), ms: Math.round(performance.now() - started) };
  }
}

// Run jobs a few at a time: fast, without one burst eating the rate limit.
async function pool(jobs, size, onDone) {
  const results = new Array(jobs.length);
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const index = next;
      next += 1;
      results[index] = await jobs[index]();
      if (onDone) onDone(index, results[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, worker));
  return results;
}

// --- The screen ----------------------------------------------------------------

export function classification(container, { endpoint }) {
  const fields = [
    { name: "engine", type: "engine", options: ENGINES.filter((e) => e !== "auto"), value: "claude" },
    { name: "model", type: "model", value: "claude-haiku-5-5", optional: true },
    { name: "thinking", type: "select", options: [["", "(deployment default)"], "off", "low", "medium"], value: "off", hint: "off is plenty for a one-word answer, and cheapest" },
    { name: "own_text", label: "your own text", type: "textarea", value: "", optional: true, rows: 2, hint: "asked the case's question as one more input" },
  ];

  const picker = h("select", {
    onchange: (e) => {
      caseKey = e.target.value;
      drawCase();
    },
  }, CASES.map((c) => h("option", {
    value: c.key,
    text: `${KIND[c.kind]} · ${c.title}${c.items.some((i) => i.image) ? " (pictures)" : ""}`,
  })));
  picker.value = caseKey;

  const caseBox = h("div", { class: "case" });
  const fieldBox = h("div");
  const actions = h("div", { class: "actions" });
  form.renderFields(fieldBox, fields, { prefix: PREFIX });

  const current = () => CASES.find((c) => c.key === caseKey);

  function drawCase() {
    const c = current();
    // The sample's blurbs for picture cases describe its describe-first step,
    // which this page does not take.
    const pictured = c.items.some((i) => i.image);
    caseBox.replaceChildren(
      h("p", {
        class: "note",
        text: pictured
          ? "Each picture goes to the model as a media part in a structured request. The sample console describes pictures first, because its classifier engines read only text; a chat model reads the picture itself."
          : c.blurb,
      }),
      h("p", {}, h("strong", { text: c.question })),
      c.options
        ? h("p", { class: "note", text: `${c.kind === "score" ? "Levels, lowest first" : "Options"}: ${c.options.map((o) => o.value).join(" · ")}` })
        : h("p", { class: "note", text: "Answers: yes or no." }),
      h("div", { class: "items" }, c.items.map((item) => item.image
        ? h("figure", { class: "item" }, h("img", { src: item.image, alt: item.label }), h("figcaption", { text: item.label }))
        : h("div", { class: "item text-item" }, h("strong", { text: item.label }), h("div", { text: item.text })))),
    );
  }

  function items() {
    const c = current();
    const values = form.readFields(fields, { prefix: PREFIX });
    const list = [...c.items];
    if (values.own_text) list.push({ label: "your text", text: values.own_text });
    return list;
  }

  async function classifyOne() {
    const c = current();
    const values = form.readFields(fields, { prefix: PREFIX });
    const list = items();
    pane.reset();
    pane.write("muted", `Classifying ${list.length} inputs on ${values.engine}…`, "");
    const rows = list.map((item) => ({ item, result: null }));
    const draw = () => pane.extra(
      h("h3", { text: `${c.title} — ${values.engine}${values.model ? ` · ${values.model}` : ""}` }),
      table([
        { label: "input", value: (r) => r.item.label },
        { label: "answer", value: (r) => r.result ? (r.result.error ? h("span", { class: "warn", text: r.result.error }) : h("strong", { text: display(c, r.result.answer) })) : "…" },
        { label: "ms", value: (r) => r.result ? r.result.ms : "", class: "num" },
        { label: "cost", value: (r) => r.result && r.result.usd ? usd(r.result.usd) + (r.result.cache ? " (cache)" : "") : "", class: "num" },
      ], rows),
      h("p", { class: "note", text: "Hard answers: a chat model classifying through structured output gives no probability. The library's Decisions engines and Jev do, but the gateway does not expose them." }),
    );
    draw();
    const started = performance.now();
    await pool(list.map((item) => () => ask(endpoint, c, item, values)), PARALLEL, (i, result) => {
      rows[i].result = result;
      draw();
    });
    const total = rows.reduce((s, r) => s + (Number(r.result && r.result.usd) || 0), 0);
    const failed = rows.filter((r) => r.result.error).length;
    pane.write(failed ? "warn" : "ok", `${list.length} inputs classified in ${Math.round(performance.now() - started)} ms, ${usd(total) || "$0"}${failed ? `, ${failed} failed` : ""}`, "Each input was one POST /v1/structured; the Observability tab has every call.");
  }

  async function compare() {
    const c = current();
    const values = form.readFields(fields, { prefix: PREFIX });
    const list = items();
    pane.reset();
    pane.write("muted", `Asking ${COMPARE.length} engines about ${list.length} inputs…`, "");
    const grid = list.map(() => COMPARE.map(() => null));
    const draw = () => {
      const rows = list.map((item, i) => ({ item, cells: grid[i] }));
      const agreed = rows.filter((r) => {
        const answers = r.cells.filter((x) => x && !x.error).map((x) => display(c, x.answer));
        return answers.length === COMPARE.length && new Set(answers).size === 1;
      }).length;
      const dead = COMPARE.filter((_, e) => grid.every((row) => row[e] && row[e].error));
      pane.extra(
        h("h3", { text: `${c.title} — ${agreed} of ${list.length} inputs where every engine agrees` }),
        table([
          { label: "input", value: (r) => r.item.label },
          ...COMPARE.map((engine, e) => ({
            label: engine.engine,
            value: (r) => {
              const x = r.cells[e];
              if (!x) return "…";
              if (x.error) return h("span", { class: "warn", text: "failed" });
              return display(c, x.answer);
            },
          })),
          {
            label: "agree",
            value: (r) => {
              const answers = r.cells.filter((x) => x && !x.error).map((x) => display(c, x.answer));
              if (answers.length < COMPARE.length) return "";
              return new Set(answers).size === 1 ? "✓" : "✗";
            },
          },
        ], rows),
        dead.length
          ? h("p", { class: "note warn", text: `${dead.map((d) => d.engine).join(", ")} failed every input: ${(grid[0][COMPARE.indexOf(dead[0])] || {}).error}. Check that the gateway holds that provider's key.` })
          : null,
      );
    };
    draw();
    const started = performance.now();
    const jobs = [];
    list.forEach((item, i) => COMPARE.forEach((engine, e) => {
      jobs.push(async () => {
        grid[i][e] = await ask(endpoint, c, item, { ...engine, thinking: values.thinking });
        return grid[i][e];
      });
    }));
    await pool(jobs, PARALLEL + 2, draw);
    const total = grid.flat().reduce((s, x) => s + (Number(x && x.usd) || 0), 0);
    pane.write("ok", `${jobs.length} classifications in ${Math.round(performance.now() - started)} ms, ${usd(total) || "$0"}`, "Each cell was one POST /v1/structured with that engine's default model (Claude on Haiku 5.5).");
  }

  function drawActions(busy) {
    actions.replaceChildren(
      h("button", { type: "button", text: "Classify", disabled: busy || undefined, onclick: () => run(classifyOne) }),
      h("button", { type: "button", class: "secondary", text: "Compare engines", disabled: busy || undefined, onclick: () => run(compare) }),
    );
  }

  async function run(fn) {
    drawActions(true);
    try {
      await fn();
    } finally {
      drawActions(false);
    }
  }

  container.append(
    h("label", {}, h("span", { class: "field-label", text: "Case" }), picker),
    caseBox,
    fieldBox,
    h("p", {
      class: "note",
      text:
        "Each input is one POST /v1/structured whose schema allows only the case's answers. " +
        "Compare engines asks Claude, Gemini, and OpenAI the same question and counts the inputs they agree on.",
    }),
    actions,
  );
  drawCase();
  drawActions(false);
}
