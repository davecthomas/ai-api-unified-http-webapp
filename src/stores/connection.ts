// Where the gateway is and which credential a call carries.
//
// The base URL and keys start from the query string (?base=&key=&admin=) or
// the gateway's `make serve` defaults, and stay editable. Only the base URL is
// remembered between visits: a key in storage outlives the session it was
// pasted for. A minted user token or run grant key can stand in for the API
// key; it is held apart, so dropping it puts the application's key back.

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

export const useConnection = create<ConnectionState>((set) => ({
  baseUrl: params.get("base") || load("baseUrl", "http://localhost:8080"),
  apiKey: params.get("key") || "local-dev-key",
  adminKey: params.get("admin") || "local-admin-key",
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
