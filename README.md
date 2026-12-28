<p align="center">
  <img src="public/favicon.svg" width="88" height="88" alt="">
</p>

<h1 align="center">Sample Web App for ai-api-unified-http</h1>

<p align="center"><code>ai-api-unified-http-webapp</code> 2.13.0</p>

<p align="center">
  <strong>Web app sample showing use of the AI API Unified HTTP gateway.</strong><br>
  Every endpoint of <a href="https://github.com/davecthomas/ai-api-unified-http">ai-api-unified-http</a> in one browser console:
  pick an engine, a model, a voice; send; see the answer, the tokens, and the cost.
</p>

<p align="center">
  <a href="https://github.com/davecthomas/ai-api-unified-http-webapp/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/davecthomas/ai-api-unified-http-webapp/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <img alt="Version 2.13.0" src="https://img.shields.io/badge/version-2.13.0-6366f1">
  <a href="https://github.com/davecthomas/ai-api-unified-http"><img alt="Checked against gateway 3.10.0" src="https://img.shields.io/badge/gateway-3.10.0-0ea5e9"></a>
  <a href="https://pypi.org/project/ai-api-unified/"><img alt="ai-api-unified 4.33.0" src="https://img.shields.io/badge/ai--api--unified-4.33.0-3776ab?logo=python&logoColor=white"></a>
  <a href="https://github.com/davecthomas/ai-api-unified-http-webapp/commits/main"><img alt="Last commit" src="https://img.shields.io/github/last-commit/davecthomas/ai-api-unified-http-webapp"></a>
  <br>
  <img alt="React 19" src="https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white">
  <img alt="TypeScript 7, strict" src="https://img.shields.io/badge/TypeScript-7%20strict-3178c6?logo=typescript&logoColor=white">
  <img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white">
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind%20CSS-4-06b6d4?logo=tailwindcss&logoColor=white">
  <img alt="shadcn/ui on Radix" src="https://img.shields.io/badge/shadcn%2Fui-Radix-111111?logo=shadcnui&logoColor=white">
  <img alt="Works on phones, tablets, and desktops" src="https://img.shields.io/badge/layout-phone%20%C2%B7%20tablet%20%C2%B7%20desktop-22c55e">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-64748b"></a>
</p>

<p align="center">
  <img src="docs/console-desktop.jpg" width="74%" alt="The app on a desktop in the dark theme. The header names the app and shows gateway 1.46.0. The sidebar has every section closed but Voice. The text-to-speech form has the GPT-4o Mini TTS model and the Coral voice chosen, and the response shows an audio player and the JSON. The status bar along the bottom lists the versions.">
  &nbsp;
  <img src="docs/console-phone.png" width="22%" alt="The app on a phone in the light theme. The header shows the app name over two lines. The Request and Response switch is open on the response: status, audio player, and JSON. The status bar shows the versions.">
</p>

[ai-api-unified](https://github.com/davecthomas/ai-api-unified) is one Python
interface to OpenAI, Anthropic, Google, AWS Bedrock, and more, with a pricing
registry, model lifecycle rules, cost attribution, and middleware.
[ai-api-unified-http](https://github.com/davecthomas/ai-api-unified-http)
puts it behind HTTP for callers that are not written in Python. This console
lets you see what that gateway does without writing a client. Each endpoint opens a
form beside its response. Fields whose values the gateway or the console can know are pickers: voices
you can hear, models with their prices, sizes and lengths as buttons. Every
response names the engine that answered and what the call cost. It is the
browser counterpart of the terminal
[sample app](https://github.com/davecthomas/sample-ai-api-unified): the same
cases and screens, reached through the gateway.

Checked against gateway **3.10.0** (library 4.33.0). The console reads the
version of whatever you point it at and flags an older one.

Built with [React 19](https://react.dev), [TypeScript](https://www.typescriptlang.org)
(strict), and [Vite](https://vite.dev). Components come from
[shadcn/ui](https://ui.shadcn.com) on [Radix](https://www.radix-ui.com)
primitives, styled with [Tailwind CSS v4](https://tailwindcss.com).
[TanStack Query](https://tanstack.com/query) handles server state,
[Zustand](https://zustand.docs.pmnd.rs) handles client state, and
[cmdk](https://cmdk.paco.me) drives the command palette. The layout follows
the API consoles people already know (Stripe's, Vercel's, Anthropic's
Workbench). A header names the app and the gateway it is talking to. A left
nav lists the endpoints in collapsible sections, under a switch that picks
the provider every screen calls. A page header names the open route. Request and response sit side by side in resizable panes, and a
status bar along the bottom shows the versions. On a phone the two panes
become views behind a switch.

## Where this sits

```
  ┌─────────────────────────────────────────────────────────────────┐
  │  ai-api-unified-http-webapp   ← you are here                    │
  │  Browser console. React + TypeScript, built with Vite.          │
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

### Related repositories

| Layer | Repository | Version checked against | Role |
|---|---|---|---|
| Console | [ai-api-unified-http-webapp](https://github.com/davecthomas/ai-api-unified-http-webapp) | **2.13.0** (this repo) | Exercises every gateway endpoint by hand, in a browser. |
| Service | [ai-api-unified-http](https://github.com/davecthomas/ai-api-unified-http) | **[3.10.0](https://github.com/davecthomas/ai-api-unified-http/tree/v3.10.0)** | Exposes the library over HTTP, with an OpenAPI spec and generated TypeScript clients. |
| **Library** | **[ai-api-unified](https://github.com/davecthomas/ai-api-unified)** ([PyPI](https://pypi.org/project/ai-api-unified/)) | **4.33.0**, the version the gateway pins | **The product.** Everything above exists to show it working. |
| Sample | [sample-ai-api-unified](https://github.com/davecthomas/sample-ai-api-unified) | **1.1.0** | A terminal app (Textual) that calls the library directly. This console follows its screens and cases. |

The layers are separate repos so each versions on its own, and so the service
stays a lean wrapper. An older gateway
still works: the gateway status in the header turns amber below 3.10.0, and where a
route or method is missing the console says so (before 1.45.2, for one, a
browser cannot send `PUT` or `DELETE`, so those tabs print the `curl` command).

## Run

Every command on this page runs in **this** repo. It needs Node 22 or later.

```bash
make install                    # npm ci, once per clone
```

The console needs a service to call, not the service's source. Any reachable
`ai-api-unified-http` will do, so the quickest start is to point it at one that
is already deployed.

Whatever you point it at has to admit the console's origin through CORS. The
service's default already admits `http://localhost:3000`, where the console
serves. `make check` confirms it before you start blaming the console.

### At a service you already have a URL for

```bash
make open API=https://your-service.example
make check API=https://your-service.example
```

Then paste the key into the **Connection** dialog: click the gateway status in
the header or the status bar, or press ⌘K and choose *Connection settings*.

The console does not keep a key between visits, so a reload means pasting it
again. To skip that for a gateway you use every day, put it in
`.env.development.local` in this repo, which git ignores:

```bash
VITE_BASE_URL=https://your-service.example
VITE_API_KEY=your-client-key
VITE_ADMIN_KEY=your-admin-key      # optional
```

Restart `make serve` after editing it. The console then opens at that gateway
with those keys. Without `API=`, `make serve`, `make open`, and `make check`
use that gateway too. The keys go only to that gateway: a `?base=` pointing
elsewhere starts with the dev keys. Only the dev server reads the file, so
`npm run build` never puts a key in the bundle. A `?base=`, `?key=`, or
`?admin=` in the URL still wins over the file.

### At your own Cloud Run deployment

```bash
make remote PROJECT=your-gcp-project-id
```

`make remote` reads the base URL from the deployment, because a Cloud Run URL has a generated hash that nobody remembers
and that changes when you recreate the service.

The `make remote` target does not fetch the key. A deployed key spends real provider credits, so
`make remote` prints the command that reads it instead. Paste the key into the
Connection dialog, which keeps it in one place you can clear.

Needs `gcloud` installed and authenticated against a project you can read.

The console checks the gateway at `/health`, not `/healthz`. On Cloud Run,
Google's front end answers `/healthz` itself with a 404, so the request never
reaches the gateway. Every gateway since 1.0.0 serves both paths.

A deployment from the gateway's own `config/models.json` turns every built-in
tool off, so the picker shows none until the operator allows some.

### At a service running on your machine

This is the only mode that needs a second checkout:
[ai-api-unified-http](https://github.com/davecthomas/ai-api-unified-http).
Start it by following that repo's README (wherever you cloned it), then come
back here:

```bash
make serve                      # http://localhost:3000, expects the service on :8080
make serve API=http://localhost:9000
```

`make serve` runs the Vite dev server with hot reload. It prints a URL with
`?base=`, so the console opens already pointed at the right service. If
`.env.development.local` names a gateway and you don't pass `API=`, the URL has
no `?base=` and the console reads the gateway from the file. The console's
default keys are the service's dev keys (`local-dev-key`, `local-admin-key`),
and both stay editable in the Connection dialog. A key never goes in the URL,
where it would land in shell and browser history. `make open` does the same as
`make serve` and opens a browser.

Keep it running while you use the console: the browser fetches each screen's
code from it the first time you open that screen. If it stops, a screen you have not
opened yet says its code did not load and tells you to start the server again.

The console retries only what it fetches on its own (model lists, voice
catalogues, capabilities, screen code): network failures and 408, 425, 429,
500, 502, 503, and 504, up to twice, with jittered exponential backoff and
any `Retry-After` up to 10 s. What you send with **Send** is never retried, so
the response pane always shows the gateway's own answer (`src/lib/retry.ts`).

## What it exercises

The sidebar groups endpoints by capability, each with its method. Each
section stays closed until you open it, so every capability fits on one
screen. The open endpoint's section starts open, a search opens every section
with a match, and the page remembers which sections you opened. The URL hash
holds the open endpoint, so a reload lands where you were and `#conversation`
links straight to it.

- **⌘K** opens a command palette that finds any endpoint by name, route, or
  what it does, and reaches the console's settings. **/** focuses the
  sidebar search.
- **⌘↵** sends the open form from anywhere on the page.
- Each endpoint keeps its own form values, so switching away and back keeps
  your edits. The reset button puts back the defaults.
- The request and response panes resize, and the console remembers the
  split. On a phone they become two views; see *Phones and tablets* below.
- The response pane has three tabs: **Body**, the highlighted JSON with a copy
  button; **Request**, what the console sent; and **cURL**, the same request for a
  shell with the key left as `$KEY`.
- Dark and light themes, toggled from the top bar.

### One provider for every screen

The **Provider** switch at the top of the sidebar sets the engine on every
screen at once. Pick OpenAI, and these screens send `openai`: Completions,
Structured output, Conversation, Count tokens, Batches, Run grants, and
Embeddings. Speech to speech runs on OpenAI Realtime, and Speech to text tries
OpenAI alone. Videos keeps its own engine, because OpenAI shut down Sora on
2026-09-24. Each model goes back to its engine's
default. The switch lists Anthropic, OpenAI, Google, Amazon Bedrock, Azure,
ElevenLabs, and Voyage AI, each with how many screens it can serve.

A screen the provider has no engine for keeps its own. With Anthropic chosen,
the sidebar dims the screens Anthropic cannot serve and marks each
*own*, such as Embeddings, Videos, and Text to speech.
Each engine field says whether the switch set it. A change there applies to
that screen only, and a *Use …* link puts it back. The switch leaves batch
lookups alone, since they must name the engine the batch ran on. *Each screen
chooses* gives every screen back its own engine. The page remembers the
choice.

Images take no engine, so they use the deployment's own. Streamed speech and
dialogues stay on Google, the only engine with models for them, and *Preview a
route* stays on `auto`. The OpenAI-compatible routes name the engine
inside the model (`claude:claude-haiku-5-5`).

### Built-in tools: web search and more

Completions and Conversation have a **Built-in tools** picker under the model.
It starts folded to one line that names the tools that are on, or says how
many there are to pick from; click it to open the cards. The page remembers
whether you left it open. A built-in tool is one the provider runs during the call, such as web search
or a code sandbox. The model then answers with what it found. The picker shows a card for each tool the chosen model has, with the
gateway's own description, so a tool the library adds later shows up with no
change here. Turning a card on opens its options, built from the option list
the gateway reports, required ones first. The line under the cards shows the
`builtin_tools` the request will send.

The tools differ by engine and model. **Compare engines** opens a table of
which engine offers which tool on this deployment, and moves the form to one.
The plain `openai` engine (Chat Completions) has none, so the picker shows the
tools of `openai-responses`, which serves the same models. Picking one moves
the screen to that engine with the tool on. A gateway ships with every tool turned off, so an
empty picker can mean the operator has allowed none. They do that in the
gateway's `config/models.json`, under `completions.builtin_tools`.

**Tools you run.** Shell, text editor, memory, and apply patch run on the
caller's side: the model asks, and the caller sends back the result. On
Conversation they get their own group, *You run these*. When the model asks
for one, the chat shows the request, such as the command, and waits for you to
type what it printed. The page sends that back as `{"output": …}`, with
`is_error` when you mark it failed. An MCP approval request gets Approve and
Deny buttons instead. Completions leaves these tools out, since a completion
can't wait for an answer.

The page checks the choice before sending. It stops a call with a required
option left blank, both domain lists set, a URL where a bare domain belongs, or
a tool that can't share a turn with your own tools. The answer comes with a
**Built-in tools** panel. It shows how often each tool ran and its fee, which
is already part of the call's cost. A tool with no per-use price gets a note
instead. The panel also lists the pages the answer cites, as links, and each
run's input, output, and files. When the provider pauses a conversation turn's
tool run, a **Continue** button resumes it. Built-in tools arrive in gateway
2.1.0; against an older gateway the picker says so.

**Fields offer choices.** A field whose values the gateway or the console can
know is a picker, labeled in words with its API name beside it in small type:

- **Voices** are cards with each voice's name, gender, and accent, and a
  play button that has the voice introduce itself (one short speech call,
  recorded like any other). Audio formats are cards that say what each trades:
  compressed, lossless, or uncompressed, and the sample rate. An engine that
  lists each voice once per language shows it here once.
- **Speech models** are cards in words (High Definition TTS, Standard TTS,
  GPT-4o Mini TTS) with the API name beside each. Each card marks the
  default, emotion control, and the shutdown date the gateway announces. The
  voices, formats, emotion and SSML options, and the speaking-rate range follow
  the model picked. Where the engine takes the model from the voice (Azure),
  the form leaves the picker out.
- **Models** are a searchable list from `GET /v1/models` for the engine
  beside it, priced per million tokens, with deprecated models marked by
  their shutdown date and retired ones left out. A model the library adds
  appears the day the gateway pins that library, with no change to this page.
  Video, embedding, classifier, and transcription models come the same way from
  `GET /v1/catalog`, each with its description. Image and speech-to-speech
  models are named lists.
- **Sizes, lengths, and levels** are buttons or described cards: image size
  as Square, Landscape, Portrait (setting width and height), video length
  and aspect ratio, image quality, thinking level, retry policy, prompt cache.
- **Fields that depend on another** appear when they apply. The router's
  settings show with engine `auto`, and Veo's settings show with a Veo model.
  A hidden field is never sent.
- **Bounded numbers** are sliders: temperature, top P, speaking rate,
  number of images. One-click values sit under token limits, timeouts,
  spend limits, and lifetimes.
- **IDs the gateway handed this console** come back as choices, named by
  what they are: the clip you just synthesized, the batch you submitted (with
  its engine and model), the run grant, the user token, the profile. Paste any
  other ID and the console sends it as typed.
- **Long fields** start from templates: JSON schemas that bring their own
  prompt, tool definitions, routers, batch rows, model profiles, and a row of
  example prompts on every prompt box.
- A control the deployment rules out says why. Where seeing the refusal is
  the point, as with a speech emotion on a model without emotion control,
  the field stays open and warns instead.

| Group | Screen | Endpoint |
|---|---|---|
| Text | `POST /v1/completions` | Buffered, or SSE streaming; files and artifacts attached |
| | `POST /v1/structured` | Schema-validated output; the schema is editable JSON |
| | `POST /v1/conversations/turn` | A chat with history kept in the page; a tool loop the page answers; fail-fast; files in a turn |
| | `POST /v1/tokens/count` | Provider-side token count, system prompt and files included |
| Embeddings | `POST /v1/embeddings` | One input per line, optional `input_type` |
| | `POST /v1/embeddings/multimodal` | One vector for text, pictures, clips, and PDFs together |
| | `GET /v1/embeddings/capabilities` | What an embeddings model reads, its sizes, and its limits |
| | Related & rank | Five related sentences ranked by cosine similarity; or compare two texts |
| Classify & route | `POST /v1/route` | Pick a difficulty tier for a prompt without answering it |
| | `POST /v1/route/preview` | Which model a request would run on, and the most it could cost |
| | `POST /v1/classify/choice` | Which of your options fits a text, with a probability for each |
| | `POST /v1/classify/predicate` | How likely a condition is to hold for a text |
| | `POST /v1/classify/score` | Where a text sits on a scale you define |
| | `GET /v1/classify/capabilities` | Which questions a classifier answers, and how much it takes |
| | Classification cases | The sample's eleven cases, asked of classifiers and chat models; compare engines |
| Batches | `POST /v1/batches` | Submit many prompts as one job, at batch pricing |
| | `GET /v1/batches/{id}` | Batch status and counts |
| | `GET /v1/batches/{id}/results` | Per-request results, once ended |
| | `POST /v1/batches/{id}/cancel` | Request cancellation |
| Images & video | `POST /v1/images` | Generate images, then download each with a progress bar |
| | `POST /v1/videos` | Start a video job, follow its progress, then download |
| | `GET /v1/artifacts/{id}` | Download an artifact, optionally interrupted and resumed |
| Voice | `GET /v1/voices` | Voice catalogue: the engine's models and what each supports |
| | `POST /v1/speech` | Synthesize speech; plays inline; transcribe it back and score the match |
| | `POST /v1/speech/stream` | Hear speech while it is still being made, and stop it |
| | `POST /v1/speech/dialogue` | A script for two voices, spoken as one clip |
| | `POST /v1/speech/dialogue/stream` | The same dialogue, played while it is made |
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
| | `GET /health` | Liveness and versions, sent with **no** key |
| | `GET /readyz` | Readiness: startup finished, Redis reachable |
| | `GET /v1/models` | One engine's models, and one model's window, thinking levels, and features |
| | `GET /v1/catalog` | Every model for every capability, with descriptions, prices, and shutdown dates |
| | `GET /v1/admin/provider-organization` | Whose account the gateway's provider key belongs to (admin key) |

**Every knob the gateway takes is on the form.** The ones most calls leave
alone (`thinking`, `temperature`, `retry_policy`, `request_timeout_seconds`,
`fallback`, `cache`, `prompt_cache`, `provider_options`, image quality, video resolution, speech emotion)
sit under a collapsed *More options*, so a form still opens on the fields that
matter.

**The response says who answered and what it cost.** Chips under its status name
the engine and model that served the call, whether a fallback or the response
cache did, the difficulty tier when routed, `usd_cost` and `usd_total`, tokens,
cache writes, the thinking level, whether the engine applied the requested
temperature, and the remaining rate-limit budget.

**An unknown cost says so.** From gateway 3.7.0 a null `usd_cost` means the
price is not known, and `0` means nothing was charged. The page shows the first
as *unknown* everywhere, in totals too: `$0.02 + 1 unknown`. When the library
had to estimate a call's tokens, the page marks the cost as estimated.

**Prices, in the unit the provider bills.** From gateway 3.10.0 a price can be
per token, character, minute, second, or image. Model pickers, speech model
cards, and the limits screens show it that way, along with any price the
provider has announced and the day it starts. Prices change at the start of a
UTC day, so the page keeps them no longer than that.

**The request record.** Under the chips, *Request record* gives the request's
id and every provider call it made: the router's classifier, attempts that
failed, and the one that answered, each with its tokens, time, and cost. A
failed request has one as well. The id finds the same request in the gateway's
logs and cost file.

### Phones and tablets

The layout follows the width the workspace has, so a tablet with the sidebar
open lays out like a phone:

- Below 720 px of workspace (a phone, or a tablet with the sidebar open), the
  request and response become two views behind a *Request | Response* switch.
  Sending moves to the response, and its tab shows the status code. Screens
  that show their own results (the chat, a live voice session,
  Observability) stay put and mark the response unread instead.
- Both views stay mounted, so a live voice session or a half-filled form
  survives a look at the response.
- The sidebar is a drawer with the app's name, the gateway status, and a close
  button at the top. It also closes once you pick an endpoint. A search button
  in the header stands in for ⌘K.
- On a touch screen, buttons, tabs, and chips grow to finger size and the page
  hides keyboard hints. Text fields use 16 px type, so iOS does not zoom the page
  when you tap into one.
- It installs to a home screen with its own icon and name
  (`public/site.webmanifest`).

### Acting as: tags and attribution

Gateway 1.45 takes a `tags` object on every route that calls a model, and the
library writes each tag onto every event the call logs, cost events included,
as `tag_<name>`. The *Acting as* panel picks a customer and a project, and
every model call sends them as `customer_id` and `project_name`, the same
tags the sample console uses:

```json
{"engine": "claude", "prompt": "...", "tags": {"customer_id": "cus_acme", "project_name": "support-bot"}}
```

The second is `project_name`, not `project`, because the gateway sets
`project` itself and refuses it from a client. The panel checks every tag
against the gateway's rules as you type (names, lengths, the reserved list)
and says what the gateway would refuse, but still sends it, so you can see the real
400 `invalid_tags`.

The same panel holds the older attribution headers (`X-Caller-Id`,
`X-Session-Id`, `X-Workflow-Id`, `X-Team-Id`, `X-Project-Id`), which feed the
gateway's cost rollups, and `X-Model-Profile`, sent only on the routes that
take it. *Purpose* is a label for what the calls are for. It goes in the
request's `purpose` field, and only with the API key, because the gateway
refuses it from a user token or a run grant. Everything in the panel persists in
the browser's local storage.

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
command (key left as `$KEY`, or `$ADMIN_KEY` for operator routes).

### The gateway badge

The gateway status in the header reads `/health` and `/readyz` every 30
seconds and whenever the base URL changes. The status bar along the bottom
shows the gateway, library, and API versions and whether Redis is up, beside
this console's own version. A gateway that refuses the health check, or a URL
that is not a gateway, reads *not answering*.
Without Redis, run grants, model profiles, user-token revocation, and cost
rollups answer 503, and the badge says so before you send one. The badge turns
amber for a gateway older than the one this console was checked against
(`TARGET_GATEWAY` in `src/config/version.ts`), since newer screens may answer
404 or 422.

**Streaming renders as it arrives**, chunk by chunk with a running count.
Buffering the whole SSE body first would show a finished answer and prove
nothing about streaming. The console shows a terminal `error` event as a
failure even though the response began with 200 — the server had already sent the status line
when the stream broke.

**The conversation tab is a chat, with a tool loop.** History lives in the
page, because the service is stateless. As the service's contract requires,
the page stores each `conversation_token` as the content of an assistant
message, in the position that turn happened, and never looks inside it. Send once, then ask "What is my favorite color?" to watch context carry
across turns. The transcript fills the pane as a chat: your turns on the
right, the model's on the left, rendered as markdown, with streamed text
appearing as it arrives, thinking in a collapsible block, tool calls and
results as cards, and the model and cost under every reply. The conversation
survives switching to another endpoint and back.

- **The prompts come first.** Engine, model, and the system prompt sit at
  the top, then the chat and the message box. Everything else is below them.
- **You pick every kind of tool under the message box**, in panels that fold
  to one line each: *Built-in tools* starts closed, *Your functions* open, and
  *More options* closed. Built-in tools come
  first: the ones the provider runs, then the ones you run. Under them, *Your
  functions* covers function calling, the request's `tools` list. These are
  functions in your own app that a built-in tool can't reach, such as your
  database or your APIs. The model asks for one, your code runs it, and the
  next turn sends the result back; the gateway runs nothing itself. Two run in
  this page: `lookup_ticket` (sample tickets TCK-1042 to TCK-1044) and
  `get_current_time` (your browser's clock). The page answers each call with a
  neutral `tool_result` message, and the gateway turns those into the serving
  engine's own shape. The loop runs until the model stops asking, at most six
  turns. The *Look up a ticket* and *Ask the time* starters turn their
  function on.
- **Your own definitions** go in the *Your own tools* field under *More
  options*. Their calls stop the loop and wait for the results you
  type.
- **Fail-fast turn** sends one attempt with a 0.5-second deadline (or yours)
  and `retry_policy: "none"`, so a slow answer comes back as 504
  `provider_timeout` instead of the SDK retrying it twice first.
- **Files in a turn** go as media parts in the user message. Every later turn
  sends them again, and the provider bills them again.
- A turn that fails leaves no trace in the history, so you can send it again.

**Classification, the sample's cases.** The *Classification cases* tab asks a
batch of inputs one narrow question: which option fits, yes or no, or where
it sits on a scale. The eleven cases come from the sample console's
own definitions (slang by decade, bank statement rows, sarcasm, pager-worthy
log lines, spice levels, pump health, and four picture cases with the
sample's original pictures). *Compare engines* asks Gemini Decisions, Claude,
Gemini, and OpenAI the same question, side by side, and counts the inputs they
agree on. Type your own text to ask the case's question about it. Every input has
its own run button, you can stop a running batch, and a scoreboard totals
answers, cost, and latency. Where a case's own rules settle the answer (a
1920s phrase, a falling chart), the console holds an expected answer and
scores accuracy against it. Judgment calls, like whether a cat would knock
something off a table, have none, and the screen says the console wrote the
key.

The dedicated classifiers (Gemini Decisions, OpenAI Decisions, Jev) answer
through the classify routes, and each answer shows its probability. A chat model
answers through `POST /v1/structured`, with a schema that allows only the case's
answers and gives no probability. No classifier reads images, so the picture
cases go to chat models alone.

**Your own classifier.** *Pick one*, *Yes or no*, and *Place on a scale* take
your options, condition, or levels as rows to edit, and draw a bar for each
probability that comes back.

**Related & rank.** Type a phrase; a chat model writes five sentences related
to it to different degrees (as a list, through `/v1/structured`), one
`POST /v1/embeddings` embeds the phrase and all five, and the page ranks them
by cosine similarity, with a bar each. The writer's schema asks for exactly five
(`minItems` and `maxItems`), which Claude accepts from gateway 1.45.3 but
reads as guidance, so the page counts what came back and
says so in a note when it is not five.

*Compare two texts*, below it, embeds a pair in one call and shows their
cosine similarity, the sample's similarity pair. For pictures, clips, and PDFs,
use *Multimodal embeddings* beside it.

**Examples.** The structured tab has the sample's two examples, contact
extraction and a trip plan, beside the default: one click fills the prompt
and its schema.

**Generate a sample.** The completions, structured, images, videos, and speech
tabs have a button that has Claude Haiku write a fresh input for the tab, as
the sample's screens do. It is an ordinary tagged, priced call, and it shows
in Observability.

**Voice, both directions.** The speech tab offers the voices and audio formats
from `GET /v1/voices` as cards, each voice with a sample to hear. An *Engine*
picker (gateway 3.6.0) and a *Speech model* picker sit above them, and
everything below follows the choice. Emotion is open on GPT-4o Mini TTS
and warns on the HD and standard models, which refuse it, and each voice
sample speaks with the chosen model. After a clip plays,
*Transcribe it back* sends it to `POST /v1/transcriptions` and scores how many
of the words came back, the sample console's speech-to-text round trip. The transcription tab records
from the microphone (the browser's own `audio/webm;codecs=opus`, or
`audio/mp4` on Safari, sent as is) or takes a file, and shows which engine
heard it and any that failed first. You can choose each engine's model, and
which failures move on to the next engine. The audio travels base64 in JSON, so it
counts against the gateway's general 1 MiB request limit: a minute of speech
fits.

**Speech while it is made.** *Streamed speech* and *Streamed dialogue* play
each piece of audio as it arrives and say how soon the first one came. *Stop*
closes the connection, which ends the speech. The provider still bills the audio
it had made, and the gateway's figure for it never arrives, so the page shows
that cost as unknown. What you heard stays as a WAV file. The page offers only
the models that report they can stream. If the provider ends the speech before
the text does (an error from gateway 3.10.0), the page says it was cut off and
marks the clip, so part of a speech never passes for all of it.

**Several voices in one clip.** *Text to speech* and *Streamed speech* have a
*Speakers* choice under the model: one voice, or several. With several, the form
lists the speakers, up to as many as the model takes. Give each a name and a
voice, and hear a sample of it. Then write the lines, pick who says each one, and
add a note on how to say it if you like. The request goes to the dialogue route,
and the model speaks the whole script in one take. If the chosen model has only
one voice at a time, choosing several switches to one that takes more. The
*Dialogue* and *Streamed dialogue* screens open the same script directly.

**Live speech to speech.** The `WS /v1/speech-to-speech` tab holds a spoken
conversation the way the sample console does, through the gateway: pick
Nova Sonic or OpenAI Realtime, a voice and a turn-detection mode from the
model's capabilities, and press *Start talking*. An AudioWorklet
(`public/pcm-worklet.js`) resamples the microphone to 16 kHz 16-bit PCM and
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
- Controls the model's capabilities rule out stay disabled, and hovering one
  says why. Leaving the screen ends the session and releases the microphone;
  *Continue the last session* still has what it said.

**OpenAI-compatible routes.** An OpenAI SDK reaches the gateway by changing
`base_url`, and these four tabs show what it gets back: OpenAI's own shapes,
plus an `ai_api_unified` object naming the engine and model that answered and
the cost. The model field suggests every id from `/openai/v1/models`
(`<engine>:<model>`, a bare engine, or `auto` to route by difficulty). Chat
streams OpenAI's chunks to `data: [DONE]`; Responses streams its named events
to `response.completed`; the page counts each frame type and shows the
outcome the last one carried. The Acting-as tags go as OpenAI
`metadata`, which the gateway turns into tags. Under every answer, *The same
call from the OpenAI Python SDK* prints the request as SDK code, attribution
headers included. Behind *More options* are the sampling and tool fields the
gateway passes on: `top_p`, `stop`, and `seed` on chat, `temperature` and
`top_p` on Responses, `tool_choice` on both (a word, or a function's name),
and Responses' `safety_identifier`.

**The response cache.** `GET /v1/admin/cache`, with the admin key, draws the
cache as two tables: hits, misses, hit rate, and dollars saved per operation,
then each live entry's operation, model, age, time left, what a hit saves,
and size. Only metadata: keys are hashes, and the tab shows no prompt or answer.
Clearing goes through `DELETE`; against a gateway before 1.45.2, which does
not admit it across origins, that tab prints the curl command with
`$ADMIN_KEY` instead.

**Difficulty routing, classify only.** The route tab sends a router document
and a prompt to `POST /v1/route`, and the answer names the tier, how it was
chosen, the classifier's confidence, and the tier's candidates, without
running them. *Preview a route* asks the deployment's own router instead, and
adds the most the request could cost. The example router classifies with Google's Gemini Decisions
engine and falls back to Claude.

**Completions can carry files.** Pick images, PDFs, or text files, which go
base64 under the gateway's 28 MiB media limit, or pick a file this
console generated (an image, a clip, a video), which costs the body nothing
because the bytes never leave the server. Generate an image, pick it, and ask
about it: that round trip is the demo.

**A streamed turn shows its keepalives.** From gateway 2.2.0 (library
4.16.0), claude, openai, openai-responses, google-gemini, and bedrock stream a
conversation turn as the model writes. Before that, only Claude did, and the
others sent the turn whole when it finished. Until text arrives, the gateway
sends an SSE comment every 15 seconds. The status line counts them, so a quiet
stream reads as waiting. On a streamed turn,
`request_timeout_seconds` limits the wait for each piece, so a long answer can
run past it.

**A stream can fail partway.** When a streamed turn fails after some text has
arrived, the chat keeps that text and marks it cut off. It stays out of the
history, and your message stays in the box to send again.

**Two progress bars.** While a
video generates there are no bytes, so nothing can be measured: the service
publishes a figure and says whether it measured it. The page draws the generating
bar hatched and labels it *estimated* when that figure came from elapsed time rather
than from the provider, so a guess never looks like a measurement. While an
artifact downloads, the page counts the bytes read against `Content-Length`
itself.

**Tick "simulate a dropped transfer"** on the artifact tab to see the point of
`Range`. The console aborts the download at the halfway mark, resumes it with
`Range: bytes=N-`, then rejoins the two halves and compares them. Generation is
the expensive half, and the caller has already paid for it by then, so a failed transfer has to
be a re-download.

**Batches take four tabs, one per call.** Submit returns a
`batch_id`, and the status, results, and cancel tabs offer it back with its
engine and model filled in. The engine travels with it every time, since a
batch lives in one provider's account and the id alone does not say which. From
gateway 3.0.0 a batch opens only for the key that submitted it.

**Clearing the key shows the real 401.** The console always sends `GET /health` without
one, so both the public and gated paths are visible.

## Configuration

Nothing needs configuring at build time. The API base URL comes from the query
string (`?base=`) or the Connection dialog, and the console remembers it. You
set the keys in the same dialog. So you can serve one build from anywhere and
point it anywhere. Defaults are `http://localhost:8080`, `local-dev-key`, and
`local-admin-key`, which match a service started with its own `make serve`.

## Versioning

Semantic versioning, independent of the service. The version lives in three
places, kept in sync: the line under this file's title, `version` in `package.json`, and
`APP_VERSION` in `src/config/version.ts`, which the status bar shows. `TARGET_GATEWAY` in that same file names the gateway release
the console was last checked against.

`1.0.0` marked the console covering the service's full v1 surface. `2.0.0`
rebuilt it on React, TypeScript, and Vite with a sidebar layout. It covers the
same endpoints, but it now needs Node to build and is no longer a folder of
static files. `2.1.0` turned typed fields into pickers. `2.2.0` made it work
on phones and tablets, and gave it a name, an icon, and a home-screen
manifest. `2.3.0` added the app header and the status bar with the versions,
collapsible sections in the sidebar, and a close button on the phone drawer.
`2.4.0` follows gateway 1.46.0: a speech request chooses its model, and the
voice catalogue lists the engine's models. `2.4.1` puts a clear button on
optional text boxes, such as a speech request's emotion. `2.5.0` adds the
provider switch, which sets the engine on every screen at once. `2.5.1` says
plainly when a screen's code did not load (usually a stopped `make serve`)
and offers a reload, and gives background reads one retry policy. `2.6.0`
reads a local gateway and its keys from `.env.development.local`, so a reload
keeps the connection. `2.6.1` rewords this README and the text the app shows
in plainer language. `2.7.0` follows gateway 2.1.0 and library 4.15.0: a
built-in tools picker on Completions and Conversation, with each answer's tool
uses, fee, and sources. `2.7.1` reads the tool fee from `builtin_tool_usd` and
`usd_cost` alone, the only pricing fields the gateway sends. `2.7.2` explains a
400 with no `error` code: the gateway's own checks refused it, and its `detail`
says what to change. `2.7.3` keeps the text of a streamed turn that fails
partway, marked cut off, ready for library 4.16.0, where every major engine
streams turns. `2.7.4` follows the gateway 2.1.0 release: it checks the gateway
at `/health`, which works on Cloud Run, and explains an advisor model that a
user token doesn't allow. `2.8.0` offers the built-in tools you run (shell,
text editor, memory, apply patch) on Conversation, where you type each result,
and Approve and Deny buttons for MCP approval requests. `2.8.1` follows gateway
2.2.0 and library 4.16.0, where every major engine streams turns as the model
writes. `2.9.0` puts every kind of tool on Conversation in one place, your own
functions as cards beside the built-in tools. It replaces the tool-use demo,
and the plain `openai` engine now shows OpenAI's tools. `2.9.1` folds the
tool panels and the options to one line each, built-in tools closed at first.
`2.9.2` puts Conversation's prompts first: the system prompt, the chat, and the
message box sit above the tools and options. `2.10.0` follows gateway 2.3.0 and
library 4.17.0. Videos offers Gemini Omni Flash and Nova Reel, since Sora and
the Gemini API's Veo models are shut down. Images defaults to Nano Banana 3.
Spend by group counts requests priced from estimated tokens. `2.11.0` follows
gateway 3.9.0 and library 4.32.1. It adds twelve routes: the model catalogue,
three classify routes and their limits, route preview, multimodal embeddings and
embedding limits, the provider account, streamed speech, and two for dialogues.
It reads the request record and shows an unknown cost as unknown. Nova Reel is
gone, since Amazon shut it down. `2.12.0` puts several speakers on Text to speech
and Streamed speech, with a voice for each and a speaker for every line.
`2.13.0` follows gateway 3.10.0 and library 4.33.0: speech and transcripts have a
cost, estimated costs are marked, prices show in the provider's own unit with any
announced change, and speech that ends early says so.

Bump **minor** when you add a screen or field, **patch** for fixes and copy
changes, and **major** if the console stops working against a service version it
previously supported.

## Contributing

`main` takes changes through pull requests. Run this once per clone:

```bash
make hooks          # git config core.hooksPath .githooks
```

That installs a `pre-push` hook that refuses a direct push to `main`. A GitHub
ruleset enforces the same rule on the server, so the hook just fails faster.
It guards this clone only, and `git push --no-verify` bypasses it.

Every pull request runs `.github/workflows/ci.yml`: typecheck, lint, test,
and build. `make verify` runs the same steps locally.

## Development

```bash
make serve          # dev server with hot reload
npm test            # unit tests, plus a render of every endpoint (Vitest + Testing Library)
npm run typecheck   # tsc, strict
npm run lint        # oxlint
make build          # production bundle in dist/
```

### How it fits together

One typed registry declares every endpoint (`EndpointSpec` in
`src/endpoints/types.ts`), and everything else reads it. The sidebar, the
command palette, the page header, and the generic form are all built from the
declarations, so a plain request/response endpoint needs no UI code of its own.
An endpoint that is more than one request (a chat, a live voice session, a
comparison) names a `screen` component instead. An endpoint whose answer is
richer than JSON names an `after` renderer, which returns React nodes for the
response pane.

A field declares what it holds and where its values come from, never which
widget draws it: `choices` (a fixed, described list), `source` (a live
catalogue such as `voices` or `recent-batches`), `range`, `quick`, or
`templates`. `when` names the sibling field it depends on. `FieldControl` picks the control: buttons for a few short
choices, cards when each needs a line of explanation, a searchable list
otherwise. A choice can carry `fills`, other fields of the form it sets.

State lives in small Zustand stores, one per concern: the connection, *Acting
as*, each endpoint's form values, the response pane, the ledger, and the UI.
Code outside React reaches them through plain accessors (`connection.base()`,
`actingAs.tags()`, `pane.write(...)`). The model catalog, the gateway status,
and other server reads go through TanStack Query, which caches and
deduplicates them.

| Path | Holds |
|---|---|
| `src/App.tsx`, `src/main.tsx` | The shell: app header, sidebar, page header, workspace, status bar, dialogs; providers |
| `src/endpoints/registry.ts` | Every endpoint's declaration, grouped by capability |
| `src/endpoints/meta.ts` | Each endpoint's title, one-line summary, and route for the nav |
| `src/endpoints/fields.ts` | Field declarations several endpoints share |
| `src/endpoints/examples.ts` | Described choices the gateway does not publish (sizes, video and embedding models) and templates for long fields |
| `src/components/app/` | App header, status bar, sidebar, page header, command menu, dialogs, and shared building blocks (tables, stats, code blocks) |
| `src/components/request/` | The generic form and the field control that picks a picker for each field |
| `src/components/pickers/` | The pickers: searchable list, buttons, cards, voice cards, slider, one-click values, templates, and `useChoices`, which feeds them |
| `src/components/response/` | The response pane: status, chips, JSON, request, cURL |
| `src/components/ui/` | shadcn/ui primitives, generated and owned here |
| `src/stores/` | Connection, *Acting as*, forms, response, ledger, recent IDs, UI |
| `src/lib/runner.ts` | Sending a declared endpoint and routing its answer |
| `src/lib/http.ts` | Credentials, attribution headers, tags, SSE reading, the ledger hook, cURL |
| `src/lib/stream.ts` | Drawing the gateway's SSE streams as they arrive |
| `src/lib/media.ts` | Artifact downloads with progress, images, video jobs, speech |
| `src/lib/catalog.ts` | Models from `GET /v1/models` and `GET /v1/catalog` |
| `src/lib/choices.ts` | Catalogues turned into described choices: voices, formats, models, engines, recent IDs |
| `src/lib/pricing.ts` | A price in words, whatever unit it is in, and how long to keep one |
| `src/lib/request-record.ts` | The gateway's record of a request: its id and every provider call |
| `src/lib/speech-stream.tsx`, `src/lib/pcm-player.ts` | Speech played as it arrives, and kept as a WAV file |
| `src/lib/dialogue.ts` | A dialogue's script, and why the gateway would refuse it |
| `src/lib/voice.ts` | The voice catalogue, voice samples, one transcription call |
| `src/lib/realtime.ts` | The speech-to-speech socket, capture, and playback |
| `src/lib/tools.ts` | The tools the console runs when a model calls them |
| `src/screens/` | The multi-call screens and the richer response renderers |
| `public/pcm-worklet.js` | Microphone capture and resampling, on the audio thread |
| `public/assets/` | The sample console's original pictures |
| `public/favicon.svg`, `public/site.webmanifest` | The icon (with PNG sizes beside it) and the home-screen manifest |
| `src/hooks/` | The workspace's measured width and the phone breakpoint |
| `src/config/` | The app's name, its version, the gateway version it was checked against, and links to the related repositories |
| `docs/` | The screenshots on this page |

Adding an endpoint means adding an entry to `ENDPOINTS` in
`src/endpoints/registry.ts` and its title and summary to `META` in
`src/endpoints/meta.ts`. The registry test fails if either is missing.

Adding a shadcn/ui component: `npx shadcn@latest add <name>`.

## License

MIT, the same as [ai-api-unified](https://github.com/davecthomas/ai-api-unified).
See [LICENSE](LICENSE).
