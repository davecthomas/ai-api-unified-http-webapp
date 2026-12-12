// The shell around the endpoints: the app's header and footer, the sidebar's
// sections, and the phone drawer's close button.

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import App from "@/App";
import { useUi } from "@/stores/ui";
import { APP_NAME } from "@/config/app";
import { APP_VERSION, TARGET_GATEWAY } from "@/config/version";

const HEALTH = { status: "ok", service_version: TARGET_GATEWAY, api_version: "v1", library_version: "4.12.1" };

function stubGateway(health: object | null) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const json = (body: object, status = 200) =>
        new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
      if (String(url).endsWith("/healthz")) return health ? json(health) : json({ error: "unavailable" }, 503);
      if (String(url).endsWith("/readyz")) return json({ status: "ok", checks: { redis: "ok" } });
      return json({ error: "unavailable" }, 503);
    }),
  );
}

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

function sectionButton(name: RegExp) {
  return screen.getAllByRole("button", { name }).find((b) => b.getAttribute("data-sidebar") === "group-label")!;
}

beforeEach(() => {
  localStorage.clear();
  useUi.setState({ navGroups: {} });
  useUi.getState().open("speech");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("header and footer", () => {
  it("names the app in the header and the tab title", async () => {
    stubGateway(HEALTH);
    renderApp();
    const header = screen.getByRole("banner");
    expect(within(header).getByText(APP_NAME)).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe(`Text to speech · ${APP_NAME}`));
  });

  it("shows this app's version and the gateway's in the footer", async () => {
    stubGateway(HEALTH);
    renderApp();
    const footer = screen.getByRole("contentinfo");
    expect(within(footer).getByText(`v${APP_VERSION}`)).toBeInTheDocument();
    expect(await within(footer).findByText(`gateway ${TARGET_GATEWAY}`)).toBeInTheDocument();
    expect(within(footer).getByText("library 4.12.1")).toBeInTheDocument();
    expect(within(footer).getByText("redis ok")).toBeInTheDocument();
  });

  it("says the gateway is not answering when its health check fails", async () => {
    stubGateway(null);
    renderApp();
    const footer = screen.getByRole("contentinfo");
    expect(await within(footer).findByText("gateway not answering")).toBeInTheDocument();
    expect(within(footer).queryByText(/undefined/)).not.toBeInTheDocument();
  });
});

describe("sidebar sections", () => {
  it("start closed, except the one holding the open endpoint", () => {
    stubGateway(HEALTH);
    renderApp();
    expect(sectionButton(/^Voice/)).toHaveAttribute("data-state", "open");
    expect(sectionButton(/^Text/)).toHaveAttribute("data-state", "closed");
    expect(screen.queryByRole("button", { name: /^Completions/ })).not.toBeInTheDocument();
  });

  it("open on a click and remember it", () => {
    stubGateway(HEALTH);
    renderApp();
    fireEvent.click(sectionButton(/^Text/));
    expect(screen.getByRole("button", { name: /^Completions/ })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("console.navGroups")!)).toEqual({ text: true });
  });

  it("all open while a search has matches in them", () => {
    stubGateway(HEALTH);
    renderApp();
    fireEvent.change(screen.getByPlaceholderText("Search endpoints"), { target: { value: "batch" } });
    expect(sectionButton(/^Batches/)).toHaveAttribute("data-state", "open");
    expect(screen.getByRole("button", { name: /^Submit a batch/ })).toBeInTheDocument();
  });

  it("reopen when the user goes to an endpoint in a closed one", () => {
    stubGateway(HEALTH);
    useUi.setState({ navGroups: { batches: false } });
    renderApp();
    act(() => useUi.getState().open("batch-status"));
    expect(sectionButton(/^Batches/)).toHaveAttribute("data-state", "open");
  });
});

describe("phone drawer", () => {
  const realMatchMedia = window.matchMedia;
  afterEach(() => {
    window.matchMedia = realMatchMedia;
  });

  it("has a close button that closes it", async () => {
    stubGateway(HEALTH);
    // A phone-wide window: only the mobile query matches.
    window.matchMedia = ((query: string) => ({
      matches: query.includes("48rem"),
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    renderApp();
    fireEvent.click(within(screen.getByRole("banner")).getByRole("button", { name: "Show or hide the endpoints" }));
    const drawer = await screen.findByRole("dialog");
    expect(within(drawer).getByText(APP_NAME)).toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole("button", { name: "Close the endpoint list" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
