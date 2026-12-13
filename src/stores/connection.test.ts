// A developer's .env.development.local sets the gateway and its keys. The keys
// go only to that gateway: a ?base= pointing elsewhere starts with the dev keys.

const LOCAL = "https://gateway.example";

async function fresh(search = "") {
  window.history.replaceState(null, "", `/${search}`);
  vi.resetModules();
  return (await import("./connection")).useConnection.getState();
}

describe("connection defaults", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubEnv("VITE_BASE_URL", LOCAL);
    vi.stubEnv("VITE_API_KEY", "file-key");
    vi.stubEnv("VITE_ADMIN_KEY", "file-admin");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    window.history.replaceState(null, "", "/");
  });

  it("starts at the file's gateway with the file's keys", async () => {
    const state = await fresh();
    expect(state.baseUrl).toBe(LOCAL);
    expect(state.apiKey).toBe("file-key");
    expect(state.adminKey).toBe("file-admin");
  });

  it("keeps the file's keys away from a ?base= elsewhere", async () => {
    const state = await fresh("?base=http://localhost:8080");
    expect(state.baseUrl).toBe("http://localhost:8080");
    expect(state.apiKey).toBe("local-dev-key");
    expect(state.adminKey).toBe("local-admin-key");
  });

  it("gives the file's keys to a ?base= naming the same gateway", async () => {
    const state = await fresh(`?base=${LOCAL}/`);
    expect(state.apiKey).toBe("file-key");
  });

  it("falls back to the dev defaults with no file", async () => {
    vi.unstubAllEnvs();
    vi.stubEnv("VITE_BASE_URL", "");
    vi.stubEnv("VITE_API_KEY", "");
    vi.stubEnv("VITE_ADMIN_KEY", "");
    const state = await fresh();
    expect(state.baseUrl).toBe("http://localhost:8080");
    expect(state.apiKey).toBe("local-dev-key");
  });
});
