import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Workspace } from "./Workspace";
import { ENDPOINTS } from "@/endpoints/registry";
import { pane } from "@/stores/response";
import type { EndpointSpec } from "@/endpoints/types";

const endpoint = (id: string) => ENDPOINTS.find((e) => e.id === id) as EndpointSpec;

// jsdom lays nothing out, so the workspace measures 0 px wide: the narrow,
// switched layout a phone gets.
function renderWorkspace(id: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <Workspace endpoint={endpoint(id)} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

const sent = () =>
  act(() => {
    pane.reset();
    pane.request({ method: "POST", path: "/v1/completions", body: null, curl: "" });
    pane.write("pending", "POST /v1/completions …", "");
  });

beforeEach(() => pane.clear());

describe("a narrow workspace", () => {
  it("shows the request and the response as two views behind a switch", () => {
    renderWorkspace("completions");
    expect(screen.getByRole("tab", { name: /Request/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /Response/ })).toHaveAttribute("aria-selected", "false");
    fireEvent.click(screen.getByRole("tab", { name: /Response/ }));
    expect(screen.getByRole("tab", { name: /Response/ })).toHaveAttribute("aria-selected", "true");
  });

  it("moves to the response when a form is sent", () => {
    renderWorkspace("completions");
    sent();
    expect(screen.getByRole("tab", { name: /Response/ })).toHaveAttribute("aria-selected", "true");
  });

  it("moves to the response when a request cannot be built", () => {
    renderWorkspace("completions");
    act(() => {
      pane.reset();
      pane.write("err", "Request not sent", "Could not build the request");
    });
    expect(screen.getByRole("tab", { name: /Response/ })).toHaveAttribute("aria-selected", "true");
  });

  it("stays on a screen that shows its own results, and marks the response new", () => {
    renderWorkspace("conversation");
    sent();
    expect(screen.getByRole("tab", { name: /Workspace/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("new")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Response/ }));
    expect(screen.queryByLabelText("new")).not.toBeInTheDocument();
  });
});
