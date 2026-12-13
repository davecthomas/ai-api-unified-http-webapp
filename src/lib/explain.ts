// One sentence on the failures a reader most often needs explained.

export function explain(status: number, text: string): string {
  if (status === 401) return "The credential was missing, wrong, expired, or revoked. Check the keys under Connection.";
  if (status === 403 && text.includes("builtin_tool_denied"))
    return "The deployment turns this built-in tool off. Its allow and deny lists (config/models.json, completions.builtin_tools) name the pattern that denied it; an operator changes them.";
  if (status === 403 && text.includes("model_denied")) return "The deployment denies the model named here, such as an advisor's model.";
  if (status === 403 && /user token does not allow the advisor/i.test(text))
    return "This user token's models list leaves out the advisor's model. Pick an advisor model the token allows, or use a client key.";
  if (status === 403 && /run grant|grant's turn/i.test(text) && /built-?in/i.test(text))
    return "A run grant's turns can't use built-in tools: web fetch would read any URL the conversation names, past the run's sandbox.";
  if (status === 502 && text.includes("turn_paused"))
    return "The provider paused its tool run, and a completion can't be resumed. Send it as a conversation turn, which can continue it.";
  if (status === 422 && text.includes("provider_refused"))
    return "The model declined to answer. Any pages it read and tools it ran are listed below.";
  if (status === 400 && /built-?in tool|builtin_tool/i.test(text))
    return "The model lacks this built-in tool or option, or the mix isn't allowed: on Gemini, maps and file search each need a call of their own and can't share a turn with your own tools. The detail says which.";
  if (status === 403 && text.includes("admin")) return "This route needs an admin key (HTTP_ADMIN_KEYS), not a client key.";
  if (status === 403)
    return "The credential is valid but does not open this route. It may be a user token without the capability, or a grant key off the turn route.";
  if (status === 400 && text.includes("invalid_tags")) return "The gateway refused a tag. Fix it under Acting as.";
  if (status === 400 && text.includes("treaming"))
    return "Either these fields do not apply to a stream, or PII redaction is on in the gateway's middleware. The library refuses to stream while redaction is on.";
  if (status === 503 && /redis|rollup|grant|profile|secret/i.test(text))
    return "This feature needs HTTP_REDIS_URL (and, for profiles, HTTP_SECRET_BACKEND) on the gateway.";
  if (status === 429) return "Rate limited. Retry-After says when to try again.";
  if (/needs a model/i.test(text))
    return "This engine has no default model: name one (for azure-openai, the deployment's name). From library 4.12.0 the gateway answers this with a 400.";
  if (status === 400 && text.includes("provider_rejected_request"))
    return "The provider refused the request as sent. The detail quotes its reason.";
  // The gateway's own checks answer with a bare detail and no error code.
  if (status === 400 && !hasErrorCode(text))
    return "The gateway's own checks refused the request before any provider call. The detail says what to change.";
  return "";
}

function hasErrorCode(text: string): boolean {
  try {
    const body: unknown = JSON.parse(text);
    return Boolean(body && typeof body === "object" && typeof (body as Record<string, unknown>).error === "string");
  } catch {
    return false;
  }
}
