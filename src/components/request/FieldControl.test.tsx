import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { EndpointForm } from "./EndpointForm";
import { ENDPOINTS } from "@/endpoints/registry";
import { readValues, useForms } from "@/stores/forms";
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
