import { wordMatch } from "./voice";

describe("wordMatch", () => {
  it("is 1 for the same words regardless of case and punctuation", () => {
    expect(wordMatch("Hello, world!", "hello world")).toBe(1);
  });
  it("tolerates a dropped word", () => {
    expect(wordMatch("the quick brown fox", "the brown fox")).toBe(0.75);
  });
  it("is 0 for an empty original", () => {
    expect(wordMatch("", "anything")).toBe(0);
  });
});
