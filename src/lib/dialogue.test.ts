import { dialogueProblem, MAX_CHARACTERS, speakersOf, toDialogueRequest } from "./dialogue";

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
