// What the Spend and Access tabs draw after a successful call. They show the
// rollup as a table, and a way to switch the console onto a credential it just
// minted.

import { KeyRound, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/app/DataTable";
import { Note, Section } from "@/components/app/Section";
import { usd } from "@/lib/format";
import { useConnection } from "@/stores/connection";
import { useUi } from "@/stores/ui";
import type { Body } from "@/endpoints/types";

interface Group {
  key: string;
  requests: number;
  failed: number;
  unpriced_requests: number;
  /** From gateway 2.3.0: requests priced from estimated tokens. */
  estimated_requests?: number;
  input_tokens: number;
  output_tokens: number;
  usd: string;
}

export function costTable(body: Body) {
  const groups = body.groups as Group[] | undefined;
  if (!groups) return null;
  const rows = [...groups].sort((a, b) => Number(b.usd) - Number(a.usd));
  const total = { key: "total", ...(body.total as Omit<Group, "key">) };
  const columns: Column<Group>[] = [
    { label: String(body.group_by), value: (g) => (g.key === "total" ? <strong>total</strong> : <code className="text-xs">{g.key}</code>) },
    { label: "requests", value: (g) => g.requests, numeric: true },
    { label: "failed", value: (g) => g.failed, numeric: true },
    { label: "unpriced", value: (g) => g.unpriced_requests, numeric: true },
    { label: "estimated", value: (g) => g.estimated_requests ?? "—", numeric: true },
    { label: "input tokens", value: (g) => Number(g.input_tokens).toLocaleString(), numeric: true },
    { label: "output tokens", value: (g) => Number(g.output_tokens).toLocaleString(), numeric: true },
    { label: "spend", value: (g) => usd(g.usd) || "$0", numeric: true },
  ];
  return (
    <Section title={`Spend by ${body.group_by}`} description={`${body.from} to ${body.to}, UTC days`}>
      <DataTable columns={columns} rows={rows.length ? [...rows, total] : []} empty="No spend in this range." />
      <Note>
        Counted once per request from its ai_api_request_cost event, a second after it ends. The user is the caller id after the key's
        label; team and project come from X-Team-Id and X-Project-Id. Estimated counts requests priced from estimated tokens, a stream left
        before the provider reported usage; their cost is in spend. Tags are not a rollup dimension. To see customers and projects here,
        turn on "Mirror into the gateway's rollups" under Acting as, then group by user or project.
      </Note>
    </Section>
  );
}

function UseCredential({
  label,
  kind,
  token,
  describe,
  then,
}: {
  label: string;
  kind: "user token" | "run grant";
  token: string;
  describe: string;
  then: string;
}) {
  const hold = useConnection((s) => s.hold);
  const open = useUi((s) => s.open);
  return (
    <Button
      size="sm"
      onClick={() => {
        hold({ kind, token, describe });
        open(then);
      }}
    >
      <KeyRound />
      {label}
    </Button>
  );
}

export function offerGrantKey(body: Body) {
  if (!body.grant_key) {
    if (!body.run_id) return null;
    return (
      <Note>
        Run {String(body.run_id)} has spent {usd(body.spent_usd) || "$0"} of {usd(body.spend_limit_usd)}. The page shows the grant key once,
        when the gateway issues it; ask again with the same terms for another.
      </Note>
    );
  }
  return (
    <Alert>
      <ShieldCheck />
      <AlertTitle>The page shows this grant key once</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>
          It opens only POST /v1/conversations/turn, runs every turn on {String(body.engine)}
          {body.model ? ` · ${body.model}` : ""}, and stops at {usd(body.spend_limit_usd)}.
        </p>
        <UseCredential
          label="Make turns with this grant key"
          kind="run grant"
          token={String(body.grant_key)}
          describe={`run ${body.run_id}'s grant key (only the turn route opens; spend stops at ${usd(body.spend_limit_usd)})`}
          then="conversation"
        />
      </AlertDescription>
    </Alert>
  );
}

export function offerUserToken(body: Body) {
  if (!body.token) return null;
  const caps = ((body.capabilities as string[]) || []).join(", ");
  const models = body.models as string[] | undefined;
  return (
    <Alert>
      <KeyRound />
      <AlertTitle>A token for {String(body.user_id)}</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>
          Opens {caps}
          {models ? ` on ${models.join(", ")}` : " on any model"}
          {body.profile_id ? `, under profile ${body.profile_id}` : ""}, until {new Date(String(body.expires_at)).toLocaleTimeString()}. The
          gateway attributes every call made with it to the user, whatever X-Caller-Id says.
        </p>
        <UseCredential
          label="Call the gateway with this token"
          kind="user token"
          token={String(body.token)}
          describe={`${body.user_id}'s user token (${caps})`}
          then="completions"
        />
      </AlertDescription>
    </Alert>
  );
}
