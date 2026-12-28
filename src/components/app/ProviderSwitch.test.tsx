// The provider switch: one choice moves the engine on every screen the
// provider serves, leaves the rest, and marks them in the sidebar.

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import App from "@/App";
import { EndpointForm } from "@/components/request/EndpointForm";
import { ENDPOINTS } from "@/endpoints/registry";
import { readValues, useForms } from "@/stores/forms";
import { useUi } from "@/stores/ui";
import { applyProvider, servedBy } from "./provider-targets";
import type { EndpointSpec } from "@/endpoints/types";

const endpoint = (id: string) => ENDPOINTS.find((e) => e.id === id) as EndpointSpec;
const values = (id: string) => readValues(endpoint(id));

function wrap(children: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider>{children}</TooltipProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  useForms.setState({ forms: {} });
  useUi.setState({ provider: "", navGroups: {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("applying a provider", () => {
  it("moves every screen OpenAI serves to OpenAI, with each engine's default model", () => {
    applyProvider("openai");
    expect(values("completions")).toMatchObject({ engine: "openai", model: null });
    expect(values("embeddings")).toMatchObject({ engine: "openai", model: null });
    // OpenAI shut down Sora, so Videos keeps its own engine.
    expect(values("videos").engine).toBeNull();
    expect(servedBy("openai").get("videos")).toBe(false);
    expect(values("s2s-capabilities")).toMatchObject({ engine: "openai-realtime" });
    expect(values("grant-issue")).toMatchObject({ engine: "openai" });
    expect(useForms.getState().forms.conversation).toMatchObject({ engine: "openai", model: "" });
  });

  it("leaves a batch lookup on the engine the batch ran on", () => {
    applyProvider("openai");
    expect(values("batch-status").engine).toBe("claude");
  });

  it("keeps a screen's own engine where the provider has none, and says so", () => {
    applyProvider("google");
    applyProvider("anthropic");
    expect(values("completions")).toMatchObject({ engine: "claude", model: "claude-haiku-5-5" });
    expect(values("embeddings").engine).toBe("google-gemini");
    expect(servedBy("anthropic").get("embeddings")).toBe(false);
    expect(servedBy("anthropic").get("completions")).toBe(true);
  });

  it("gives every screen back its own engine with no provider", () => {
    applyProvider("openai");
    applyProvider("");
    expect(values("embeddings").engine).toBe("google-gemini");
    expect(values("videos").engine).toBeNull();
    expect(values("completions")).toMatchObject({ engine: "claude", model: "claude-haiku-5-5" });
  });

  it("starts a reset form on the provider's engine", () => {
    applyProvider("google");
    useForms.getState().resetForm("completions");
    expect(values("completions")).toMatchObject({ engine: "google-gemini", model: null });
  });
});

describe("the engine field", () => {
  it("says the switch set it, and offers the way back after a change", () => {
    applyProvider("openai");
    wrap(<EndpointForm endpoint={endpoint("completions")} />);
    expect(screen.getByText(/Set by the provider switch: OpenAI/)).toBeInTheDocument();
    act(() => useForms.getState().setValue("completions", "engine", "claude"));
    fireEvent.click(screen.getByRole("button", { name: "Use openai" }));
    expect(values("completions").engine).toBe("openai");
  });

  it("keeps its own hint with no provider chosen", () => {
    wrap(<EndpointForm endpoint={endpoint("completions")} />);
    expect(screen.getByText("auto routes by difficulty")).toBeInTheDocument();
  });
});

describe("the sidebar", () => {
  function stubGateway() {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "unavailable" }), { status: 503 })),
    );
  }

  it("shows the provider at the top and marks what it cannot serve", () => {
    stubGateway();
    useUi.getState().open("completions");
    useUi.getState().setNavGroup("embed", true);
    applyProvider("anthropic");
    wrap(<App />);
    expect(screen.getByRole("button", { name: /^Provider: Anthropic/ })).toBeInTheDocument();
    const embeddings = screen
      .getAllByRole("button", { name: /^Embeddings/ })
      .find((b) => b.getAttribute("data-sidebar") === "menu-button")!;
    expect(embeddings).toHaveAttribute("data-unserved");
    expect(within(embeddings).getByText("own")).toBeInTheDocument();
    const completions = screen
      .getAllByRole("button", { name: /^Completions/ })
      .find((b) => b.getAttribute("data-sidebar") === "menu-button")!;
    expect(completions).not.toHaveAttribute("data-unserved");
  });
});
