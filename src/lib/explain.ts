// One sentence on the failures a reader most often needs explained.
//
// From gateway 2.5.0 every error body is {"error": "<code>", "detail": ...},
// a 422 included, so this branches on the code. The detail is a sentence for
// a person and can change; it is read only to tell apart causes that share
// one of the general codes.

import { parseJson } from "@/lib/format";

/** The gateway's error code, or "" for a body that is not its own. */
export function errorCode(text: string): string {
  const body = parseJson<Record<string, unknown>>(text);
  if (!body || typeof body !== "object") return "";
  const { error } = body;
  if (typeof error === "string") return error;
  // OpenAI-compatible routes answer in OpenAI's format, an object.
  const code = (error as Record<string, unknown> | null | undefined)?.code;
  return typeof code === "string" ? code : "";
}

const BY_CODE: Record<string, string> = {
  unauthorized: "The credential was missing, wrong, expired, or revoked. Check the keys under Connection.",
  builtin_tool_denied:
    "The deployment turns this built-in tool off. Its allow and deny lists (config/models.json, completions.builtin_tools) name the pattern that denied it; an operator changes them.",
  model_denied: "The deployment denies the model named here, such as an advisor's model.",
  model_retired: "The provider has shut this model down. The detail names its replacement when there is one.",
  turn_paused:
    "The provider paused its tool run, and a completion can't be resumed. Send it as a conversation turn, which can continue it.",
  provider_refused: "The model declined to answer. Any pages it read and tools it ran are listed below.",
  provider_rejected_request: "The provider refused the request as sent. The detail quotes its reason.",
  provider_not_configured:
    "The gateway has no key for this engine's provider, so nothing was sent. Pick another engine, or have an operator add the key.",
  provider_dependency_unavailable: "The gateway was installed without this provider's package. An operator installs it.",
  provider_timeout: "The provider took longer than request_timeout_seconds. Raise it, or leave it to the default.",
  structured_response_token_limit:
    "The answer was cut off at max_response_tokens before the JSON was whole. It may still have been billed. Raise the limit.",
  guardrail_blocked:
    "One of the deployment's guardrail checks stopped this. guardrail_check names it, and guardrail_direction says whether it read the request or the answer.",
  invalid_tags: "The gateway refused a tag. Fix it under Acting as.",
  rate_limited: "Rate limited. Retry-After says when to try again.",
  request_too_large: "The request is larger than the gateway accepts. Attach smaller files, or send a stored file by its artifact id.",
  run_grant_spend_limit: "The run grant has spent its limit. Issue another grant to go on.",
  run_grant_conflict: "A live grant for this run already has other terms. Revoke it, or use another run id.",
  run_grant_turn_in_flight: "This run grant already has a turn running. Wait for it to finish.",
  run_grant_store_unavailable: "Run grants need HTTP_REDIS_URL on the gateway.",
  cost_rollup_unavailable: "Cost rollups need HTTP_REDIS_URL on the gateway.",
  secret_store_not_configured: "Model profiles need HTTP_SECRET_BACKEND on the gateway.",
  secret_store_unavailable: "The gateway could not reach its secret store. Try again shortly.",
  model_profile_not_found: "This key registered no profile with that id. X-Model-Profile is set under Acting as.",
  credential_unavailable: "The profile names a provider key that is missing or unreadable in the gateway's secret store.",
  artifact_not_found: "No file with that id under this credential. A file belongs to the caller that made it, and expires.",
  method_not_allowed: "This gateway does not have the route in this form. It may be older than the console expects.",
};

// Speech that stops before its text does is an error from gateway 3.10.0. The
// audio already made is billed, so the failure has a cost.
function speechEnded(code: string, text: string): string {
  if (code === "provider_refused")
    return "The provider refused to speak this text, or to finish it. Any audio it had made is billed. Change the wording and send it again.";
  if (code === "stream_failed")
    return "The speech was cut off, so what you heard is not the whole text. The audio already made is kept here, and it is billed.";
  if (code === "provider_error" && /ended the speech early|incomplete/i.test(text))
    return "The provider stopped before the end of the text, so the gateway sent no clip. The audio it had made is billed. Send it again, or send less text at once.";
  return "";
}

export function explain(status: number, text: string, { speech = false } = {}): string {
  const code = errorCode(text);
  const ended = speech && speechEnded(code, text);
  if (ended) return ended;
  if (BY_CODE[code]) return BY_CODE[code];
  if (code === "forbidden" || (status === 403 && !code)) return forbidden(text);
  if (code === "service_unavailable" || (status === 503 && !code)) return unavailable(text);
  if (code === "invalid_request" || (status === 400 && !code)) return invalid(status, text);
  if (code === "not_found" && /batch/i.test(text))
    return "A batch id works only for the app that submitted it, with the engine it ran on. Ids from before gateway 3.0.0 no longer work.";
  if (status === 401) return BY_CODE.unauthorized;
  if (status === 429) return BY_CODE.rate_limited;
  return "";
}

function forbidden(text: string): string {
  if (/user token does not allow the advisor/i.test(text))
    return "This user token's models list leaves out the advisor's model. Pick an advisor model the token allows, or use a client key.";
  if (/run grant|grant's turn/i.test(text) && /built-?in/i.test(text))
    return "A run grant's turns can't use built-in tools: web fetch would read any URL the conversation names, past the run's sandbox.";
  if (/admin/i.test(text)) return "This route needs an admin key (HTTP_ADMIN_KEYS), not a client key.";
  return "The credential is valid but does not open this route. It may be a user token without the capability, or a grant key off the turn route.";
}

function unavailable(text: string): string {
  if (text.includes("HTTP_USER_TOKEN_SECRETS"))
    return "The gateway signs batch ids and user tokens with HTTP_USER_TOKEN_SECRETS, and it is not set on this deployment.";
  if (/redis|rollup|grant|profile|secret/i.test(text))
    return "This feature needs HTTP_REDIS_URL (and, for profiles, HTTP_SECRET_BACKEND) on the gateway.";
  return "";
}

function invalid(status: number, text: string): string {
  if (status === 422)
    return "The gateway refused the request's shape before any provider call. The detail lists each field and what is wrong with it.";
  if (/needs a model/i.test(text)) return "This engine has no default model: name one (for azure-openai, the deployment's name).";
  if (/built-?in tool|builtin_tool/i.test(text))
    return "The model lacks this built-in tool or option, or the mix isn't allowed: on Gemini, maps and file search each need a call of their own and can't share a turn with your own tools. The detail says which.";
  if (/purpose/i.test(text) && /user token|run grant|grant key/i.test(text))
    return "Only the gateway's API key may state a purpose. Clear it under Acting as, or go back to the API key.";
  if (/router|route_floor|route_ceiling|'?pin'?\b/i.test(text))
    return "Tier settings and pin act on routed calls: use engine auto, on a deployment whose models file has a router.";
  if (/stream/i.test(text))
    return "Either these fields do not apply to a stream, or PII redaction is on in the gateway's middleware. The library refuses to stream while redaction is on.";
  return "The gateway's own checks refused the request before any provider call. The detail says what to change.";
}
