# ai-api-unified-http-webapp 1.15.0

Browser console for
[ai-api-unified-http](https://github.com/davecthomas/ai-api-unified-http). One
tab per endpoint, grouped by capability, every field editable, so the service
can be exercised by hand without curl. Brought up to date with gateway
**1.45.3** (library 4.11.1); the page reads the version of whatever it is
pointed at and flags an older one.

Plain HTML and JavaScript modules with no build step and no framework. Styling comes
from [Pico CSS](https://picocss.com) (MIT), vendored into `src/vendor/` rather
than loaded from a CDN, so the page works offline and pulls nothing at
runtime. `src/console.css` adds only what a classless framework has no opinion
about: the endpoint tab strip, the response pane, and the lineage banner.

## Where this sits

```
  ┌─────────────────────────────────────────────────────────────────┐
  │  ai-api-unified-http-webapp   ← you are here                    │
  │  Browser console. Static HTML + JS, no build step.              │
  └───────────────────────────────┬─────────────────────────────────┘
                                  │  fetch + SSE, bearer token
                                  ▼
  ┌─────────────────────────────────────────────────────────────────┐
  │  ai-api-unified-http                                            │
  │  FastAPI service. Auth, client pooling, SSE bridging,           │
  │  error mapping, cost capture. A thin adapter and nothing more.  │
  └───────────────────────────────┬─────────────────────────────────┘
                                  │  in-process import
                                  ▼
  ┌─────────────────────────────────────────────────────────────────┐
  │  ai-api-unified            ★ the library this exists to show    │
  │  One Python interface across OpenAI, Anthropic, Google and      │
  │  more, plus the pricing registry, model lifecycle enforcement,  │
  │  cost attribution, and PII/observability middleware.            │
  └───────────────────────────────┬─────────────────────────────────┘
                                  │  provider SDKs
                                  ▼
                   OpenAI · Anthropic · Google · Bedrock · Voyage
```

| Layer | Repo | Role |
|---|---|---|
| Console | [ai-api-unified-http-webapp](https://github.com/davecthomas/ai-api-unified-http-webapp) | This repo. Exercises every endpoint by hand. |
| Service | [ai-api-unified-http](https://github.com/davecthomas/ai-api-unified-http) | Exposes the library over HTTP for non-Python callers. |
| **Library** | **[ai-api-unified](https://github.com/davecthomas/ai-api-unified)** | **The product.** Everything above exists to show it working. |

The layers are separate repos so each versions on its own, and so the service
stays a lean wrapper rather than absorbing a sample consumer.

## Run

Every command on this page runs in **this** repo.

The console needs a service to call, not the service's source. Any reachable
`ai-api-unified-http` will do, so the quickest start is to point it at one that
is already deployed.

Whatever you point it at has to admit this page's origin through CORS. The
service's default already admits `http://localhost:3000`, which is where this
serves. `make check` confirms it before you start blaming the page.

### At a service you already have a URL for

```bash
make open API=https://your-service.example KEY=your-key
make check API=https://your-service.example
```

### At your own Cloud Run deployment

```bash
make remote PROJECT=your-gcp-project-id
```

The base URL is read from the deployment rather than pasted, because a Cloud
Run URL carries a generated hash that nobody remembers and that changes if the
service is recreated.

The key is not fetched into the URL. A deployed key spends real provider
credits, and a URL lands in shell history and then browser history, so the
command to read it is printed instead and the page's key field shows a
placeholder. Paste it into the field, which is one place you can clear.

Needs `gcloud` installed and authenticated against a project you can read.

### At a service running on your machine

This is the only mode that needs a second checkout:
[ai-api-unified-http](https://github.com/davecthomas/ai-api-unified-http).
Start it by following that repo's README — wherever you cloned it — then come
back here:

```bash
make serve                      # http://localhost:3000, expects the service on :8080
make serve API=http://localhost:9000 KEY=my-key
```

`make serve` prints a URL carrying `?base=` and `?key=`, so the page opens
already pointed at the right service with the key filled in. Both stay
editable in the page. `make open` does the same and opens a browser.

## What it exercises

Tabs are grouped by capability. The selected tab is kept in the URL hash, so
a reload lands where you were and `#conversation` links straight to it.

| Group | Tab | Endpoint |
|---|---|---|
| Text | `POST /v1/completions` | Buffered, or SSE streaming; files and artifacts attached |
| | `POST /v1/structured` | Schema-validated output; the schema is editable JSON |
| | `POST /v1/conversations/turn` | A chat with history kept in the page; a tool loop the page answers; fail-fast; files in a turn |
| | `POST /v1/embeddings` | One input per line, optional `input_type` |
| | `POST /v1/tokens/count` | Provider-side token count |
| | `POST /v1/route` | Pick a difficulty tier for a prompt without answering it |
| | Classification | The sample's eleven cases, asked through `/v1/structured`; compare engines |
| | Related & rank | Five related sentences ranked by cosine similarity; or compare two texts |
| Batches | `POST /v1/batches` | Submit many prompts as one job, at batch pricing |
| | `GET /v1/batches/{id}` | Batch status and counts |
| | `GET /v1/batches/{id}/results` | Per-request results, once ended |
| | `POST /v1/batches/{id}/cancel` | Request cancellation |
| Images & video | `POST /v1/images` | Generate images, then download each with a progress bar |
| | `POST /v1/videos` | Start a video job, follow its progress, then download |
| | `GET /v1/artifacts/{id}` | Download an artifact, optionally interrupted and resumed |
| Voice | `GET /v1/voices` | Voice catalogue with engine capabilities |
| | `POST /v1/speech` | Synthesize speech; plays inline; transcribe it back and score the match |
| | `GET /v1/transcriptions/engines` | Engines that transcribe, and which this caller has keys for |
| | `POST /v1/transcriptions` | Speech to text from the microphone or a file, falling back across engines |
| | `GET /v1/speech-to-speech/capabilities` | A speech-to-speech model's voices, rates, and features |
| | `WS /v1/speech-to-speech` | A live spoken conversation with Nova Sonic or OpenAI Realtime, with pictures and carried-over history |
| OpenAI-compatible | `POST /openai/v1/chat/completions` | OpenAI's chat shape, streamed or not, with files, tools, and `auto` |
| | `POST /openai/v1/responses` | OpenAI's Responses API, streamed as its named events |
| | `POST /openai/v1/embeddings` | OpenAI's embeddings shape, float or base64 |
| | `GET /openai/v1/models` | Every model id the two routes accept, by engine |
| Spend | Observability | Calls, errors, tokens, and spend by customer and project, from the page's own record |
| | `GET /v1/costs/summary` | The gateway's spend rollups by user, team, project, key, or model |
| Access | `POST /v1/run-grants` | Issue a run grant; then make turns with its key |
| | `GET /v1/run-grants/{id}` | A grant and its spend |
| | `DELETE /v1/run-grants/{id}` | Revoke a grant (prints `curl`: see below) |
| | `POST /v1/user-tokens` | Mint a user token; then call the gateway with it |
| | `POST /v1/user-tokens/revoke` | Revoke a user's tokens |
| | `PUT /v1/model-profiles/{id}` | Register a user's own provider keys (prints `curl`) |
| | `GET /v1/model-profiles/{id}` | A profile and its document |
| | `DELETE /v1/model-profiles/{id}` | Delete a profile (prints `curl`) |
| Service | `GET /v1/admin/cache` | The response cache's counters per operation and its live entries (admin key) |
| | `DELETE /v1/admin/cache` | Clear the cache, or one operation's entries |
| | `GET /healthz` | Liveness and versions, sent with **no** key |
| | `GET /readyz` | Readiness: startup finished, Redis reachable |
| | `GET /v1/models` | Model catalog with lifecycle and pricing |

**Every knob the gateway takes is on the form.** The ones most calls leave
alone (`thinking`, `temperature`, `retry_policy`, `request_timeout_seconds`,
`fallback`, `prompt_cache`, image quality, video resolution, speech emotion)
sit under a collapsed *More options*, so a tab still opens on the fields that
matter.

**Model fields suggest from the gateway's own catalog.** Type an engine and the
model field offers what `GET /v1/models` lists for it, with each model's price
per million tokens and a *deprecated* mark where it applies. Retired models are
left out. A model the library adds appears here the day the gateway pins that
library, with no change to this page.

**The status line says who answered and what it cost.** Chips under it name
the engine and model that served the call, whether a fallback or the response
cache did, the difficulty tier when routed, `usd_cost` and `usd_total`, tokens,
cache writes, the thinking level, whether the engine applied the requested
temperature, and the remaining rate-limit budget.

### Acting as: tags and attribution

Gateway 1.45 takes a `tags` object on every route that calls a model, and the
library writes each tag onto every event the call logs, cost events included,
as `tag_<name>`. The *Acting as* panel picks a customer and a project, and
every model call carries them as `customer_id` and `project_name`, the same
two tags the sample console uses:

```json
{"engine": "claude", "prompt": "...", "tags": {"customer_id": "cus_acme", "project_name": "support-bot"}}
```

The second is `project_name`, not `project`, because the gateway sets
`project` itself and refuses it from a client. The panel checks every tag
against the gateway's rules as you type (names, lengths, the reserved list)
and says what would be refused, but still sends it, so the real 400
`invalid_tags` can be seen.

The same panel holds the older attribution headers (`X-Caller-Id`,
`X-Session-Id`, `X-Workflow-Id`, `X-Team-Id`, `X-Project-Id`), which feed the
gateway's cost rollups, and `X-Model-Profile`, sent only on the routes that
take it. Everything in it persists in the browser's local storage.

### Observability by customer and project

The page records every call it makes, in the browser, with the tags it sent
and the cost the response reported. The *Observability* tab filters that
record by customer, project, or both, over this session, today, the last 7
days, or every saved call, and shows model calls, priced calls, errors, or
everything. Two tables total calls, errors, tokens, and spend per customer
and per project for whatever the filters leave, so picking a project shows
which customers spent on it, and picking a customer shows how their spend
splits across projects. It is the sample console's Observability screen,
read from this page's record instead of the library's event log.

The gateway's cost sink is the authoritative record, and the tab prints the
`jq` command that filters it the same way:

```bash
jq -c 'select(.tag_customer_id == "cus_acme" and .tag_project_name == "support-bot" and .event == "ai_api_request_cost")' cost-events.jsonl
```

The gateway's own rollups (`GET /v1/costs/summary`) group by user, team,
project, key, and model, never by a tag. *Mirror into the gateway's rollups*,
on by default under *Acting as*, also sends the customer as `X-Caller-Id` and
the project as `X-Project-Id`, so grouping the rollup by user or project
splits spend the same way. The rollup tab draws the groups as a table.

### Run grants and user tokens, held by the page

Issuing a run grant shows its key once, with a button that switches the page
onto it and opens the conversation tab, so you make turns the way the agent
would: only that route opens, on the grant's model, and each turn's chips say
how much of the run's limit is spent. Minting a user token does the same for
a browser: switch onto it and a route outside its capabilities answers 403.
A banner says which credential calls go out with, and one click puts the API
key back. Issuer routes (grants, tokens, profiles, rollups) always use the API
key.

### PUT and DELETE from a browser

From gateway 1.45.2 a browser can send `PUT` and `DELETE`, so registering or
deleting a model profile, revoking a run grant, and clearing the response
cache run from the page like any other call. Gateways before 1.45.2 admit
only `GET` and `POST` across origins, and the browser refuses the rest at the
preflight; against one of those the page prints the same request as a `curl`
command (key left as `$KEY`, or `$ADMIN_KEY` for operator routes) instead of
failing silently.

### The gateway badge

The Connection section reads `/healthz` and `/readyz` whenever the base URL
settles and shows the gateway and library versions and whether Redis is up.
Without Redis, run grants, model profiles, user-token revocation, and cost
rollups answer 503, and the badge says so before you send one. A gateway older
than the one this console was checked against (`TARGET_GATEWAY` in
`src/js/connection.js`) is flagged, since newer tabs may answer 404 or 422.

**Streaming renders as it arrives**, chunk by chunk with a running count.
Buffering the whole SSE body first would show a finished answer and prove
nothing about streaming. A terminal `error` event is shown as a failure even
though the response began with 200 — the status line was already sent when the
stream broke.

**The conversation tab is a chat, with a tool loop.** History lives in the
page, because the service is stateless: each `conversation_token` is stored
as the content of an assistant message in the position that turn happened,
which is the contract the service expects, and the page never looks inside
it. Send once, then ask "What is my favorite color?" to watch context carry
across turns. The transcript above the form draws every turn, with the model
that answered and its cost.

- **Tool-use demo** offers two tools the page itself runs, `lookup_ticket`
  (made-up tickets) and `get_current_time` (your clock), and asks about
  ticket TCK-1042. The model calls both; the page answers each with a neutral
  `tool_result` message, and the gateway turns those into the serving
  engine's own shape. The loop runs until the model stops asking, at most six
  turns. Tick *offer the page's tools* to use them in any turn.
- **Your own tools** go in the tools field under *More options*. Their calls
  stop the loop and wait for the results you type.
- **Fail-fast turn** sends one attempt with a 0.5-second deadline (or yours)
  and `retry_policy: "none"`, so a slow answer comes back as 504
  `provider_timeout` instead of being retried twice by the SDK first.
- **Files in a turn** go as media parts in the user message. Every later turn
  sends them again, and the provider bills them again.
- A turn that fails leaves no trace in the history, so it can be sent again.

**Classification, the sample's cases.** The Classification tab asks one
narrow question of a batch of inputs: which option fits, yes or no, or where
it sits on a scale. The eleven cases are generated from the sample console's
own definitions (slang by decade, bank statement rows, sarcasm, pager-worthy
log lines, spice levels, pump health, and four picture cases with the
sample's original pictures). Each input is one `POST /v1/structured` whose
schema allows only the case's answers. *Compare engines* asks Claude, Gemini,
and OpenAI the same question, side by side, and counts the inputs they agree
on. Type your own text to ask the case's question about it.

The library's dedicated classifier engines (Gemini Decisions, OpenAI
Decisions, Jev) report calibrated probabilities, but gateway 1.45.3 uses them
only inside routing and guardrails, with no route of their own, so these are
hard answers from chat models and the tab says so. Pictures go to the model
directly as media parts, where the sample describes them first because its
classifier engines read only text.

**Related & rank.** Type a phrase; a chat model writes five sentences related
to it to different degrees (as a list, through `/v1/structured`), one
`POST /v1/embeddings` embeds the phrase and all five, and the page ranks them
by cosine similarity, with a bar each. It is a hands-on view of what
embedding distance measures. The writer's schema asks for exactly five
(`minItems` and `maxItems`), which Claude accepts from gateway 1.45.3 but
reads as guidance rather than a rule, so the page counts what came back and
says so in a note when it is not five.

*Compare two texts*, below it, embeds a pair in one call and shows their
cosine similarity, the sample's similarity pair. The sample also embeds
pictures; gateway 1.45.3's embeddings route takes text only.

**Examples.** The structured tab has the sample's two examples, contact
extraction and a trip plan, beside the default: one click fills the prompt
and its schema.

**Generate a sample.** The completions, structured, images, videos, and speech
tabs have a button that has Claude Haiku write a fresh input for the tab, as
the sample's screens do. It is an ordinary tagged, priced call, and it shows
in Observability.

**Voice, both directions.** The speech tab suggests voices and formats from
`GET /v1/voices` as you type. After a clip plays, *Transcribe it back* sends it
to `POST /v1/transcriptions` and scores how many of the words came back, the
sample console's speech-to-text round trip. The transcription tab records
from the microphone (the browser's own `audio/webm;codecs=opus`, or
`audio/mp4` on Safari, sent as is) or takes a file, and shows which engine
heard it and any that failed first. The audio travels base64 in JSON, so it
counts against the gateway's general 1 MiB request limit: a minute of speech
fits.

**Live speech to speech.** The `WS /v1/speech-to-speech` tab holds a spoken
conversation the way the sample console does, through the gateway: pick
Nova Sonic or OpenAI Realtime, a voice and a turn-detection mode from the
model's capabilities, and press *Start talking*. An AudioWorklet
(`src/js/pcm-worklet.js`) resamples the microphone to 16 kHz 16-bit PCM and
sends a 32 ms frame at a time for the whole session, silence included, since
Nova's reply runs on a clock the input audio drives. The reply comes back as
24 kHz PCM, scheduled gap-free, and dropped at once on `interrupted`. Both
sides' words appear as they are spoken, with tool calls (the page answers
`get_current_time`) and a running line of tokens and cost.

- The **echo guard** sends silence while the model talks and half a second
  after, so through speakers it does not hear itself. With headphones, turn
  it off to talk over the model.
- **Mute** sends silence too, never nothing, so the session keeps its clock.
- **Type** to the model mid-session; in manual turn detection, *I'm done
  speaking* sends `turn.end`.
- **Show the model a picture** (where the capabilities say
  `supports_image_input`, as OpenAI Realtime does): a file, or one of the
  sample's pictures, sent as an `image` frame and scaled to fit 1024 px.
  Then ask about it aloud or by typing.
- **Continue the last session** sends what the last one said, typed and
  spoken, as `history` in `session.start`, even into the other engine.
- **More** holds `context_overflow` (truncate or error, from the model's
  `context_overflow_modes`), `max_output_tokens`, and `temperature` and
  `top_p`, which are off for a model that takes no sampling parameters.
- Pick an engine and leave the model empty for that engine's default; from
  gateway 1.45.3 it no longer borrows the deployment's other model.
- The running line adds image tokens, cached input, and transcribed seconds
  when the usage frames carry them.
- A browser cannot set headers on a WebSocket, so the key or user token goes
  in `session.start`'s `authorization` field, with the tags from *Acting as*.
  A run grant opens no socket. The page's origin must be in the gateway's
  `HTTP_CORS_ORIGINS` (the default covers `localhost:3000`).
- Each session is one cost event when it closes, tagged with the customer
  and project and with `speech_session_id`, and one line in Observability.

**OpenAI-compatible routes.** An OpenAI SDK reaches the gateway by changing
`base_url`, and these four tabs show what it gets back: OpenAI's own shapes,
plus an `ai_api_unified` object naming the engine and model that answered and
the cost. The model field suggests every id from `/openai/v1/models`
(`<engine>:<model>`, a bare engine, or `auto` to route by difficulty). Chat
streams OpenAI's chunks to `data: [DONE]`; Responses streams its named events
to `response.completed`; the page counts each frame type and shows the
outcome that rode on the last one. The Acting-as tags go as OpenAI
`metadata`, which the gateway turns into tags. Under every answer, *The same
call from the OpenAI Python SDK* prints the request as SDK code, attribution
headers included. Behind *More options* are the sampling and tool fields the
gateway passes on: `top_p`, `stop`, and `seed` on chat, `temperature` and
`top_p` on Responses, `tool_choice` on both (a word, or a function's name),
and Responses' `safety_identifier`.

**The response cache.** `GET /v1/admin/cache`, with the admin key, draws the
cache as two tables: hits, misses, hit rate, and dollars saved per operation,
then each live entry's operation, model, age, time left, what a hit saves,
and size. Only metadata: keys are hashes, and no prompt or answer is shown.
Clearing goes through `DELETE`; against a gateway before 1.45.2, which does
not admit it across origins, that tab prints the curl command with
`$ADMIN_KEY` instead.

**Difficulty routing, classify only.** The route tab sends a router document
and a prompt to `POST /v1/route`, and the answer names the tier, how it was
chosen, the classifier's confidence, and the tier's candidates, without
running them. The example router classifies with Google's Gemini Decisions
engine and falls back to Claude.

**Completions can carry files.** Pick images, PDFs, or text files, which are
sent base64 under the gateway's 28 MiB media limit, or paste an `artifact_id`
from the images tab, which costs the body nothing because the bytes never
leave the server. Generate an image, paste its id, and ask about it: that
round trip is the demo.

**A streamed turn shows its keepalives.** Only Claude streams a conversation
turn natively; other engines send the turn whole when it is done, with an SSE
comment every 15 seconds meanwhile. The status line counts them, so a quiet
stream reads as waiting rather than stuck.

**Two progress bars, because progress means two different things.** While a
video generates there are no bytes, so nothing can be measured: the service
publishes a figure and says whether it measured it. The generating bar is drawn
hatched and labelled *estimated* when that figure came from elapsed time rather
than from the provider, so a guess never looks like a measurement. While an
artifact downloads there is nothing to publish — `Content-Length` and the bytes
read are the whole answer — so the page counts it itself.

**Tick "simulate a dropped transfer"** on the artifact tab to see the point of
`Range`. The download is aborted at the halfway mark, resumed with
`Range: bytes=N-`, and the two halves are rejoined and compared. Generation is
the expensive half and is already paid for by then, so a failed transfer has to
be a re-download rather than a re-generation.

**Batches take four tabs, because they are four calls.** Submit returns a
`batch_id`; paste it into the status, results, and cancel tabs. The engine
travels with it every time, since a batch lives in one provider's account and
the id alone does not say which.

**Clearing the key shows the real 401.** `GET /healthz` is always sent without
one, so both the public and gated paths are visible.

## Configuration

Nothing is configured at build time. The API base URL and key come from the
query string (`?base=`, `?key=`) and are editable in the page, so the page can
be served from anywhere and pointed anywhere without a rebuild. Defaults are
`http://localhost:8080` and `local-dev-key`, which match a service started
with its own `make serve`.

## Versioning

Semantic versioning, independent of the service. The version lives in two
places, kept in sync: the title of this file and `VERSION` in `src/app.js`,
which renders beside the page heading. The service's version and this one move
separately.

`1.0.0` marks the console covering the service's full v1 surface: every
endpoint has a tab, streaming renders incrementally, and conversations carry
context across turns.

Bump **minor** when a tab or field is added, **patch** for fixes and copy
changes, and **major** if the page stops working against a service version it
previously supported.

## Contributing

`main` takes changes through pull requests. Run this once per clone:

```bash
make hooks          # git config core.hooksPath .githooks
```

That installs a `pre-push` hook refusing a direct push to `main`. A GitHub
ruleset enforces the same rule server-side, so the hook is a faster failure
rather than the thing standing in the way: it guards this clone only, and
`git push --no-verify` bypasses it.

## Development

No install step, no toolchain. Edit a file under `src/` and reload. `make
serve` runs `scripts/serve.py`, Python's static server with `Cache-Control:
no-cache`, so a reload never mixes an old module with a new one.

| File | Holds |
|---|---|
| `src/app.js` | Navigation, the generic form, sending, streams, conversation history |
| `src/js/endpoints.js` | Every endpoint's declaration, grouped by capability |
| `src/js/form.js` | Builds a form from field declarations and reads it back |
| `src/js/http.js` | Credential, attribution headers, tags, SSE reading, the ledger hook |
| `src/js/context.js` | The *Acting as* panel and the gateway's tag rules |
| `src/js/connection.js` | Base URL, keys, the gateway badge, `TARGET_GATEWAY` |
| `src/js/catalog.js` | Model suggestions from `GET /v1/models` |
| `src/js/response.js` | The response pane: status, chips, media phases |
| `src/js/media.js` | Artifact downloads, images, video jobs, speech |
| `src/js/ledger.js` | The page's own record of every call it made |
| `src/js/screens/observability.js` | Spend and calls by customer and project |
| `src/js/screens/access.js` | Rollup tables; switching onto a minted grant key or user token |
| `src/js/screens/conversation.js` | The chat, the tool loop, the presets |
| `src/js/screens/route.js` | The routing decision in one line |
| `src/js/tools.js` | The tools the page runs when a model calls them |
| `src/js/stream.js` | Drawing the gateway's SSE streams as they arrive |
| `src/js/fields.js` | Field declarations several tabs share |
| `src/js/screens/classification.js` | Classification through structured output; compare engines |
| `src/js/classification-cases.js` | The sample's cases, generated from its own definitions |
| `src/js/screens/related.js` | Related & rank |
| `src/js/generate.js` | The Generate-a-sample button |
| `src/js/voice.js` | The voice catalogue, the microphone recorder, one transcription call |
| `src/js/screens/transcription.js` | Speech to text from the microphone or a file |
| `src/js/screens/speech.js` | The round trip; the speech-to-speech voice table |
| `src/js/screens/speech-to-speech.js` | The live speech-to-speech session |
| `src/js/pcm-worklet.js` | Microphone capture and resampling, on the audio thread |
| `src/js/screens/openai.js` | OpenAI-compatible requests, both stream formats, the SDK snippet |
| `src/js/screens/cache.js` | The response cache as tables |
| `src/assets/` | The sample console's original pictures |

Adding an endpoint means adding an entry to `ENDPOINTS` in
`src/js/endpoints.js`. Each entry declares its fields and the form is built
from that declaration, so no form-handling code is written per endpoint.
