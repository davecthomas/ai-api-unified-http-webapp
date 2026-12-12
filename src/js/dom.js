// Small DOM helpers shared by every module. Nothing here knows about the
// service; it only saves each screen from spelling out createElement chains.

export function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2), value);
    } else if (key === "dataset") Object.assign(node.dataset, value);
    else if (value === true) node.setAttribute(key, "");
    else node.setAttribute(key, String(value));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function pretty(value) {
  if (typeof value !== "string") return JSON.stringify(value, null, 2);
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}

export function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function kb(bytes) {
  return bytes >= 1048576
    ? `${(bytes / 1048576).toFixed(1)} MB`
    : `${Math.round(bytes / 1024)} kB`;
}

// Money arrives as decimal strings. Displaying it never needs arithmetic
// beyond a sum, so Number is fine here; the strings stay intact in the JSON.
export function usd(value) {
  if (value === null || value === undefined || value === "") return "";
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  if (n === 0) return "$0";
  if (n >= 0.01) return `$${n.toFixed(4).replace(/0+$/, "").replace(/\.$/, "")}`;
  // Sub-cent costs are the norm for one call; three significant figures
  // without trailing zeros reads better than eight decimal places.
  const fixed = Number(n.toPrecision(3)).toFixed(10).replace(/0+$/, "").replace(/\.$/, "");
  return `$${fixed}`;
}

// A plain table. columns: [{label, value(row), class?}]
export function table(columns, rows, { empty = "nothing to show" } = {}) {
  if (!rows.length) return h("p", { class: "note", text: empty });
  return h(
    "table",
    { class: "data" },
    h("thead", {}, h("tr", {}, columns.map((c) => h("th", { text: c.label, class: c.class })))),
    h(
      "tbody",
      {},
      rows.map((row) =>
        h("tr", {}, columns.map((c) => {
          const value = c.value(row);
          return h("td", { class: c.class }, value instanceof Node ? value : String(value ?? ""));
        })),
      ),
    ),
  );
}

export function store(key, fallback) {
  try {
    const raw = localStorage.getItem(`console.${key}`);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(`console.${key}`, JSON.stringify(value));
  } catch {
    // Storage full or disabled: the page still works, it just forgets.
  }
}
