// Tools the page itself runs when a model calls them.
//
// The gateway is stateless and executes no tools. A turn that wants one ends
// with finish_reason "tool_use" and the calls, and the caller runs them and
// sends the results back. These run in the browser, on made-up data, so the
// loop can be watched end to end without a backend of your own.

export interface ToolSpec {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export interface ToolOutcome {
  result: Record<string, unknown>;
  is_error: boolean;
}

interface Ticket {
  status: string;
  priority: string;
  opened: string;
  assignee: string;
  summary: string;
}

const TICKETS: Record<string, Ticket> = {
  "TCK-1042": {
    status: "waiting on customer",
    priority: "high",
    opened: "2026-12-09",
    assignee: "Priya",
    summary: "CSV export times out for reports over 50,000 rows.",
  },
  "TCK-1043": {
    status: "resolved",
    priority: "low",
    opened: "2026-12-10",
    assignee: "Marco",
    summary: "Typo in the invoice footer.",
  },
  "TCK-1044": {
    status: "in progress",
    priority: "urgent",
    opened: "2026-12-11",
    assignee: "Ada",
    summary: "Single sign-on fails for accounts created before 2024.",
  },
};

export const TOOLS: ToolSpec[] = [
  {
    name: "lookup_ticket",
    description: "Look up a support ticket by its id and return its status, priority, assignee, and summary.",
    input_schema: {
      type: "object",
      properties: {
        ticket_id: { type: "string", description: "The ticket id, such as TCK-1042." },
      },
      required: ["ticket_id"],
    },
  },
  {
    name: "get_current_time",
    description: "Return the user's current local date, time, and time zone.",
    input_schema: { type: "object", properties: {} },
  },
];

/** The page's functions a form turns on: a comma list of names, in the order defined. */
export function pickedNames(raw: unknown): string[] {
  if (typeof raw !== "string") return [];
  const names = raw.split(",").map((name) => name.trim());
  return TOOLS.map((t) => t.name).filter((name) => names.includes(name));
}

export const picked = (raw: unknown): ToolSpec[] => TOOLS.filter((t) => pickedNames(raw).includes(t.name));

/** The form value with one function turned on or off. */
export function toggled(raw: unknown, name: string, on?: boolean): string {
  const names = new Set(pickedNames(raw));
  if (on ?? !names.has(name)) names.add(name);
  else names.delete(name);
  return TOOLS.map((t) => t.name)
    .filter((n) => names.has(n))
    .join(",");
}

export function has(name: string): boolean {
  return TOOLS.some((t) => t.name === name);
}

// A tool that fails still answers: is_error lets the model read the error and
// decide what to say.
export function run(name: string, input: Record<string, unknown> = {}): ToolOutcome {
  if (name === "lookup_ticket") {
    const id = String(input.ticket_id ?? "")
      .trim()
      .toUpperCase();
    const ticket = TICKETS[id];
    return ticket
      ? { result: { ticket_id: id, ...ticket }, is_error: false }
      : { result: { error: `No ticket ${id || "(empty id)"}. Known: ${Object.keys(TICKETS).join(", ")}.` }, is_error: true };
  }
  if (name === "get_current_time") {
    const now = new Date();
    return {
      result: { iso: now.toISOString(), local: now.toLocaleString(), time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      is_error: false,
    };
  }
  return { result: { error: `This page has no tool named ${name}.` }, is_error: true };
}
