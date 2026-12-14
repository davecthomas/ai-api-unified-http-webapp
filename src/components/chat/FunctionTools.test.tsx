// Your functions: a card for each of the page's samples, a turn that offers
// only the ones that are on, and a starter message that turns its function on.

import { fireEvent, render, screen } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FunctionTools } from "./FunctionTools";
import { Composer } from "./Composer";
import { buildPayload } from "./session";
import { CONVERSATION_FIELDS } from "@/screens/conversation";
import { ENDPOINTS } from "@/endpoints/registry";
import { pickedNames, toggled } from "@/lib/tools";
import { readValues, useForms } from "@/stores/forms";
import type { EndpointSpec } from "@/endpoints/types";

const conversation = { ...ENDPOINTS.find((e) => e.id === "conversation"), fields: [...CONVERSATION_FIELDS] } as EndpointSpec;
const names = (body: Record<string, unknown>) => ((body.tools as { name: string }[] | undefined) ?? []).map((t) => t.name);

beforeEach(() => useForms.setState({ forms: {} }));

describe("the page's functions", () => {
  it("keeps the names that are on, in their own order", () => {
    expect(pickedNames("get_current_time, lookup_ticket, nope")).toEqual(["lookup_ticket", "get_current_time"]);
    expect(pickedNames(null)).toEqual([]);
    expect(toggled("lookup_ticket", "get_current_time")).toBe("lookup_ticket,get_current_time");
    expect(toggled("lookup_ticket,get_current_time", "lookup_ticket")).toBe("get_current_time");
    expect(toggled("lookup_ticket", "lookup_ticket", true)).toBe("lookup_ticket");
  });

  it("draws a card for each, and a turn offers only those that are on", () => {
    render(<FunctionTools spec={conversation} />);
    const ticket = screen.getByRole("checkbox", { name: "Look up a ticket" });
    expect(ticket).toHaveAttribute("aria-checked", "false");
    expect(names(buildPayload(conversation, {}))).toEqual([]);
    fireEvent.click(ticket);
    expect(ticket).toHaveAttribute("aria-checked", "true");
    expect(names(buildPayload(conversation, {}))).toEqual(["lookup_ticket"]);
    fireEvent.click(screen.getByRole("checkbox", { name: "Current time" }));
    expect(names(buildPayload(conversation, {}))).toEqual(["lookup_ticket", "get_current_time"]);
  });

  it("turns a starter's function on when the starter is picked", () => {
    render(
      <TooltipProvider>
        <Composer spec={conversation} busy={false} onSend={() => {}} />
      </TooltipProvider>,
    );
    expect(screen.queryByText("Page tools")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Look up a ticket" }));
    expect(readValues(conversation).page_tools).toBe("lookup_ticket");
    expect(readValues(conversation).message).toMatch(/TCK-1042/);
  });
});
