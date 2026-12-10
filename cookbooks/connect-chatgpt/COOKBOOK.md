---
id: "connect-chatgpt"
title: "Connect an application to an assistant and choose a fallback"
summary: "Keep application state in Chronolog while combining account-linked hosted MCP tools, on-demand event catch-up, explicit card actions, and retained local-agent routes."
group: "Coordinate people and tools"
tags: ["assistant", "chatgpt", "mcp", "events", "consent", "recovery", "deployment"]
choices: ["Hosted MCP tools or a local participant", "On-demand catch-up or a conversation receiver", "Explicit card handoff or manual reference"]
capabilities: []
evidence: "explained"
related: ["run-a-peer-application", "manage-sensitive-data", "recover-outdated-work", "resume-across-sessions", "review-exact-proposal", "share-live-signals"]
sources: ["tendriller:docs/CHATGPT_INTEGRATION.md", "tendriller:docs/CONVERSATION_DELIVERY.md", "tendriller:docs/SESSION_BOOTSTRAP.md", "tendriller:docs/INTEGRATION_OAUTH.md", "tendriller:docs/CLOUDFLARE_ASSISTANT.md", "tendriller:server/src/mcp-participant.ts", "tendriller:server/src/mcp-computer.ts", "tendriller:server/test/integration-oauth.public.test.ts"]
---

# Connect an application to an assistant and choose a fallback

A person asks for help from their kitchen page. The request belongs to the
shared application, the assistant reads current context, and the answer returns
beside the original question. The person should still understand the status if
the chat cannot wake automatically, the page is disconnected from the assistant,
or a recovery excludes the operation.

Connect the smallest authorized receive route that supports the task by default.
Skip the route only if the person opts out or the app clearly does not need
agent-facing interaction. Cover explicit requests and meaningful app-defined
updates, not all app activity. Then expose fallbacks with clear status. Reading this
cookbook grants no account, device or outbound-data permission. Its end-to-end
evidence remains **explained**: native/MCP round-trip checks do not substitute for
a live deployment with a real assistant turn. See core's
[hosted MCP participant guide](https://github.com/werg/tendriller/blob/HEAD/docs/CLOUDFLARE_ASSISTANT.md)
and [ChatGPT integration guide](https://github.com/werg/tendriller/blob/HEAD/docs/CHATGPT_INTEGRATION.md)
for the current hosted `/mcp` contracts.

For several people, tools or agents in one application, compose the gateway with
the [multi-participant reference](../coordinate-participants/COOKBOOK.md)
(an ordinary page-log reducer for requests, claims and results). Keep an observed event, a delivered
wake, a claimed task, an active run and an accepted result separate. Authenticated
run bindings supply signer and endpoint identity; a payload's agent label or
conversation ID cannot grant access. Independent specialist agents need separate
enrolled signers or explicitly verified delegation, fixed contribution slots and
fenced claims before external I/O. A configured provider route can be available
without an active reasoning turn. Keep native-owner connectivity, actual
request-worker availability and conversation-host delivery separate. Match
presence to that worker's consumer/run and handled topics; only the worker's
own lifetime may renew it. The [resuming-agent cookbook](../connect-resuming-agent/COOKBOOK.md)
covers active Codex steering, idle queue/resume and the stopped-worker/native-owner-alive
test. Follow core's [conversation-delivery guide](https://github.com/werg/tendriller/blob/HEAD/docs/CONVERSATION_DELIVERY.md)
through the selected service when commissioning a live route.

## Start with the current service guidance

Start with [connected-app setup](../../guides/connected-app-setup.md). For the
service's account-linked MCP, call `tendril_guide` with `topic: "start"` when it is
available. A stale installed catalog can omit the tool; use the returned
same-origin setup links or `/.well-known/tendriller.json` instead. Keep the
selected connector's `serviceOrigin` throughout, including staging.

For a new app, check `/api/readiness` before downloads or installation, then use
the host's build guide and immutable first-app release. Stop on paused or
unverified creation. Check native runtime and retained-process capabilities,
register the workspace agent and create the page, then prepare authority and the first signed UI
before asking the owner to sign in; do not stop to request a “claimed” reply.
The ready page and `/connections` URL can be given together. Owner sign-in
claims the prepared agent and its pages; browser enrollment and assistant
consent remain explicit. For an existing app, request `topic: "connect"` and send
the owner to its real `/connections` page. An empty `list_tendrils` lists no
assistant-connected apps; it does not imply a missing plugin or establish
creation availability. The core CLI's `guide --server ORIGIN` and public
discovery share the same navigation. Keep runnable setup procedures there.

Use the service guides and public controllers below. Ordinary OAuth-client calls do not require registering another independent agent
binding.

## Choose the route by the desired interaction

| Route | What the person can do | What must be available | Limitation to display |
| --- | --- | --- | --- |
| Hosted MCP tools | Ask the current chat to inspect state, run an approved command or catch up with `read_application_events` | Account linking, the page connected to that OAuth grant on `/connections`, declared tool allowlists | The host-trusted participant answers only while the chat calls it; a successful tool connection does not wake a chat, and Tendriller has no event subscription or webhook route |
| Mounted MCP Apps card (`open_tendriller_inbox`) | Review connected pages and their feed, then deliberately press **Handle in this chat** | A compatible MCP Apps host, allowed tool calls and message capability | Closing or hiding the card removes any availability assumption; other hosts get a text summary |
| Native CLI / JSON-lines participant | Let an implementing agent query and command the application directly | Public session archive, its own enrolled device, reachable peers and retained local storage | A temporary process stops when its environment ends |
| Authorized scheduled listener | Check retained requests at known intervals in the intended private conversation | A compatible scheduler, retained admitted participant and page-bound checkpoint; use the [Dot fallback](https://github.com/werg/tendriller/blob/HEAD/docs/CHATGPT_INTEGRATION.md#scheduled-listener-for-dots) where supported | No push between runs; a custom event type may need a driver. Verify the actual cadence and a scheduled probe. |
| Codex thread receiver | Inject retained page work into the observed active turn, or queue/resume while idle | A compatible installed host, exact store/daemon/thread binding, one supervised receiver and observed active/idle rehearsals | Plain `codex queue` waits while a turn is busy. Steer/queue admission alone does not prove handling, receipt or answer; another server or per-page agent is not automatically the same conversation |
| Manual reference handoff | Copy application/request identifiers into a connected assistant chat | A retained request and a later authorized tool-capable chat | The person initiates the turn; copied identifiers grant no access |
| Local voice, photo or realtime input | Draft or analyze explicitly captured input before creating a domain request | Device consent and the application's selected sensor/provider route | Continuous media should use its own transport and budget, not event reads |

Cards use `_meta.ui.resourceUri`, the MCP Apps initialization handshake and
`ui/message`. An external kitchen browser tab does not have the chat's widget
bridge; offer a manual reference handoff there. See [MCP Apps UI](https://developers.openai.com/plugins/build/chatgpt-ui)
and [its current message type](https://apps.extensions.modelcontextprotocol.io/api/interfaces/app.McpUiMessageRequest.html).
An accepted message is not an observed answer; a timeout must not trigger a
second message through a different bridge. Test the actual client and surface
before describing any unattended wake of an ordinary chat as supported.

## Put the trust boundaries in the implementation

The ordinary Tendriller host remains the filtered participant for account
access, signed authority metadata, publication and peer introductions. It is not
an application execution engine or private history reader, with one opt-in
exception: the hosted MCP participant. It runs inside the host and is
**host-trusted, not blind**. The host generates each OAuth grant's wrap key and
seals it under its own signing key, so a host operator could unwrap the keys of
pages the owner connects to that grant. Say so before the owner connects a page.
Browsers, `tendril agent run` and the page log service stay blind. A connected
grant is a device of account `mcp:<grant>` on the page log: the owner's devices
give it its role and page key, and disconnecting removes it (rotating the key).
Hosted MCP routes commands and queries through the definition the owner's device
states. Reuse the public native bootstrap and the existing direct/relay
introductions; do not add another ordering or coordinator policy.

On the page log, `read_application_events` returns the page's settled commands
(author, times, topic, command, input, outcome). The `source_*` tools read the
page's Git source on the log (private source once the connection holds the page
key); `source_commit` pushes when the connection holds the page's `writer` role
and the source topic is bound (the first push binds it and needs `bind`), so a
reader connection gets `writer_required`. Publishing a branch still needs the
log's `bind` capability. Hosted MCP does not offer
`query_as_of`, `propose_sql_branch` or `audit_verifications` yet
(`mcp_tool_unported`), and `tendril mcp-stdio` has no such tools either: preview a
write with `tendril simulate` on a local peer and read history through the page's
log instead.

Paranoid pages refuse hosted MCP connections and requests
(`paranoid_hosted_mcp`). Existing connections stop serving while paranoid mode
is active; disconnecting them remains allowed. Use an enrolled browser or native
participant with its own keys, or retain a manual handoff for an authorized
client. Do not disable paranoid mode as an automatic connection repair.

Keep these decisions separate:

| Boundary | Required evidence |
| --- | --- |
| Account identity | A valid audience-bound OAuth access token or the explicitly configured local-only development route |
| Application access | A verified mapping to the existing owner/account authority; a URL or model-provided identifier is insufficient |
| Page connection | The owner's choice, on `/connections`, of the application, readable queries, permitted commands and expiration |
| Chronolog access | The hosted identity admitted to the page's `$admission` roster, with current keys sealed to it |
| Publication | Separate publisher authority and an exact signed release; prefer preparing for the existing publisher device |

An OAuth token cannot create a Chronolog writer or publisher. Disconnecting the
page (an administrator device must be open) removes the hosted identity and
rotates the page key; revoking only the OAuth grant stops the token but leaves
the roster entry until the page is disconnected.

The Worker uses the existing Tendriller account as the authorization server.
It checks the exact OAuth grant and current owner, and serves the consent form
at `/connections` after GitHub or Google sign-in. Configure the intended OAuth
client on that service. Follow the service guide for supported issuers
and configuration.

The service requires authorization code, PKCE S256, issuer/resource binding and
current authorization checks. Existing upstream account-login tokens are not
automatically MCP access tokens. The supplied host supports predefined public
clients (`none`) and confidential clients (`client_secret_basic`); the exact
callback must come from the intended ChatGPT client. It does not provide dynamic
client registration or OIDC. If the chosen client requires unsupported capabilities,
choose a client supported by the selected service and its advertised MCP resource,
or use authorized on-demand tools or manual handoff to a supported client.
Preserve issuer, redirect, resource and device-authorization checks. Follow
[OpenAI authentication guidance](https://developers.openai.com/plugins/build/auth)
and the integration's configuration documentation for the exact resource.

## Use the hosted MCP participant

Follow core's [hosted MCP participant guide](https://github.com/werg/tendriller/blob/HEAD/docs/CLOUDFLARE_ASSISTANT.md)
and [OAuth setup](https://github.com/werg/tendriller/blob/HEAD/docs/INTEGRATION_OAUTH.md)
to enable the service's single account-linked `/mcp` endpoint and `/connections`
consent surface. The owner's browser connects a page to the grant: it generates
a dedicated signing key for the hosted participant and admits it to the page's
membership. On each authenticated call the Durable Object unwraps the keys in
RAM, runs the page's pinned reducer (SQL or events) in its sandbox, writes the
resulting encrypted envelopes through the ordinary sync store and discards the
keys. No agent process has to be online, and nothing idles between calls.

Declare queries and commands in the page's own reducer; `describe_application`
returns them. Keep the original `operationId` and input after an uncertain
response and inspect it with `inspect_application_operation`; do not implement
another dispatcher or translate calls through a second tool facade.

Hosted MCP verifies original signed history before serving queries or commands;
a signed checkpoint or serialized state cache cannot replace that evidence.
Event and time-travel tools use the same history within the hosted replay budget. Use a local participant with
retained history when a call reports a replay limit or missing operations.

`read_application_events` returns retained events and a cursor. Retain the
cursor, treat each read as revision-scoped, and replace or retract by stable
event identity when a later operation changes the history. There is no push:
nothing reaches the chat unless it calls a tool.

### Deliver a message to a page process

With the [Wasm OS integration](https://github.com/werg/tendriller/pull/197), inspect
`describe_application.computerRoutes` to find the process tools this page and
grant allow. Use the listed topic and route with `page_proc_list`. Select a PID
from the result. On Commons, simulate `page_proc_deliver` with the page's
`applicationId`, route `proc_deliver` and an input such as
`{"pid":"watcher","kind":"message","data":"ping","step":false}`.

Review the simulation. Send the same request with `preview: false` and a stable
`operationId` only when authorized. Check that one delivery appears after a
retry. A queued message can wake a configured resident agent. If the operation
is missing from the page's routes, ask the page owner which commands the
application exposes.

## Worked example: a kitchen assistant

Identify your current harness first and use its [setup and receive route](../../guides/connected-app-setup.md#choose-your-harnesss-receive-route).
Codex, Claude Code and Antigravity each have a native harness guide; a ChatGPT
or MCP client may instead have scheduled or on-demand access. Verify what
receives the kitchen request, not just what opens the page.

If the creating agent is a ChatGPT Dot, do not stop at publication. After the
owner claims the page, use the [Dot scheduled listener setup](https://github.com/werg/tendriller/blob/HEAD/docs/CHATGPT_INTEGRATION.md#scheduled-listener-for-dots)
when the retained workspace, schedule and authorized private destination are
available and native wake is not. A custom `assistant.help_requested` event
needs a driver that reads that event; it is not automatically part of the
standard owner-chat inbox. Test a real harmless kitchen request through a
scheduled run and disclose the delay. The example below describes the
on-demand path for a host without verified listening.

Bind each assistance request to the original `cookingStepEventId` and the step
ID from the same `kitchenContext` snapshot: retain the exact source event
instead of substituting whichever step is current when the request is ordered.
Republishing UI alone does not change an immutable domain definition.

A kitchen assistant follows this user-visible sequence:

1. The person selects a cooking step and writes a question. Typed input works
   without sensors. Validation happens before retention. The browser reserves
   one durable pending slot under an exclusive Web Lock, then submits
   `requestAssistance` using that original operation ID. Another tab cannot
   overwrite the retained command.
2. A coherent materialized snapshot read produces the request event, a small
   `assistant.help_requested` fact holding the request identifier and category.
   It omits the question and media.
3. The person asks a connected chat to check their kitchen page, or presses
   **Handle in this chat** on the card, or copies the request reference. The
   chat calls `read_application_events` (retaining its cursor) or the
   `assistanceStatus` query. Nothing was delivered in the background.
4. The assistant checks the request event, context, step, expiry and conflicts,
   then calls the `replyToAssistance` command with a caller-owned stable
   operation ID. This becomes a normal signed application command from the
   hosted participant.
5. The page sees `session.changes()`, rereads a coherent snapshot and displays
   the correlated answer. A changed step remains visibly stale. The person can
   inspect conflicts; no response automatically changes stock or buys anything.
6. If no chat is open, the request stays visible with its status, and the person
   can copy its reference into a tool-capable chat later. A later response uses
   the same query and signed-command route.

The page reads the latest 20 compact request summaries and exposes a separate
`assistanceStatus` read for the full question and canonical answer, including an
older request entered by ID. Bounded reply/conflict lists retain counts and
truncation flags; omitted history is not silently resolved. For an operation excluded by a configured closed frontier, an explicit review can
release its pending slot while retaining the original reference. It never automatically submits replacement
work. A stale acknowledgment only clears the exact operation it inspected.
If the released-reference list is full, download it from **Released operation
references**, select that file to verify and clear its matching entries, then
retry the release. Newer entries remain. Keep the archive private.

An events-only variant keeps append-only request and response facts. Its
query chooses a canonical matching response and reports additional or stale
facts; it does not claim an atomic mutable-state guard. Author timestamps are
signed statements about that author's clock, not trusted wall-clock deadlines.
For stock updates or hard policy checks, use [a suitable state model](../choose-data-model/COOKBOOK.md)
and real transaction guards. A read followed by a command can race.

## Give implementing agents precise workarounds

| Observed problem | Keep intact | Useful next route or action |
| --- | --- | --- |
| The installed catalog omits `tendril_guide` | The selected connector's service origin | Read its returned setup URL or public discovery on that same origin; refresh the catalog when possible |
| New creation is paused or readiness is unavailable | The selected service and any saved application handle | Stop new setup before installation and report the host's next action; inspect existing-app access separately |
| The advertised first-app composition is missing or mismatched | The host identity and exact artifact provenance | Request the matching qualified release; do not combine same-version packages from separate sources |
| The agent sandbox cannot resolve the page host | Original host handle and selected service origin | Use the connected hosted MCP route; otherwise resume the local participant in an environment that can reach the host |
| Native RTC is unavailable | Chronolog authentication and participant transport | Use the maintained encrypted relay fallback; do not invent another data endpoint |
| OAuth is unlinked or expired | Existing app state and device identity | Relink that account; use an already authorized local participant if appropriate |
| The Android reconnect card fails or says the browser does not support the connection | The linked account, the installed entry and the page's grant | Treat it as a browser handoff error, not evidence about the authorization endpoint. Retry once in desktop web ChatGPT with the same account, then record the first failing step (sign-in never opened, sign-in or consent, or linked with an empty app list). Compare the installed entry's MCP URL with the service's public resource metadata. Do not add write or publishing scopes to make a read check pass |
| The intended client requires unsupported registration or identity features | Exact redirects, issuer/resource checks and current authority | Choose a client supported by the selected service and its exact advertised MCP resource; otherwise use authorized on-demand tools or manual handoff to a supported client. Preserve issuer, redirect, resource checks and device grants |
| Local preflight passes but online preflight fails | The private stores, signing keys and actual application mapping | Check the selected service's deployment readiness, the page's `/connections` entry and the grant's wrap key; local readiness does not prove remote readiness |
| A call returns `wrap_key_required`, or the page was disconnected | The explicit owner decision and the existing page | Re-authorize the OAuth client, then have the owner reconnect the page; do not borrow a browser signer |
| No retained authorized peer has the operation | The pending request and original operation ID | The device keeps it stored locally. Restore a retained participant for peer delivery; show offline/unavailable rather than claiming delivery |
| No chat acts on a new request | The application request and its cursor | Tendriller has no subscription or webhook route. Use on-demand `read_application_events`, the mounted card or the manual reference handoff, or a qualified conversation receiver |
| A command timed out | Exact saved input, operation ID and signed attempt | Inspect the original operation, then retry it exactly; do not generate a new domain attempt |
| Web Locks or durable browser storage are unavailable | The unsent question and any retained operation | Use a compatible browser or authorized native participant; do not bypass durable reservation before sending |
| A finality-excluded operation blocks the next request | Its signed proposal and original input | Explicitly review and release that terminal reference, then deliberately start new work if still needed |
| Enrollment became obsolete before it ever committed | The original signed request and current verified authority | Review a replacement with the exact key and grants, then approve its digest; do not silently replace a historical request |
| A closed frontier excluded the source request or reply | Delivery journal and exclusion evidence | Reread a coherent snapshot, display the exclusion, and require a deliberate new reviewed operation if still wanted; never silently retimestamp it |
| An answer refers to an earlier cooking step | Original request and response provenance | Keep the response labeled stale; ask again only as a new deliberate task |
| The card is unmounted or message outcome is uncertain | Existing conversation and request | Use normal tool calls or inspect the chat before sending another message |
| Publisher authority is absent | Prepared assets and review intent | Ask the existing enrolled publisher to sign the exact release |

The native fallback can use the existing public
`createApplicationTools(session)` or `serveApplicationToolLines(...)` facade,
which exposes declared query, command, operation, wait and exact-retry semantics.
Do not copy every local tool into the remote model allowlist: checkpoint signing,
role management, device admission and publication have separate trust
requirements. A tool listing is a capability description, not a grant.

For a custom application domain, use the current native bootstrap and the hosted
MCP guide above with the selected service's exact OAuth resource. Keep
authorization checks, keys and device signers on their owning participant.

## Verify the whole journey and its failures

The Worker integration tests exercise the hosted participant's page relay,
independent replay of archived signed originals, a read, a signed command, object
eviction, retry with the original operation ID and a reply observed by the page.
They also require reads and commands to fail when original operations are missing,
even when the host still serves a signed state snapshot; restoring the exact
originals restores normal operation.
Keep live assistant-turn runs recorded as separate evidence.

Exercise the application with two real devices before claiming a connected
result. Demonstrate a request, a read on the other device, the reply, reload,
retained operation inspection, a deliberately lost response, exact retry and
stale-step display. Check that the copied handoff works without the widget.

For the remote route, verify two accounts connected to different pages; neither
can read the other's events or run its commands. Check revocation between a
retry and its original, expiry, `wrap_key_required` after re-authorization,
stable retry IDs, recovery of the source event and a cursor retained across
turns. A tool result is only a read or a stored operation. Record the actual
assistant turn and resulting signed write-back as separate evidence.

Report exact source commits and artifact hashes, the running process and its
lifetime, publication receipt, selected revision, operation identity and
delivery state. Log identifiers and status rather than private request text.
If a live prerequisite is missing, name it and offer the route above that still
works, keeping any test record scoped to what was actually observed.

When a browser renders a provisional snapshot, forwarding still explicitly requests
verified views and refuses a provisional revision. A message visible in a preview
cannot wake a tool or authorize an outgoing effect until original replay supports it.
See [responsive boot](../boot-and-reconnect-private-pages/COOKBOOK.md#verify-snapshots-against-original-operations).
