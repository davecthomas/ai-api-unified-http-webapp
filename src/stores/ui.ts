// Which endpoint is open, which dialogs are showing, and the color scheme. It
// also holds which sidebar sections and workspace panels the user opened or
// closed, and the provider the console calls.
// The open endpoint lives in the URL hash, so a reload lands where you were
// and #conversation links straight to it.

import { create } from "zustand";
import { load, save } from "@/lib/format";

export type Theme = "dark" | "light";

interface UiState {
  active: string;
  connectionOpen: boolean;
  actingAsOpen: boolean;
  commandOpen: boolean;
  theme: Theme;
  /**
   * Sidebar sections the user opened (true) or closed (false). A section the
   * user has not touched is closed, unless it holds the open endpoint.
   */
  navGroups: Record<string, boolean>;
  setNavGroup: (id: string, open: boolean) => void;
  /** Workspace panels the user opened (true) or closed (false); untouched ones take their own default. */
  panels: Record<string, boolean>;
  setPanel: (id: string, open: boolean) => void;
  /**
   * The provider every screen's engine follows (a PROVIDERS id), or "" for
   * each screen keeping its own. Set it with applyProvider, which also moves
   * the engines.
   */
  provider: string;
  setProvider: (id: string) => void;
  open: (id: string) => void;
  setConnectionOpen: (open: boolean) => void;
  setActingAsOpen: (open: boolean) => void;
  setCommandOpen: (open: boolean) => void;
  setTheme: (theme: Theme) => void;
}

const fromHash = () => decodeURIComponent(location.hash.slice(1));

export const useUi = create<UiState>((set) => ({
  active: fromHash() || "completions",
  connectionOpen: false,
  actingAsOpen: false,
  commandOpen: false,
  theme: load<Theme>("theme", "dark"),
  navGroups: load<Record<string, boolean>>("navGroups", {}),
  panels: load<Record<string, boolean>>("panels", {}),
  provider: load<string>("provider", ""),
  setProvider: (provider) => {
    save("provider", provider);
    set({ provider });
  },
  setNavGroup: (id, open) =>
    set((s) => {
      const navGroups = { ...s.navGroups, [id]: open };
      save("navGroups", navGroups);
      return { navGroups };
    }),
  setPanel: (id, open) =>
    set((s) => {
      const panels = { ...s.panels, [id]: open };
      save("panels", panels);
      return { panels };
    }),
  open: (active) => {
    if (fromHash() !== active) history.replaceState(null, "", `#${active}`);
    set({ active, commandOpen: false });
  },
  setConnectionOpen: (connectionOpen) => set({ connectionOpen }),
  setActingAsOpen: (actingAsOpen) => set({ actingAsOpen }),
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  setTheme: (theme) => {
    save("theme", theme);
    set({ theme });
  },
}));

window.addEventListener("hashchange", () => {
  const id = fromHash();
  if (id && id !== useUi.getState().active) useUi.setState({ active: id });
});
