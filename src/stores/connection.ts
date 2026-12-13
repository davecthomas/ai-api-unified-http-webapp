// Where the gateway is and which credential a call carries.
//
// The base URL and keys start from the query string (?base=&key=&admin=), then
// a developer's .env.development.local, then the gateway's `make serve`
// defaults, and stay editable. Only the base URL is remembered between visits:
// a key in storage outlives the session it was pasted for. A minted user token
// or run grant key can stand in for the API key; it is held apart, so dropping
// it puts the application's key back.

import { create } from "zustand";
import { load, save } from "@/lib/format";

export interface HeldCredential {
  kind: "user token" | "run grant";
  token: string;
  describe: string;
}

interface ConnectionState {
  baseUrl: string;
  apiKey: string;
  adminKey: string;
  held: HeldCredential | null;
  setBaseUrl: (url: string) => void;
  setApiKey: (key: string) => void;
  setAdminKey: (key: string) => void;
  hold: (credential: HeldCredential | null) => void;
}

const params = new URLSearchParams(location.search);
const trimmed = (url: string) => url.trim().replace(/\/$/, "");

// A developer's own gateway and keys, from .env.development.local (gitignored),
// so a reload does not mean pasting the key again. Only the dev server reads
// them: a build drops this branch, so no key can reach a bundle.
const local: { base?: string; key?: string; admin?: string } = import.meta.env.DEV
  ? { base: import.meta.env.VITE_BASE_URL, key: import.meta.env.VITE_API_KEY, admin: import.meta.env.VITE_ADMIN_KEY }
  : {};

const startBase: string = params.get("base") || local.base || load("baseUrl", "http://localhost:8080");
// The file's keys belong to the file's gateway: a ?base= pointing elsewhere
// starts with the dev keys, not these.
const atLocal = Boolean(local.base) && trimmed(startBase) === trimmed(local.base ?? "");

export const useConnection = create<ConnectionState>((set) => ({
  baseUrl: startBase,
  apiKey: params.get("key") || (atLocal && local.key) || "local-dev-key",
  adminKey: params.get("admin") || (atLocal && local.admin) || "local-admin-key",
  held: null,
  setBaseUrl: (baseUrl) => {
    save("baseUrl", baseUrl);
    set({ baseUrl });
  },
  setApiKey: (apiKey) => set({ apiKey }),
  setAdminKey: (adminKey) => set({ adminKey }),
  hold: (held) => set({ held }),
}));

// Plain accessors for code outside React (the HTTP client, sockets).
export const connection = {
  base: () => useConnection.getState().baseUrl.trim().replace(/\/$/, ""),
  apiKey: () => useConnection.getState().apiKey.trim(),
  adminKey: () => useConnection.getState().adminKey.trim(),
  held: () => useConnection.getState().held,
  bearer: () => {
    const { held, apiKey } = useConnection.getState();
    return held ? held.token : apiKey.trim();
  },
};
