import {
  convert,
  fileUrl,
  kindLabel,
  parseSelection,
  problems,
  prune,
  resultsOf,
  safeHref,
  serialize,
  startPick,
  toRequest,
  type ModelTools,
  type Selection,
  type ToolSpec,
} from "./builtin-tools";

const opt = (name: string, type: string, required = false) => ({ name, type, required, description: `${name} help` });

// The shapes gateway 2.1.0 reports, trimmed.
const SEARCH: ToolSpec = {
  kind: "web_search",
  runs_on: "provider",
  description: "Searches the web and cites the pages it used.",
  options: [opt("max_uses", "integer"), opt("allowed_domains", "string_list"), opt("blocked_domains", "string_list")],
  with_own_tools: true,
  beta: false,
};
const ADVISOR: ToolSpec = {
  kind: "advisor",
  runs_on: "provider",
  description: "Consults a stronger Claude model during the turn.",
  options: [opt("model", "string", true), opt("max_tokens", "integer"), opt("caching", "object")],
  with_own_tools: true,
  beta: true,
};
const SHELL: ToolSpec = {
  kind: "shell",
  runs_on: "caller",
  description: "Asks the caller to run a command.",
  options: [],
  with_own_tools: true,
  beta: false,
};
const MAPS: ToolSpec = {
  kind: "maps",
  runs_on: "provider",
  description: "Looks up places.",
  options: [opt("latitude", "number"), opt("enable_widget", "boolean")],
  with_own_tools: false,
  beta: false,
};

const tools = (specs: ToolSpec[], extra: Partial<ModelTools> = {}): ModelTools => ({
  engine: "claude",
  model: "claude-opus-5",
  specs: Object.fromEntries(specs.map((s) => [s.kind, s])),
  mcpServers: [],
  fileStores: [],
  ...extra,
});

const held = (type: string, value: string) => ({ type, value });

describe("the request's builtin_tools", () => {
  it("sends a bare kind when nothing is set", () => {
    expect(toRequest({ web_search: { options: {} } })).toEqual(["web_search"]);
  });

  it("puts max_uses and the domain lists on the entry, and every other option in options", () => {
    const selection: Selection = {
      web_search: { options: { max_uses: held("integer", "3"), allowed_domains: held("string_list", "pypi.org,\n docs.python.org ") } },
      advisor: { options: { model: held("string", "claude-opus-5"), caching: held("object", '{"type":"ephemeral"}') } },
    };
    expect(toRequest(selection)).toEqual([
      { kind: "web_search", max_uses: 3, allowed_domains: ["pypi.org", "docs.python.org"] },
      { kind: "advisor", options: { model: "claude-opus-5", caching: { type: "ephemeral" } } },
    ]);
  });

  it("leaves out blank options, an empty list included", () => {
    const selection: Selection = {
      web_search: { options: { max_uses: held("integer", " "), blocked_domains: held("string_list", " , ") } },
    };
    expect(toRequest(selection)).toEqual(["web_search"]);
  });

  it("lists MCP once per server, and file search with its store", () => {
    expect(toRequest({ mcp: { options: {}, servers: ["docs", "tickets"] }, file_search: { options: {}, store: "handbook" } })).toEqual([
      { kind: "mcp", server: "docs" },
      { kind: "mcp", server: "tickets" },
      { kind: "file_search", store: "handbook" },
    ]);
  });

  it("reads each option type", () => {
    expect(convert("boolean", "false")).toBe(false);
    expect(convert("number", "1.5")).toBe(1.5);
    expect(convert("string", "  x ")).toBe("x");
    expect(convert("boolean", "")).toBeUndefined();
  });

  it("round-trips through the form", () => {
    const selection: Selection = { web_search: { options: { max_uses: held("integer", "2") } } };
    expect(parseSelection(serialize(selection))).toEqual(selection);
    expect(serialize({})).toBe("");
    expect(parseSelection("not json")).toEqual({});
  });
});

describe("checks before sending", () => {
  it("names a required option left blank", () => {
    expect(problems({ advisor: { options: {} } }, tools([ADVISOR]))).toEqual(["Advisor needs Model."]);
  });

  it("refuses both domain lists, a URL for a domain, and a use limit under 1", () => {
    const selection: Selection = {
      web_search: {
        options: {
          max_uses: held("integer", "0"),
          allowed_domains: held("string_list", "https://pypi.org/"),
          blocked_domains: held("string_list", "example.com"),
        },
      },
    };
    const found = problems(selection, tools([SEARCH]));
    expect(found.join(" ")).toMatch(/at least 1/);
    expect(found.join(" ")).toMatch(/bare domains/);
    expect(found.join(" ")).toMatch(/not both/);
  });

  it("refuses a whole number that isn't one, and an object that isn't JSON", () => {
    const selection: Selection = {
      advisor: { options: { model: held("string", "m"), max_tokens: held("integer", "1.5"), caching: held("object", "[1]") } },
    };
    expect(problems(selection, tools([ADVISOR]))).toEqual([
      "Advisor: Max tokens must be a whole number.",
      "Advisor: Caching must be a JSON object.",
    ]);
  });

  it("says when the model lacks a kind, and when a kind can't share a turn with your own tools", () => {
    expect(problems({ web_fetch: { options: {} } }, tools([SEARCH]))[0]).toMatch(/Web fetch isn't offered on claude-opus-5/);
    expect(problems({ maps: { options: {} } }, tools([MAPS]), true)[0]).toMatch(/can't share a turn with your own tools/);
    expect(problems({ maps: { options: {} } }, tools([MAPS]), false)).toEqual([]);
  });

  it("needs a server for MCP and a store for file search", () => {
    expect(problems({ mcp: { options: {}, servers: [] }, file_search: { options: {}, store: "" } })).toEqual([
      "MCP needs at least one server.",
      "File search needs a file store.",
    ]);
  });
});

describe("a new model keeps what it offers", () => {
  it("drops kinds it lacks, caller-run kinds, and options it doesn't take", () => {
    const selection: Selection = {
      web_search: { options: { max_uses: held("integer", "2"), search_context_size: held("string", "high") } },
      web_fetch: { options: {} },
      shell: { options: {} },
    };
    const { kept, dropped } = prune(selection, tools([SEARCH, SHELL]));
    expect(kept).toEqual({ web_search: { options: { max_uses: held("integer", "2") } } });
    expect(dropped).toEqual(["Web search's Search context size", "Web fetch", "Shell"]);
  });

  it("keeps caller-run kinds on a turn, where you answer them", () => {
    const { kept, dropped } = prune({ shell: { options: {} } }, tools([SEARCH, SHELL]), true);
    expect(kept).toEqual({ shell: { options: {} } });
    expect(dropped).toEqual([]);
  });

  it("starts MCP and file search on the deployment's only server or store", () => {
    const mcp: ToolSpec = { ...SEARCH, kind: "mcp", options: [] };
    expect(startPick(mcp, tools([mcp], { mcpServers: ["docs"] }))).toEqual({ options: {}, servers: ["docs"] });
    const store: ToolSpec = { ...SEARCH, kind: "file_search", options: [] };
    expect(startPick(store, tools([store], { fileStores: ["a", "b"] }))).toEqual({ options: {}, store: "" });
  });
});

describe("what came back", () => {
  it("reads uses, sources, calls and the fee, or nothing", () => {
    expect(resultsOf({ text: "hi", usd_cost: "0.01" })).toBeNull();
    const results = resultsOf({
      builtin_tool_uses: { web_search: 2 },
      sources: [{ url: "https://pypi.org/", title: null }],
      builtin_tool_calls: [{ kind: "web_search", ok: true, input: { query: "x" }, files: [] }],
      builtin_tool_usd: "0.02",
    });
    expect(results).toMatchObject({ uses: { web_search: 2 }, fee: "0.02", cost: undefined });
    expect(results?.sources).toHaveLength(1);
  });

  it("links only http and https", () => {
    expect(safeHref("https://pypi.org/x")).toBe("https://pypi.org/x");
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("data:text/html,hi")).toBeNull();
    expect(safeHref("not a url")).toBeNull();
  });

  it("draws only raster images, from clean base64", () => {
    expect(fileUrl({ mime_type: "image/png", data: "iVBORw0KGgo=" })).toEqual({ href: "data:image/png;base64,iVBORw0KGgo=", image: true });
    expect(fileUrl({ mime_type: "image/svg+xml", data: "PHN2Zz4=" })?.image).toBe(false);
    expect(fileUrl({ mime_type: "text/csv", data: "<script>" })).toBeNull();
    expect(fileUrl({ file_id: "file_1" })).toBeNull();
  });

  it("names kinds in words", () => {
    expect(kindLabel("web_search")).toBe("Web search");
    expect(kindLabel("mcp")).toBe("MCP");
    expect(kindLabel("brand_new_kind")).toBe("Brand new kind");
  });
});
