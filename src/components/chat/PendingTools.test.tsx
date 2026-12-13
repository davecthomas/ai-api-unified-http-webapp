import { fireEvent, render, screen } from "@testing-library/react";
import { answerFor, gist, PendingTools } from "./PendingTools";
import type { ToolCall } from "./session";

const shell: ToolCall = { id: "toolu_1", name: "bash", input: { command: "ls -A" }, builtin_tool: "shell" };
const approval: ToolCall = { id: "mcpr_1", name: "search_docs", input: { q: "x" }, builtin_tool: "mcp" };
const own: ToolCall = { id: "call_1", name: "lookup_ticket", input: { id: 7 } };

describe("answering a call the page can't", () => {
  it("sends a built-in kind's output as {output}, and marks a failure", () => {
    expect(answerFor(shell, { text: "README.md\n", failed: false, approve: true })).toEqual({
      result: { output: "README.md\n" },
      is_error: false,
    });
    // Output that happens to be JSON is still the command's text.
    expect(answerFor(shell, { text: '{"a":1}', failed: true, approve: true })).toEqual({ result: { output: '{"a":1}' }, is_error: true });
  });

  it("answers an MCP approval with approve true or false", () => {
    expect(answerFor(approval, { text: "", failed: false, approve: false })).toEqual({ result: { approve: false }, is_error: false });
  });

  it("takes your own tool's JSON object as it is, and wraps anything else", () => {
    expect(answerFor(own, { text: '{"status":"open"}', failed: false, approve: true }).result).toEqual({ status: "open" });
    expect(answerFor(own, { text: "open", failed: false, approve: true }).result).toEqual({ output: "open" });
  });

  it("shows the command a person needs to run", () => {
    expect(gist({ command: "ls -A" })).toBe("ls -A");
    expect(gist({ command: ["git", "status"] })).toBe("git status");
    expect(gist({ mode: "view" })).toBe('{"mode":"view"}');
  });

  it("collects every answer in one send", () => {
    const onSubmit = vi.fn();
    render(<PendingTools calls={[shell, approval]} onSubmit={onSubmit} />);
    expect(screen.getByText("The model is waiting on you")).toBeInTheDocument();
    expect(screen.getByText("ls -A")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Shell/), { target: { value: "README.md" } });
    fireEvent.click(screen.getByRole("radio", { name: "Deny" }));
    fireEvent.click(screen.getByRole("button", { name: /Send these answers/ }));
    expect(onSubmit).toHaveBeenCalledWith({
      toolu_1: { result: { output: "README.md" }, is_error: false },
      mcpr_1: { result: { approve: false }, is_error: false },
    });
  });
});
