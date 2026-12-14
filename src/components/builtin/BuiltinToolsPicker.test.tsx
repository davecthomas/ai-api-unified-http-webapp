// The built-in tools picker against a stand-in gateway shaped like 2.1.0:
// cards from the model's list, options from each tool's option list, the
// request built from the choice, and the checks that stop a bad call.

import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { EndpointForm } from "@/components/request/EndpointForm";
import { BuiltinResults } from "./BuiltinResults";
import { BuiltinToolsPicker } from "./BuiltinToolsPicker";
import { CONVERSATION_FIELDS } from "@/screens/conversation";
import { ENDPOINTS } from "@/endpoints/registry";
import { buildBody, run } from "@/lib/runner";
import { readValues, useForms } from "@/stores/forms";
import { useResponse } from "@/stores/response";
import { useUi } from "@/stores/ui";
import type { EndpointSpec } from "@/endpoints/types";

const completions = ENDPOINTS.find((e) => e.id === "completions") as EndpointSpec;

const opt = (name: string, type: string, required = false) => ({ name, type, required, description: `What ${name} does.` });
const spec = (kind: string, options: ReturnType<typeof opt>[] = [], extra: object = {}) => ({
  kind,
  runs_on: "provider",
  provider_type: `${kind}_2026`,
  description: `The ${kind} tool's own description.`,
  options,
  with_own_tools: true,
  beta: false,
  ...extra,
});

// Per engine, what GET /v1/models reports for its default model.
const MODELS: Record<string, object> = {
  claude: {
    engine: "claude",
    model: "claude-opus-5",
    capabilities: {
      builtin_tool_specs: {
        web_search: spec("web_search", [
          opt("max_uses", "integer"),
          opt("allowed_domains", "string_list"),
          opt("blocked_domains", "string_list"),
        ]),
        advisor: spec("advisor", [opt("max_tokens", "integer"), opt("model", "string", true)], { beta: true }),
        shell: spec("shell", [], { runs_on: "caller" }),
      },
      mcp_servers: [],
      file_search_stores: [],
    },
  },
  openai: { engine: "openai", model: "gpt-5.6-luna", capabilities: { builtin_tool_specs: {}, mcp_servers: [], file_search_stores: [] } },
  "openai-responses": {
    engine: "openai-responses",
    model: "gpt-5.6-luna",
    capabilities: {
      builtin_tool_specs: { web_search: spec("web_search", [opt("search_context_size", "string")]) },
      mcp_servers: [],
      file_search_stores: [],
    },
  },
  // A gateway before 2.1.0 reports no built-in tools at all.
  mistral: { engine: "mistral", model: "mistral-large", capabilities: {} },
};

function stubGateway() {
  const calls: { url: string; body: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
      const json = (body: object, status = 200) =>
        new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
      if (url.endsWith("/health")) return json({ status: "ok", service_version: "2.1.0", api_version: "v1", library_version: "4.15.0" });
      if (url.endsWith("/readyz")) return json({ status: "ok", checks: {} });
      const engine = new URL(url, "http://x").searchParams.get("engine") ?? "";
      if (url.includes("/v1/models")) return MODELS[engine] ? json(MODELS[engine]) : json({ error: "unknown_engine" }, 400);
      if (url.includes("/v1/completions"))
        return json({ text: "ok", engine: "claude", usd_cost: "0.02", builtin_tool_uses: { web_search: 1 }, builtin_tool_usd: "0.01" });
      return json({ error: "unavailable" }, 503);
    }),
  );
  return calls;
}

function renderForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <EndpointForm endpoint={completions} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

const card = (name: string) => screen.findByRole("checkbox", { name });
const setEngine = (engine: string) => act(() => useForms.getState().setValues("completions", { engine, model: "" }));

beforeEach(() => {
  // The panel starts closed; these tests work inside it.
  useUi.setState({ panels: { "completions.builtin_tools": true, "conversation.builtin_tools": true } });
  useForms.setState({ forms: {} });
  useForms.getState().setValues("completions", { engine: "claude", model: "" });
});
afterEach(() => vi.unstubAllGlobals());

describe("the picker", () => {
  it("starts closed, says what there is to pick, and opens to the cards", async () => {
    stubGateway();
    useUi.setState({ panels: {} });
    renderForm();
    const header = await screen.findByRole("button", { name: /Built-in tools.*none on · 2 to pick from/ });
    expect(screen.queryByRole("checkbox", { name: "Web search" })).not.toBeInTheDocument();
    fireEvent.click(header);
    fireEvent.click(await card("Web search"));
    expect(screen.getByRole("button", { name: /Built-in tools.*Web search/ })).toBeInTheDocument();
    expect(useUi.getState().panels["completions.builtin_tools"]).toBe(true);
  });

  it("draws a card for each tool the provider runs, and says why the caller's are left out", async () => {
    stubGateway();
    renderForm();
    expect(await card("Web search")).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("checkbox", { name: "Advisor" })).toBeInTheDocument();
    expect(screen.getByText("The web_search tool's own description.")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "Shell" })).not.toBeInTheDocument();
    expect(screen.getByText(/Shell is left out: the model asks the caller to run it/)).toBeInTheDocument();
  });

  it("opens a tool's options from its option list, and sends what is set", async () => {
    stubGateway();
    renderForm();
    fireEvent.click(await card("Web search"));
    fireEvent.change(screen.getByLabelText("Max uses"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Allowed domains"), { target: { value: "pypi.org, python.org" } });
    expect(buildBody(completions, readValues(completions)).builtin_tools).toEqual([
      { kind: "web_search", max_uses: 2, allowed_domains: ["pypi.org", "python.org"] },
    ]);
    expect(screen.getByText(/^sends /)).toHaveTextContent('"max_uses":2');
  });

  it("puts a required option first, and won't send until it is filled", async () => {
    const calls = stubGateway();
    renderForm();
    fireEvent.click(await card("Advisor"));
    const fieldset = screen.getByRole("group", { name: /Advisor options/ });
    expect(within(fieldset).getAllByRole("textbox")[0]).toHaveAttribute("id", "completions-builtin_tools-advisor-model");
    expect(screen.getByText("Advisor needs Model.")).toBeInTheDocument();
    await act(() => run(completions));
    expect(useResponse.getState().heading).toBe("Request not sent");
    expect(useResponse.getState().body).toMatch(/Advisor needs Model/);
    expect(calls.some((c) => c.url.includes("/v1/completions"))).toBe(false);
  });

  it("turns off what a new engine lacks, and says so", async () => {
    stubGateway();
    renderForm();
    fireEvent.click(await card("Advisor"));
    fireEvent.click(screen.getByRole("checkbox", { name: "Web search" }));
    setEngine("openai-responses");
    await waitFor(() => expect(screen.getByText(/Turned off, not on gpt-5.6-luna: Advisor/)).toBeInTheDocument());
    expect(screen.getByRole("checkbox", { name: "Web search" })).toHaveAttribute("aria-checked", "true");
  });

  it("shows OpenAI's tools on the plain openai engine, and picking one moves to openai-responses", async () => {
    stubGateway();
    setEngine("openai");
    renderForm();
    expect(screen.queryByRole("button", { name: /Switch to openai-responses/ })).not.toBeInTheDocument();
    fireEvent.click(await card("Web search"));
    expect(readValues(completions).engine).toBe("openai-responses");
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "Web search" })).toHaveAttribute("aria-checked", "true"));
    expect(buildBody(completions, readValues(completions)).builtin_tools).toEqual(["web_search"]);
  });

  it("says when the gateway predates built-in tools", async () => {
    stubGateway();
    setEngine("mistral");
    renderForm();
    expect(await screen.findByText(/has no built-in tools\. They arrive in gateway 2\.1\.0/)).toBeInTheDocument();
  });

  it("sends nothing when no tool is on", async () => {
    stubGateway();
    renderForm();
    await card("Web search");
    expect(buildBody(completions, readValues(completions))).not.toHaveProperty("builtin_tools");
  });
});

describe("on a conversation turn", () => {
  const conversation = { ...ENDPOINTS.find((e) => e.id === "conversation"), fields: [...CONVERSATION_FIELDS] } as EndpointSpec;
  const field = CONVERSATION_FIELDS.find((f) => f.name === "builtin_tools")!;

  it("offers the kinds you run in their own group, and sends them", async () => {
    stubGateway();
    useForms.getState().setValues("conversation", { engine: "claude", model: "" });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <TooltipProvider>
          <BuiltinToolsPicker endpoint={conversation} field={field} callerRun />
        </TooltipProvider>
      </QueryClientProvider>,
    );
    const yours = await screen.findByRole("group", { name: "Tools you run" });
    fireEvent.click(within(yours).getByRole("checkbox", { name: "Shell" }));
    expect(readValues(conversation).builtin_tools).toBe(JSON.stringify({ shell: { options: {} } }));
    expect(screen.queryByText(/left out/)).not.toBeInTheDocument();
  });
});

describe("the results", () => {
  it("shows uses, the fee inside the cost, sources as links, and each run", () => {
    render(
      <BuiltinResults
        body={{
          builtin_tool_uses: { web_search: 2 },
          builtin_tool_usd: "0.02",
          usd_cost: "0.09",
          sources: [
            { url: "https://pypi.org/project/ai-api-unified/", title: "ai-api-unified · PyPI" },
            { url: "javascript:alert(1)", title: "not a link" },
          ],
          builtin_tool_calls: [
            { id: "srvtoolu_1", kind: "web_search", ok: true, input: { query: "ai-api-unified" }, output: null, files: [] },
            {
              kind: "code_execution",
              ok: false,
              input: { code: "print(1)" },
              output: "1",
              files: [
                { mime_type: "image/png", data: "iVBORw0KGgo=", name: "plot.png" },
                { file_id: "file_9", container_id: "cntr_1" },
              ],
            },
          ],
        }}
      />,
    );
    expect(screen.getByText("Web search ×2")).toBeInTheDocument();
    expect(screen.getByText(/inside the cost/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ai-api-unified · PyPI/ })).toHaveAttribute("href", "https://pypi.org/project/ai-api-unified/");
    expect(screen.queryByRole("link", { name: /not a link/ })).not.toBeInTheDocument();
    expect(screen.getByText("not a link")).toBeInTheDocument();
    expect(screen.getByLabelText("failed")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Code execution"));
    expect(screen.getByRole("img", { name: "plot.png" })).toHaveAttribute("src", "data:image/png;base64,iVBORw0KGgo=");
    expect(screen.getByText(/stays with the provider/)).toBeInTheDocument();
  });

  // builtin_tool_usd and usd_cost read together: the gateway sends no other pricing field.
  it.each([
    [{ builtin_tool_usd: null, usd_cost: null }, /^not priced, so the call's cost is unknown$/],
    [{ builtin_tool_usd: null, usd_cost: "0.004" }, /^no tool fee$/],
    [{ builtin_tool_usd: "0.03", usd_cost: null }, /the call's cost is unknown, since the model has no price/],
  ])("words the fee from %j", (pricing, note) => {
    render(<BuiltinResults body={{ builtin_tool_uses: { web_search: 1 }, ...pricing }} />);
    expect(screen.getByTitle(/builtin_tool_usd/)).toHaveTextContent(note);
  });

  it("says nothing about the fee on an error body, which has no cost", () => {
    render(<BuiltinResults body={{ error: "provider_refused", builtin_tool_uses: { web_search: 1 } }} />);
    expect(screen.queryByTitle(/builtin_tool_usd/)).not.toBeInTheDocument();
  });

  it("draws nothing for a call that used no tools", () => {
    const { container } = render(<BuiltinResults body={{ text: "hi", usd_cost: "0.01" }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
