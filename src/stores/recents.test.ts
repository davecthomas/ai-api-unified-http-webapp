import { noteRecents, useRecents } from "./recents";

beforeEach(() => useRecents.getState().clear());

const kinds = () => useRecents.getState().items.map((r) => [r.kind, r.id]);

describe("noteRecents", () => {
  it("keeps every image a response references", () => {
    noteRecents("images", { artifacts: [{ artifact_id: "img-1" }, { artifact_id: "img-2" }] }, { prompt: "a red bicycle" });
    expect(kinds()).toEqual([
      ["artifact", "img-2"],
      ["artifact", "img-1"],
    ]);
    expect(useRecents.getState().items[0].label).toBe("image · a red bicycle");
  });

  it("keeps a batch with the engine and model its status calls need", () => {
    noteRecents("batch-submit", { batch_id: "msgbatch_1" }, { engine: "claude", model: "claude-haiku-5-5", requests: [{}, {}] });
    expect(useRecents.getState().items[0]).toMatchObject({
      kind: "batch",
      id: "msgbatch_1",
      label: "claude · claude-haiku-5-5 · 2 rows",
      fills: { engine: "claude", model: "claude-haiku-5-5" },
    });
  });

  it("keeps a run, a user, and a profile from what was sent", () => {
    noteRecents("grant-issue", { run_id: "run-7", spend_limit_usd: "0.05" });
    noteRecents("user-token", { user_id: "user-9" }, { capabilities: ["speech"] });
    noteRecents("profile-put", {}, { profile_id: "p-1" });
    expect(kinds()).toEqual([
      ["profile", "p-1"],
      ["user", "user-9"],
      ["run", "run-7"],
    ]);
  });

  it("moves a repeated ID to the front instead of listing it twice", () => {
    noteRecents("speech", { artifact: { artifact_id: "a" } });
    noteRecents("speech", { artifact: { artifact_id: "b" } });
    noteRecents("speech", { artifact: { artifact_id: "a" } });
    expect(kinds()).toEqual([
      ["artifact", "a"],
      ["artifact", "b"],
    ]);
  });

  it("ignores routes that hand back nothing addressable", () => {
    noteRecents("completions", { text: "hi" });
    noteRecents("images", null);
    expect(kinds()).toEqual([]);
  });
});
