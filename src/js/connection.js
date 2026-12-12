// Where the service is, which key to send, and what version it reports.
//
// The base URL and key come from the query string and stay editable, so the
// page can be pointed anywhere without a rebuild. The gateway badge reads
// /healthz and /readyz whenever the base URL settles, because every tab on
// this page is written against one gateway version and an older deployment
// answers some of them with 404 or 422.

import { h } from "./dom.js";

// The gateway version this console was last brought up to date with. A
// deployment reporting an older version is flagged, not refused: most tabs
// still work, and the badge says which kind of failure to expect.
export const TARGET_GATEWAY = "1.45.3";

const PARAMS = new URLSearchParams(location.search);

const els = {
  base: document.getElementById("base"),
  baseUrl: document.getElementById("baseUrl"),
  apikey: document.getElementById("apikey"),
  adminkey: document.getElementById("adminkey"),
  badge: document.getElementById("gateway"),
  credential: document.getElementById("credential"),
};

els.baseUrl.value = PARAMS.get("base") || "http://localhost:8080";
els.apikey.value = PARAMS.get("key") || "local-dev-key";
els.adminkey.value = PARAMS.get("admin") || "local-admin-key";

export function base() {
  return els.baseUrl.value.trim().replace(/\/$/, "");
}

export function apiKey() {
  return els.apikey.value.trim();
}

export function adminKey() {
  return els.adminkey.value.trim();
}

// A minted user token or a run grant's key can stand in for the API key, so
// the page can show what a browser or an agent holding one is allowed to do.
// It is held here rather than written into the key field, so clearing it puts
// the application's own key straight back.
let override = null;

export function credential() {
  return override;
}

export function useCredential(next) {
  override = next;
  renderCredential();
  listeners.forEach((fn) => fn());
}

const listeners = new Set();
export function onCredentialChange(fn) {
  listeners.add(fn);
}

export function bearer() {
  return override ? override.token : apiKey();
}

function renderCredential() {
  els.credential.replaceChildren();
  els.credential.hidden = !override;
  if (!override) return;
  els.credential.append(
    h("span", { class: "chip warn-chip", text: override.kind }),
    h("span", {
      text: ` Calls go out with ${override.describe}, not the API key above. Grants, tokens, profiles, and rollups still use the API key. `,
    }),
    h("button", {
      type: "button",
      class: "link",
      text: "Use the API key again",
      onclick: () => useCredential(null),
    }),
  );
}

// --- Gateway badge ---------------------------------------------------------

export let gateway = null; // last /healthz body, or null

function compareVersions(a, b) {
  const pa = String(a).split(".").map(Number);
  const pb = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

async function probe() {
  const url = base();
  els.base.textContent = url;
  els.badge.className = "badge muted";
  els.badge.textContent = "checking the gateway…";
  try {
    const [health, ready] = await Promise.all([
      fetch(`${url}/healthz`).then((r) => r.json()),
      fetch(`${url}/readyz`)
        .then((r) => r.json())
        .catch(() => null),
    ]);
    gateway = health;
    const older = compareVersions(health.service_version, TARGET_GATEWAY) < 0;
    const parts = [
      `gateway ${health.service_version}`,
      `library ${health.library_version}`,
      health.api_version,
    ];
    if (ready && ready.checks) {
      const redis = ready.checks.redis;
      parts.push(
        redis === "ok"
          ? "redis ok"
          : redis === "not_configured"
            ? "no redis (grants, profiles, rollups answer 503)"
            : `redis ${redis}`,
      );
    }
    els.badge.className = older ? "badge warn" : "badge ok";
    els.badge.textContent = parts.join(" · ");
    if (older) {
      els.badge.textContent +=
        ` — this console targets ${TARGET_GATEWAY}; newer tabs may answer 404 or 422`;
    }
  } catch (error) {
    gateway = null;
    els.badge.className = "badge err";
    els.badge.textContent = `no answer from ${url}/healthz — is the service running, and does its CORS admit ${location.origin}?`;
  }
}

let timer = null;
els.baseUrl.addEventListener("input", () => {
  els.base.textContent = base();
  clearTimeout(timer);
  timer = setTimeout(probe, 600);
});

export function startConnection() {
  els.base.textContent = base();
  renderCredential();
  probe();
}
