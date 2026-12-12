import { act, fireEvent, render, screen } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CommandMenu, rank } from "./CommandMenu";
import { useUi } from "@/stores/ui";

describe("rank", () => {
  it("needs every word to appear", () => {
    expect(rank("videos", "video job", ["Videos", "/v1/videos", "Start a video job"])).toBeGreaterThan(0);
    expect(rank("tokens", "video", ["Count tokens", "/v1/tokens/count", "Provider-side token count"])).toBe(0);
  });
  it("ranks a title hit above a route hit above a summary hit", () => {
    const title = rank("a", "cache", ["Response cache", "/v1/admin/cache", "Hits and misses"]);
    const path = rank("b", "cache", ["Clear", "/v1/admin/cache", "Empties it"]);
    const about = rank("c", "cache", ["Completions", "/v1/completions", "answers can come from the cache"]);
    expect(title).toBeGreaterThan(path);
    expect(path).toBeGreaterThan(about);
  });
});

describe("CommandMenu", () => {
  it("opens with ⌘K and filters as you type", async () => {
    render(
      <TooltipProvider>
        <CommandMenu />
      </TooltipProvider>,
    );
    act(() => {
      fireEvent.keyDown(window, { key: "k", metaKey: true });
    });
    expect(useUi.getState().commandOpen).toBe(true);
    const input = await screen.findByPlaceholderText(/search endpoints/i);
    fireEvent.change(input, { target: { value: "video" } });
    const options = await screen.findAllByRole("option");
    expect(options[0]).toHaveTextContent("Videos");
    expect(screen.queryByText("Count tokens")).not.toBeInTheDocument();
  });
});
