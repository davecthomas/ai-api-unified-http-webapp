// What POST /v1/route decided, drawn so a reader takes it in at a glance.

import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Note, Section } from "@/components/app/Section";
import { Stat, StatGrid } from "@/components/app/Stat";
import { money } from "@/lib/format";
import type { Body } from "@/endpoints/types";

export function routeResult(body: Body) {
  if (!body.tier) return null;
  const candidates = (body.candidates as string[]) || [];
  const confidence = typeof body.confidence === "number" ? body.confidence : null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge className="text-sm">tier {String(body.tier)}</Badge>
        <span className="text-sm text-muted-foreground">
          chosen by {String(body.method)}
          {confidence !== null && ` at ${(confidence * 100).toFixed(1)}% confidence`}
          {body.classifier ? `, from ${body.classifier}` : ""}
        </span>
      </div>
      {confidence !== null && (
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary" style={{ width: `${confidence * 100}%` }} />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-muted-foreground">Candidates</span>
        {candidates.length ? (
          candidates.map((c, i) => (
            <span key={c} className="flex items-center gap-1.5">
              {i > 0 && <ArrowRight className="size-3 text-muted-foreground" />}
              <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{c}</code>
            </span>
          ))
        ) : (
          <span className="text-xs text-muted-foreground">(none)</span>
        )}
      </div>
      <Note>
        Classifying cost {money(body.usd_cost)}.{body.thinking ? ` The tier asks for thinking level ${body.thinking}.` : ""}
      </Note>
    </div>
  );
}

/** POST /v1/route/preview: which model a request would run on, and the most it could cost. */
export function previewResult(body: Body) {
  if (!body.method || !body.engine) return null;
  const confidence = typeof body.confidence === "number" ? body.confidence : null;
  const measured = body.input_token_source === "provider";
  return (
    <Section
      title={[body.engine, body.model ?? "the engine's default model"].join(" · ")}
      description={
        body.tier
          ? `tier ${String(body.tier)}, chosen by ${String(body.method)}${confidence === null ? "" : ` at ${(confidence * 100).toFixed(0)}% confidence`}`
          : "no router took part: the request names its engine, or none is configured"
      }
    >
      <StatGrid>
        <Stat label="At most" value={money(body.usd_max)} detail="input and the longest answer" tone="cost" />
        <Stat label="Input alone" value={money(body.usd_input)} />
        <Stat
          label="Input tokens"
          value={Number(body.input_tokens).toLocaleString()}
          detail={measured ? "counted by the provider" : "estimated from length"}
        />
        <Stat label="Answer limit" value={Number(body.max_output_tokens).toLocaleString()} detail="tokens" />
      </StatGrid>
      <Note>
        Nothing was answered. Previewing cost {money(body.usd_cost)}
        {body.tier && body.method === "classifier" ? ", the router's classifier" : ""}.
        {body.thinking ? ` It would run at thinking level ${String(body.thinking)}.` : ""}
      </Note>
    </Section>
  );
}
