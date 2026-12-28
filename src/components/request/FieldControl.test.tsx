import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { EndpointForm } from "./EndpointForm";
import { ENDPOINTS } from "@/endpoints/registry";
import { readValues, useForms } from "@/stores/forms";
import { useConnection } from "@/stores/connection";
import type { EndpointSpec } from "@/endpoints/types";

const endpoint = (id: string) => ENDPOINTS.find((e) => e.id === id) as EndpointSpec;

function renderForm(id: string) {
  // No gateway here: catalogue queries fail quietly and pickers show what they hold.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <EndpointForm endpoint={endpoint(id)} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => useForms.setState({ forms: {} }));

describe("pickers", () => {
  it("labels fields in words, with the API name beside them", () => {
    renderForm("grant-issue");
    expect(screen.getByText("Spend limit (USD)")).toBeInTheDocument();
    expect(screen.getByText("spend_limit_usd")).toBeInTheDocument();
  });

  it("fills the fields a choice carries: a period sets both dates", () => {
    renderForm("costs");
    fireEvent.click(screen.getByRole("radio", { name: "Today" }));
    const values = readValues(endpoint("costs"));
    const today = new Date().toISOString().slice(0, 10);
    expect(values).toMatchObject({ from: today, to: today, period: "today" });
  });

  it("an image size sets width and height", () => {
    renderForm("images");
    fireEvent.click(screen.getByRole("radio", { name: /Widescreen/ }));
    expect(readValues(endpoint("images"))).toMatchObject({ width: 1792, height: 1024 });
  });

  it("one-click values fill a typed field", () => {
    renderForm("grant-issue");
    fireEvent.click(screen.getByRole("button", { name: "$0.25" }));
    expect(readValues(endpoint("grant-issue")).spend_limit_usd).toBe("0.25");
  });

  it("a template replaces a long field's text and fills its partner", () => {
    renderForm("structured");
    fireEvent.click(screen.getByRole("button", { name: "Sentiment" }));
    expect(String(readValues(endpoint("structured")).response_schema)).toContain('"sentiment"');
    // A schema template brings its prompt, so the pair works as it stands.
    expect(String(readValues(endpoint("structured")).prompt)).toMatch(/^Classify:/);
  });

  it("several values from a known set are held one per line", () => {
    renderForm("user-token");
    fireEvent.click(screen.getByRole("checkbox", { name: /Images/ }));
    expect(readValues(endpoint("user-token")).capabilities).toEqual(["completions", "embeddings", "images", "speech"]);
  });

  it("a row of buttons highlights an empty-valued choice", () => {
    renderForm("completions");
    // Thinking sits under More options, collapsed; the open form shows it.
    fireEvent.click(screen.getByText("More options"));
    expect(screen.getAllByRole("radio", { name: "Default" }).some((el) => el.getAttribute("aria-checked") === "true")).toBe(true);
  });
});

describe("speech model (gateway 1.46.0)", () => {
  const caps = (emotion: boolean) => ({
    supports_ssml: false,
    supports_streaming: true,
    supports_emotion_control: emotion,
    min_speaking_rate: 0.25,
    max_speaking_rate: emotion ? 4 : 1.5,
  });
  const models = [
    { name: "tts-1-hd", display_name: "OpenAI High Definition TTS model", is_default: true, capabilities: caps(false) },
    { name: "gpt-4o-mini-tts", display_name: "GPT-4o Mini TTS model", capabilities: caps(true) },
  ];
  const catalogue = (model: string, extra: object = {}) => ({
    engine: "openai",
    model,
    models,
    default_model: "tts-1-hd",
    model_selectable: true,
    default_voice_id: "alloy",
    default_audio_format: "mp3_24000",
    voices: [{ voice_id: "alloy", voice_name: "Alloy" }],
    audio_formats: [{ key: "mp3_24000", description: "MP3", sample_rate_hz: 24000 }],
    capabilities: caps(model === "gpt-4o-mini-tts"),
    ...extra,
  });

  // Each model's catalogue is already loaded, as the gateway would answer it.
  function renderSpeech(extra: object = {}) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
    const base = useConnection.getState().baseUrl.trim().replace(/\/$/, "");
    client.setQueryData(["voices", base, "", "", "", false], catalogue("tts-1-hd", extra));
    client.setQueryData(["voices", base, "", "tts-1-hd", "", false], catalogue("tts-1-hd", extra));
    client.setQueryData(["voices", base, "", "gpt-4o-mini-tts", "", false], catalogue("gpt-4o-mini-tts", extra));
    return render(
      <QueryClientProvider client={client}>
        <TooltipProvider>
          <EndpointForm endpoint={endpoint("speech")} />
        </TooltipProvider>
      </QueryClientProvider>,
    );
  }

  it("offers the engine's models by name, and sends the one picked", () => {
    renderSpeech();
    expect(screen.getByRole("radio", { name: /Default.*High Definition TTS/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /GPT-4o Mini TTS/ }));
    expect(readValues(endpoint("speech")).model).toBe("gpt-4o-mini-tts");
  });

  it("warns about an emotion for a model without emotion control, and not for one with it", () => {
    renderSpeech();
    fireEvent.click(screen.getByRole("radio", { name: /^High Definition TTS/ }));
    expect(screen.getByText(/The tts-1-hd model \(openai\) reports no emotion control/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /GPT-4o Mini TTS/ }));
    expect(screen.queryByText(/reports no emotion control/)).not.toBeInTheDocument();
  });

  it("narrows the speaking rate to what the chosen model accepts", () => {
    renderSpeech();
    fireEvent.click(screen.getByRole("radio", { name: /^High Definition TTS/ }));
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuemax", "1.5");
    fireEvent.click(screen.getByRole("radio", { name: /GPT-4o Mini TTS/ }));
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuemax", "4");
  });

  it("leaves the model out where the engine takes it from the voice", () => {
    useForms.setState({ forms: { speech: { model: "tts-1-hd" } } });
    renderSpeech({ model_selectable: false });
    expect(screen.queryByText("Speech model")).not.toBeInTheDocument();
    // A model held from another gateway is cleared, so it is not sent and refused.
    expect(readValues(endpoint("speech")).model).toBeFalsy();
  });
});

describe("speech model on an older gateway", () => {
  it("is left out when the catalogue offers no models", () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
    const base = useConnection.getState().baseUrl.trim().replace(/\/$/, "");
    client.setQueryData(["voices", base, "", "", "", false], { engine: "openai", voices: [], audio_formats: [], capabilities: {} });
    render(
      <QueryClientProvider client={client}>
        <TooltipProvider>
          <EndpointForm endpoint={endpoint("speech")} />
        </TooltipProvider>
      </QueryClientProvider>,
    );
    expect(screen.queryByText("Speech model")).not.toBeInTheDocument();
  });
});

describe("clearing a typed field", () => {
  it("empties an optional box in one click, sends nothing, and leaves the cursor there", () => {
    renderForm("speech");
    const box = screen.getByLabelText("Emotion");
    fireEvent.click(screen.getByRole("button", { name: "cheerful and upbeat" }));
    fireEvent.change(box, { target: { value: "tired and grumpy" } });
    expect(readValues(endpoint("speech")).emotion_prompt).toBe("tired and grumpy");
    fireEvent.click(screen.getByRole("button", { name: "Clear Emotion" }));
    expect(readValues(endpoint("speech")).emotion_prompt).toBeNull();
    expect(box).toHaveFocus();
    // Nothing left to clear, so the button goes until there is.
    expect(screen.queryByRole("button", { name: "Clear Emotion" })).not.toBeInTheDocument();
  });

  it("clears a long optional box the same way", () => {
    renderForm("openai-chat");
    fireEvent.click(screen.getByRole("button", { name: /More options/ }));
    fireEvent.click(screen.getByRole("button", { name: "Weather" }));
    expect(String(readValues(endpoint("openai-chat")).tools)).toContain("get_weather");
    fireEvent.click(screen.getByRole("button", { name: "Clear Tools" }));
    expect(readValues(endpoint("openai-chat")).tools).toBeNull();
  });

  it("offers no clear button on a required field", () => {
    renderForm("grant-issue");
    expect(readValues(endpoint("grant-issue")).spend_limit_usd).toBe("0.05");
    expect(screen.queryByRole("button", { name: /^Clear Spend limit/ })).not.toBeInTheDocument();
  });
});
