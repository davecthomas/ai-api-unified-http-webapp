// What the Spend and Access tabs draw after a successful call: the rollup as
// a table, and a way to switch the page onto a credential it just minted.

import { h, table, usd } from "../dom.js";
import * as connection from "../connection.js";
import * as pane from "../response.js";

function go(tab) {
  location.hash = tab;
}

export function costTable(body) {
  if (!body || !body.groups) return;
  const rows = [...body.groups].sort((a, b) => Number(b.usd) - Number(a.usd));
  const columns = [
    { label: body.group_by, value: (g) => g.key },
    { label: "requests", value: (g) => g.requests, class: "num" },
    { label: "failed", value: (g) => g.failed, class: "num" },
    { label: "unpriced", value: (g) => g.unpriced_requests, class: "num" },
    { label: "input tokens", value: (g) => Number(g.input_tokens).toLocaleString(), class: "num" },
    { label: "output tokens", value: (g) => Number(g.output_tokens).toLocaleString(), class: "num" },
    { label: "spend", value: (g) => usd(g.usd), class: "num" },
  ];
  const total = { key: "total", ...body.total };
  pane.extra(
    h("h3", { text: `Spend by ${body.group_by}, ${body.from} to ${body.to} (UTC days)` }),
    table(columns, [...rows, total], { empty: "No spend in this range." }),
    h("p", {
      class: "note",
      text:
        "Counted once per request from its ai_api_request_cost event, a second " +
        "after it ends. The user is the caller id after the key's label; team " +
        "and project come from X-Team-Id and X-Project-Id. Tags are not a " +
        "rollup dimension: turn on 'Mirror into the gateway's rollups' under " +
        "Acting as and group by user or project to see customers and projects here.",
    }),
  );
}

export function offerGrantKey(body) {
  if (!body || !body.grant_key) {
    if (body && body.run_id) {
      pane.extra(h("p", { class: "note", text: `Run ${body.run_id} has spent ${usd(body.spent_usd) || "$0"} of ${usd(body.spend_limit_usd)}. The grant key is shown once, when issued; ask again with the same terms for another.` }));
    }
    return;
  }
  pane.extra(
    h("p", {},
      h("strong", { text: "This grant key is shown once. " }),
      `It opens only POST /v1/conversations/turn, runs every turn on ${body.engine}${body.model ? ` · ${body.model}` : ""}, and stops at ${usd(body.spend_limit_usd)}.`),
    h("div", { class: "actions" },
      h("button", {
        type: "button",
        text: "Make turns with this grant key",
        onclick: () => {
          connection.useCredential({
            kind: "run grant",
            token: body.grant_key,
            describe: `run ${body.run_id}'s grant key (only the turn route opens; spend stops at ${usd(body.spend_limit_usd)})`,
          });
          go("conversation");
        },
      }),
    ),
  );
}

export function offerUserToken(body) {
  if (!body || !body.token) return;
  const caps = (body.capabilities || []).join(", ");
  pane.extra(
    h("p", {},
      `A token for ${body.user_id}, opening ${caps}`,
      body.models ? ` on ${body.models.join(", ")}` : " on any model",
      body.profile_id ? `, under profile ${body.profile_id}` : "",
      `, until ${new Date(body.expires_at).toLocaleTimeString()}. `,
      "Every call made with it is attributed to the user, whatever X-Caller-Id says."),
    h("div", { class: "actions" },
      h("button", {
        type: "button",
        text: "Call the gateway with this token",
        onclick: () => {
          connection.useCredential({
            kind: "user token",
            token: body.token,
            describe: `${body.user_id}'s user token (${caps})`,
          });
          go("completions");
        },
      }),
    ),
  );
}
