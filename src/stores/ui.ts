// Which endpoint is open, which dialogs are showing, and the color scheme.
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
