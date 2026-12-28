import {
  addSpeaker,
  dialogueProblem,
  MAX_CHARACTERS,
  removeSpeaker,
  renameSpeaker,
  roster,
  setVoice,
  speakersOf,
  spokenText,
  toDialogueRequest,
} from "./dialogue";

const script = (turns: object[], speaker_voices: Record<string, string> = {}) => JSON.stringify({ turns, speaker_voices });
const TWO = { Maya: "Kore", Leo: "Puck" };

describe("a dialogue as the gateway takes it", () => {
  it("lists speakers in the order they first speak", () => {
    expect(
      speakersOf({
        turns: [
          { speaker: "Leo", text: "a" },
          { speaker: " Maya ", text: "b" },
          { speaker: "Leo", text: "c" },
        ],
        speaker_voices: {},
      }),
    ).toEqual(["Leo", "Maya"]);
  });

  it("drops blank lines, blank styles, and voices of people who say nothing", () => {
    const raw = script(
      [
        { speaker: " Maya ", text: "Hello.", style: " " },
        { speaker: "Leo", text: "  " },
      ],
      TWO,
    );
    expect(toDialogueRequest(raw)).toEqual({ turns: [{ speaker: "Maya", text: "Hello." }], speaker_voices: { Maya: "Kore" } });
  });

  it("names what the gateway would refuse", () => {
    const line = { speaker: "Maya", text: "Hi." };
    expect(dialogueProblem("not json")).toMatch(/at least one line/);
    expect(dialogueProblem(script([{ speaker: " ", text: "Hi." }]))).toMatch(/needs a speaker/);
    expect(dialogueProblem(script([line, { speaker: "Leo", text: "Hey." }], { Maya: "Kore" }))).toBe("Choose a voice for Leo.");
    expect(dialogueProblem(script([line, { speaker: "Leo", text: "Hey." }], TWO), 1)).toMatch(/at most 1/);
    expect(dialogueProblem(script([{ ...line, text: "a".repeat(MAX_CHARACTERS + 1) }], TWO))).toMatch(/the limit is 20,000/);
    expect(dialogueProblem(script([line, { speaker: "Leo", text: "Hey." }], TWO), 2)).toBeNull();
  });
});

describe("editing the speakers", () => {
  const talk = {
    turns: [
      { speaker: "Maya", text: "Hi." },
      { speaker: "Leo", text: "Hey." },
    ],
    speaker_voices: { ...TWO },
  };

  it("renames a speaker on every line and keeps their voice and place", () => {
    const next = renameSpeaker(talk, "Maya", " Ana ");
    expect(next.turns.map((t) => t.speaker)).toEqual(["Ana", "Leo"]);
    expect(Object.entries(next.speaker_voices)).toEqual([
      ["Ana", "Kore"],
      ["Leo", "Puck"],
    ]);
    expect(renameSpeaker(talk, "Maya", "Leo")).toBe(talk);
    expect(renameSpeaker(talk, "Maya", " ")).toBe(talk);
  });

  it("adds a speaker with a voice nobody has, and a line to fill in", () => {
    const next = addSpeaker(talk, ["Kore", "Puck", "Zephyr"]);
    expect(next.speaker_voices).toEqual({ ...TWO, "Speaker 3": "Zephyr" });
    expect(next.turns.at(-1)).toEqual({ speaker: "Speaker 3", text: "" });
  });

  it("gives a removed speaker's lines to the first one left", () => {
    const next = removeSpeaker(talk, "Maya");
    expect(next).toEqual({
      turns: [
        { speaker: "Leo", text: "Hi." },
        { speaker: "Leo", text: "Hey." },
      ],
      speaker_voices: { Leo: "Puck" },
    });
    expect(removeSpeaker(next, "Leo")).toBe(next);
  });

  it("changes one voice, and lists someone only the lines name", () => {
    expect(setVoice(talk, "Leo", "Zephyr").speaker_voices).toEqual({ Maya: "Kore", Leo: "Zephyr" });
    expect(roster({ ...talk, turns: [...talk.turns, { speaker: "Zoe", text: "" }] })).toEqual(["Maya", "Leo", "Zoe"]);
    expect(spokenText(JSON.stringify(talk))).toBe("Hi. Hey.");
  });
});
