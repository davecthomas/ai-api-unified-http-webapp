// Builds a form from field declarations and reads it back.
//
// Each endpoint declares its fields, and this turns them into inputs, so
// adding a field to a tab is one line in endpoints.js. Fields marked `more`
// go under a collapsed "More options", so a tab with fifteen knobs still opens
// on the three that matter.

import { h } from "./dom.js";
import * as catalog from "./catalog.js";

const id = (prefix, name) => `${prefix}_${name}`;

function optionPairs(options) {
  return options.map((o) => (Array.isArray(o) ? o : [o, o === "" ? "(default)" : o]));
}

function readFile(field, file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({
        mime_type: file.type || guessMime(file.name),
        data: String(reader.result).split(",", 2)[1],
        filename: file.name,
        size: file.size,
      });
    reader.readAsDataURL(file);
  });
}

// Browsers leave type empty for some text files, and the gateway needs one.
function guessMime(name) {
  const ext = String(name).toLowerCase().split(".").pop();
  return (
    {
      md: "text/markdown",
      txt: "text/plain",
      csv: "text/csv",
      json: "application/json",
      xml: "application/xml",
      pdf: "application/pdf",
    }[ext] || "application/octet-stream"
  );
}

function input(field, prefix, values) {
  const fieldId = id(prefix, field.name);
  const value = Object.hasOwn(values, field.name) ? values[field.name] : field.value;

  if (field.type === "file") {
    const node = h("input", {
      type: "file",
      id: fieldId,
      accept: field.accept || "image/*",
      multiple: field.multiple || undefined,
    });
    field._data = field.multiple ? [] : null;
    node.addEventListener("change", async () => {
      const chosen = [...(node.files || [])];
      const read = await Promise.all(chosen.map((f) => readFile(field, f)));
      field._data = field.multiple ? read : read[0] || null;
    });
    return node;
  }

  if (field.type === "select") {
    const node = h(
      "select",
      { id: fieldId },
      optionPairs(field.options).map(([v, label]) => h("option", { value: v, text: label })),
    );
    node.value = value ?? "";
    return node;
  }

  if (["textarea", "json", "lines"].includes(field.type)) {
    const node = h("textarea", {
      id: fieldId,
      rows: field.rows || (field.type === "json" ? 10 : 4),
      spellcheck: field.type === "textarea" ? undefined : "false",
    });
    node.value = value ?? "";
    return node;
  }

  if (field.type === "engine" || field.type === "model" || field.suggest) {
    const listId = `${fieldId}_list`;
    const node = h("input", {
      id: fieldId,
      list: listId,
      spellcheck: "false",
      autocomplete: "off",
      placeholder: field.placeholder || (field.type === "model" ? "engine default" : ""),
    });
    node.value = value ?? "";
    const list = h("datalist", { id: listId });
    if (field.type === "engine") {
      for (const option of field.options || []) list.append(h("option", { value: option }));
    }
    return [node, list];
  }

  const node = h("input", {
    id: fieldId,
    type: field.type === "number" ? "number" : "text",
    step: field.step || (field.type === "number" ? "any" : undefined),
    placeholder: field.placeholder,
    spellcheck: "false",
    autocomplete: "off",
  });
  node.value = value ?? "";
  return node;
}

function row(field, prefix, values) {
  if (field.type === "checkbox") {
    const box = h("input", { type: "checkbox", id: id(prefix, field.name) });
    box.checked = Object.hasOwn(values, field.name) ? Boolean(values[field.name]) : Boolean(field.value);
    return h(
      "label",
      { class: "checkbox-row" },
      box,
      field.label || field.name,
      field.hint ? h("small", { class: "optional", text: ` — ${field.hint}` }) : null,
    );
  }
  const extra =
    (field.optional ? " (optional)" : "") + (field.hint ? ` — ${field.hint}` : "");
  return h(
    "label",
    {},
    h(
      "span",
      { class: "field-label" },
      field.label || field.name,
      extra ? h("span", { class: "optional", text: extra }) : null,
    ),
    input(field, prefix, values),
  );
}

// Fields with a suggest() function fill their list from it once rendered:
// voices and formats from GET /v1/voices, for instance.
function wireSuggestions(container, fields, prefix) {
  for (const field of fields.filter((f) => f.suggest)) {
    const list = container.querySelector(`#${id(prefix, field.name)}_list`);
    if (!list) continue;
    field.suggest().then((items) => {
      list.replaceChildren(...items.map((i) => h("option", { value: i.value, label: i.label || "" })));
    }).catch(() => {});
  }
}

// Model suggestions follow the engine field: typing an engine refreshes them.
function wireModels(container, fields, prefix) {
  for (const field of fields.filter((f) => f.type === "model")) {
    const source = container.querySelector(`#${id(prefix, field.engineField || "engine")}`);
    const list = container.querySelector(`#${id(prefix, field.name)}_list`);
    if (!list) continue;
    const fill = async () => {
      const engine = source ? source.value : field.engine;
      const models = await catalog.models(engine);
      list.replaceChildren(
        ...models.map((m) => h("option", { value: m.model, label: m.label })),
      );
    };
    if (source) source.addEventListener("change", fill);
    fill();
  }
}

export function renderFields(container, fields, { prefix = "f", values = {} } = {}) {
  const main = fields.filter((f) => !f.more);
  const more = fields.filter((f) => f.more);
  for (const field of main) container.append(row(field, prefix, values));
  if (more.length) {
    container.append(
      h(
        "details",
        { class: "more" },
        h("summary", { text: `More options (${more.map((f) => f.label || f.name).join(", ")})` }),
        more.map((field) => row(field, prefix, values)),
      ),
    );
  }
  wireModels(container, fields, prefix);
  wireSuggestions(container, fields, prefix);
}

export function readFields(fields, { prefix = "f" } = {}) {
  const values = {};
  for (const field of fields) {
    const node = document.getElementById(id(prefix, field.name));
    if (!node) continue;
    if (field.type === "file") {
      values[field.name] = field._data || (field.multiple ? [] : null);
    } else if (field.type === "checkbox") {
      values[field.name] = node.checked;
    } else if (field.type === "lines") {
      values[field.name] = node.value
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
    } else if (field.type === "json") {
      values[field.name] = node.value.trim() === "" ? null : node.value;
    } else if (field.type === "number") {
      values[field.name] = node.value === "" ? null : Number(node.value);
    } else {
      values[field.name] = node.value.trim() === "" ? null : node.value;
    }
  }
  return values;
}

// What the inputs hold right now, for carrying across a re-render. Files are
// not carried: a file input cannot be given a value.
export function snapshot(fields, { prefix = "f" } = {}) {
  const values = {};
  for (const field of fields) {
    const node = document.getElementById(id(prefix, field.name));
    if (!node || field.type === "file") continue;
    values[field.name] = field.type === "checkbox" ? node.checked : node.value;
  }
  return values;
}

export function setValue(name, value, { prefix = "f" } = {}) {
  const node = document.getElementById(id(prefix, name));
  if (!node) return;
  if (node.type === "checkbox") node.checked = Boolean(value);
  else node.value = value ?? "";
  node.dispatchEvent(new Event("change"));
}
