// One sentence on the failures a reader most often needs explained.

export function explain(status: number, text: string): string {
  if (status === 401) return "The credential was missing, wrong, expired, or revoked. Check the keys under Connection.";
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
  return "";
}
