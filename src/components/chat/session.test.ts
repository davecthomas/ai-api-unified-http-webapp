import { ENDPOINTS } from "@/endpoints/registry";
import { CONVERSATION_FIELDS } from "@/screens/conversation";
import { useForms } from "@/stores/forms";
import { buildPayload, DEFAULT_SYSTEM } from "./session";
import type { EndpointSpec } from "@/endpoints/types";

// The screen supplies the fields, as it does when it renders.
const conversation = { ...ENDPOINTS.find((e) => e.id === "conversation"), fields: [...CONVERSATION_FIELDS] } as EndpointSpec;

beforeEach(() => useForms.setState({ forms: {} }));

describe("a turn's body", () => {
  it("sends the form's system prompt", () => {
    expect(buildPayload(conversation, {}).system_prompt).toBe("You are terse.");
  });

  // The gateway requires system_prompt, and Bedrock refuses an empty one.
  it("sends the library's default when the system prompt is blank", () => {
    useForms.getState().setValue("conversation", "system_prompt", "  ");
    expect(buildPayload(conversation, {}).system_prompt).toBe(DEFAULT_SYSTEM);
  });

  it("lets an override's system prompt win", () => {
    expect(buildPayload(conversation, { system_prompt: "Use the tools." }).system_prompt).toBe("Use the tools.");
  });
});
