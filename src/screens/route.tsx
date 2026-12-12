// What POST /v1/route decided, drawn so a reader takes it in at a glance.

import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Note } from "@/components/app/Section";
import { usd } from "@/lib/format";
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
        Classifying cost {usd(body.usd_cost) || "$0"}.{body.thinking ? ` The tier asks for thinking level ${body.thinking}.` : ""}
      </Note>
    </div>
  );
}
