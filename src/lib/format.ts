// Formatting shared by every screen.

export function pretty(value: unknown): string {
  if (typeof value !== "string") return JSON.stringify(value, null, 2);
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}

export function parseJson<T = unknown>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export function kb(bytes: number): string {
  return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.round(bytes / 1024)} kB`;
}

// Money arrives as decimal strings. Display needs nothing beyond a sum, so a
// Number is fine here; the strings stay intact in the JSON.
export function usd(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  if (n === 0) return "$0";
  if (n >= 0.01) return `$${n.toFixed(4).replace(/0+$/, "").replace(/\.$/, "")}`;
  // Sub-cent costs are the norm for one call: three digits of precision read
  // better than eight decimal places.
  const fixed = Number(n.toPrecision(3)).toFixed(10).replace(/0+$/, "").replace(/\.$/, "");
  return `$${fixed}`;
}

/**
 * A cost to show on its own. The gateway sends null when it could not price a
 * call and "0" only when nothing was charged, so a missing cost is never $0.
 */
export function money(value: unknown): string {
  return usd(value) || "unknown";
}

/** Several costs as one: what is known, and how many are not. */
export function sumMoney(values: readonly unknown[]): { usd: number; unknown: number } {
  let known = 0;
  let missing = 0;
  for (const value of values) {
    const n = value === null || value === undefined || value === "" ? NaN : Number(value);
    if (Number.isFinite(n)) known += n;
    else missing += 1;
  }
  return { usd: known, unknown: missing };
}

/** "$0.02", "$0.02 + 1 unknown", or "unknown" when none of them is known. */
export function moneyLine({ usd: known, unknown }: { usd: number; unknown: number }): string {
  if (!unknown) return usd(known);
  return known ? `${usd(known)} + ${unknown} unknown` : "unknown";
}

export function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

export function compareVersions(a: string, b: string): number {
  const pa = String(a).split(".").map(Number);
  const pb = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

// localStorage under the console's own prefix; a full or disabled store only
// means the page forgets.
export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`console.${key}`);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(`console.${key}`, JSON.stringify(value));
  } catch {
    // Storage full or disabled.
  }
}

// Words an API name spells in lowercase that a person writes otherwise.
const WORDS: Record<string, string> = {
  id: "ID",
  ids: "IDs",
  usd: "(USD)",
  ttl: "TTL",
  fps: "FPS",
  ssml: "SSML",
  json: "JSON",
  url: "URL",
  p: "P",
  seconds: "(seconds)",
};

/**
 * An API field name as a label: "voice_id" reads "Voice", "ttl_seconds"
 * reads "TTL (seconds)". A trailing "id" goes when something precedes it,
 * since the picker already shows what is being identified.
 */
export function humanize(name: string): string {
  const parts = name.split(/[_\s]+/).filter(Boolean);
  if (parts.length > 1 && parts.at(-1) === "id") parts.pop();
  const words = parts.map((w) => WORDS[w] ?? w);
  const first = words[0] ?? "";
  return [first.charAt(0).toUpperCase() + first.slice(1), ...words.slice(1)].join(" ");
}
