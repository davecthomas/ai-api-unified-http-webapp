import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import App from "./App";
import { ENDPOINTS } from "@/endpoints/registry";
import { title } from "@/endpoints/meta";
import { useUi } from "@/stores/ui";

// No gateway in a unit test: every request answers 503, which each screen
// must survive on mount.
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response('{"error":"unavailable"}', { status: 503, headers: { "content-type": "application/json" } })),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <App />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

describe("every endpoint renders", () => {
  it.each(ENDPOINTS.map((e) => [e.id, e] as const))("%s", async (_id, endpoint) => {
    useUi.getState().open(endpoint.id);
    renderApp();
    expect(await screen.findByRole("heading", { level: 1, name: title(endpoint) })).toBeInTheDocument();
    // A lazy screen shows a skeleton first; wait for the screen itself.
    await waitFor(() => expect(screen.queryByLabelText("Loading")).not.toBeInTheDocument(), { timeout: 4000 });
    expect(screen.queryByText(/hit an error/i)).not.toBeInTheDocument();
  });
});
