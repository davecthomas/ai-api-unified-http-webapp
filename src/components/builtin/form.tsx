// What a form with a builtin_tools field needs from the built-in tools code:
// the request field built from the form's choice, a check before sending,
// and the results drawn after the answer.

import type { ReactNode } from "react";
import { BuiltinResults } from "./BuiltinResults";
import { cachedTools, parseSelection, problems, resultsOf, toRequest } from "@/lib/builtin-tools";
import type { Body, Values } from "@/endpoints/types";

/** Moves the form's choice into the body as the request's builtin_tools, or leaves it out. */
export function withBuiltinTools(values: Values, body: Body): Body {
  const tools = toRequest(parseSelection(values.builtin_tools));
  delete body.builtin_tools;
  if (tools.length) body.builtin_tools = tools;
  return body;
}

/** Why the chosen tools would be refused, checked against the model's list when the page has it. */
export function checkBuiltinTools(values: Values, ownTools = false): string | null {
  const selection = parseSelection(values.builtin_tools);
  if (!Object.keys(selection).length) return null;
  const tools = cachedTools(String(values.engine ?? "").trim(), String(values.model ?? "").trim());
  const issues = problems(selection, tools, ownTools);
  return issues.length ? `Built-in tools: ${issues.join(" ")}` : null;
}

export function builtinAfter(body: Body): ReactNode | void {
  if (resultsOf(body)) return <BuiltinResults body={body} />;
}
