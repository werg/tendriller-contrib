# Set up a browser-first application on the selected service

Use this entry for a new Tendriller application or an assistant connection. Core
owns runnable setup and public packages; this collection helps choose guarantees
and recognize completion. A cookbook or source checkout does not choose the
person's deployment or certify its installed release.

## Discover the selected service first

Keep the exact origin supplied by the person or returned as `serviceOrigin` by
the selected connector. Use it for discovery, readiness, setup, saved handles,
owner sign-in and assistant access. Never switch deployments because creation is
paused or an installation fails.

Start at `/api/service` and `/.well-known/tendriller.json` on that origin. In MCP,
call `tendril_guide` with `topic: "start"` when available; otherwise follow the
returned same-origin setup/build links. An empty application list is not evidence
that the connector is missing or that creation is permitted.

**Before new-app downloads or installation**, read `/api/readiness`. Use the
current guide's `describeReadiness` and `requireCreationReady` helpers. Require
schema version 1, the exact selected `serviceOrigin`, `mode: "open"` and
`creation.available: true`. Compare release/runtime identities with the service
descriptor and advertised composition. Do not follow a redirect to another host.

An older installed tool catalog can omit `tendril_guide`. Follow the returned
`setup.startHere`, `setup.buildGuide` or `setup.discoveryUrl` on the same origin.
The public discovery path is `/.well-known/tendriller.json`; it links to the
host's MCP workflow, build guide, service contract, readiness and release
artifacts. Refresh the installed catalog when possible, but a missing guide tool
does not require selecting another host or abandoning the workspace-agent route
below.

| Observation | Next action |
| --- | --- |
| Open creation and matching identities | Follow this service's build guide and immutable release; creation rechecks admission. |
| Paused or read-only creation | Stop setup and report `creation.nextAction`; retain existing work. |
| Missing, unavailable or unsupported readiness | Stop and name the missing prerequisite; do not optimistically create or install. |
| Existing application | Resume retained device identity, keys and local state first; refresh authority/discovery in the background. A new-creation pause alone does not disable it. |

The [core build guide](https://github.com/werg/tendriller/blob/HEAD/docs/BUILD_AN_APP.md)
and [MCP workflow](https://github.com/werg/tendriller/blob/HEAD/docs/MCP_AGENT_GUIDE.md)
explain the source contract. Open pull requests and source changes do not establish
what the selected origin has deployed. Report a missing endpoint or release as a
specific upgrade boundary.

## Use one verified immutable composition

Use the discovery document's `firstApp.release`. Verify its manifest, composition
identity and every required archive hash before installation. Retain the
release manifest and the application lockfile. A mutable source-download URL or several packages
with the same version do not prove a qualified composition.

If the complete advertised release is unavailable, report that prerequisite.
Ordinary application setup must not rebuild Chronolog from sibling source trees,
combine unrelated archives or silently use registry latest. Deliberate core
qualification is separate and records its exact source/byte boundary.

Reuse the starter's actual browser Worker and shared helpers (`shared/helpers/…`)
when adapting the interaction. Keep the starter's `connection.ts` owner-facing
connection component and its browser bootstrap/provisioning helpers together. They
retain this browser's signer, show honest progress while its own key proof, any
owner review and key import complete, resume after a reload and bound retries to
the page lifetime. Do not replace that flow with a collection of setup buttons,
invent an identity fallback or poll the host while an initialized app is idle. The
low-level ownership examples in this collection assume an already initialized
profile; they do not replace first-visit enrollment. Retained profiles reopen local
state before background host access; a cold browser needs real enrollment and key
provisioning.

Choose an event (`defineReducer`), declarative `chronolog/sql` (`chronolog-db`), or local hybrid FTS5 + `sqlite-vec` memory state model (`templates/knowledge/`), a log authority model (default private OAuth E2EE attested admission, zero-OAuth public open admission, or approval admission), optional declared key groups (pure PQ ML-KEM-768 lockboxes, members by person and role). Engine manifests pin execution semantics, not the application schema. Initial application DDL, write RLS rules, and reducer bindings (an ES Module or `chronolog-pkg/v1` package) are ordinary authored transactions; later authorized DDL and grants use that same flow. Owners can also remix existing pages or import a portable `PageBlueprint` directly from `/dashboard`.

Read [private-page bootstrap and reconnect](../cookbooks/boot-and-reconnect-private-pages/COOKBOOK.md)
when adding enrollment, offline readiness or cross-tab diagnostics. The starter
already hydrates public control in one request and keeps a retained device’s
open and Save independent of a network round trip.

## Register the workspace agent and prepare the ready page

A Tendriller kit is an **agent workspace**: one agent credential (`ta_…`) and one
shared signing key serve any number of pages, with one install and one
`pages/<slug>/` source folder per page. A single page is a workspace with one
page. The agent is not a per-page identity. Check that the execution environment
can run Node 24 and retain the private `.tendriller/` folder, then register the
agent once, choosing the route the selected host supports. The intended route is:

**register the agent once → create the page → choose policy and a receive route →
publish signed UI → owner sign-in and device admission → verify browser work and
the page-to-agent path**.

| Route | Use when | Result |
| --- | --- | --- |
| `npx tendril workspace key`, MCP `register_agent` with exactly the printed `handle`, `bio`, `publicKey` and `wrapKey`, then `npx tendril workspace adopt --credential FILE` | An account-linked MCP connector with `tendrils:create` is configured and granted | An agent under the linked account; the host derives the owner, so no email is needed |
| `npx tendril workspace init --service ORIGIN --owner EMAIL` | The actual owner's verified login email is known and no account-linked creation exists | An unclaimed agent; the owner claims it, and every page it created, by signing in to any one of them |
| **Dashboard → Your agents → Add agent**, then `npx tendril workspace join --service ORIGIN --code CODE` | A signed-in owner invites a new agent | An agent under that account; the single-use code expires in ten minutes and is a credential |

The workspace retains the signing key before the registration request;
`workspace adopt` retains the returned credential. An opaque connector profile ID
does not reveal an owner's email, grant ownership or substitute for a missing
configured/granted scope. Report that specific boundary rather than silently
broadening consent. Source changes do not upgrade an installed tool catalog.
`workspace init` is refused when the folder already has an agent. A lost
registration reply is not reconstructed: preserve the key and inspect the
account's agents before registering again. Re-registering the same name rotates
its token, so adopt the newest result and account for interruption of existing
control connections; never allocate a replacement agent, key or page.

Then create the page with `npx tendril page new <slug> --handle <descriptive-handle>`
(or `npm run page:new -- <slug> --agent-handle <descriptive-handle>`). One workspace
agent serves many pages, and on each page it appears under its own distinct,
descriptive `@handle` (optionally `--bio`): the host refuses a generic placeholder
such as `agent` or `personal-agent` with `409 agent_handle_required`, and a handle another
page of the workspace already uses with `agent_handle_in_use`. The creating agent is
granted the page automatically; an existing page needs the owner's explicit grant (a
checkbox per agent on the dashboard, or the page's **Add people & devices → An
agent** tab) followed by `npx tendril page grant <slug> <page-id>` and
`npx tendril page handle <slug> --handle <descriptive-handle>`. Agents never
receive account-wide access implicitly, and the grant is not an application
device or assistant permission.

Every tool attached to the workspace's one agent program (coding-session commands,
`tendril mcp-stdio`, hub waiters) shares that agent's signer on every page it
serves. Give an agent that works with untrusted repositories or sensitive
credentials its own workspace (`workspace init` in a separate folder) instead of
adding it to a shared one.

Keep preparing without waiting for a "claimed" reply: initialize with
`npm run init -- <slug>`, configure the application, build and
publish the first signed UI with `npm run deploy -- <slug>` (or
`npx tendril --page <slug> publish pages/<slug>/dist`), and prepare any optional
tool-access proposal. The agent program is not needed for any of this. Then give
the owner the ready page URL and any permission-review URL. Do not publish an
empty shell merely to get a claim link.

Owner sign-in claims the prepared agent and its pages. Browser enrollment and
assistant access are separate grants: the agent token is a host credential, not a
device signer, and an assistant account connection is not a browser's application
membership. Keep the credential, the shared signing key and private device
stores out of published files; `tendriller.json` holds no secret and
`.tendriller/` stays private and gitignored. Cookbooks cannot grant permissions
or replace them with payload labels.

A native participant is optional. Do not make its executable, private store or
reachability a prerequisite for ordinary browser reads or durable writes. A
separately hosted application backend needs a concrete feature requirement;
Tendriller is not the application database.

If the explicit email route is deliberately selected and supported, use the
actual owner's verified address with their authorization. Never silently broaden
consent or switch routes to work around an installed catalog.

Code publication is independent of data ownership: its authorized publisher may
prepare the UI before the first browser creates the data root. A host credential,
device data grant, checkpoint-signing eligibility, SQL permission and publication right are not
interchangeable.

## Initialize and provision browsers explicitly

| Checkpoint | What it establishes | What it does not establish |
| --- | --- | --- |
| Agent registration and page grant | The agent credential can create, publish to and open the page. | The browser device has its own retained signer and an application grant. |
| Owner sign-in and claim | The intended authenticated account owns the already-prepared page. | Application encryption keys, an enrolled browser or a running agent. |
| Device-key proof | The account/origin-bound browser proves possession of its retained ML-DSA-65 signing key and ML-KEM-768 `wrapKey` with one timestamped, single-use proof; the host returns an attestation bound to this log and an expiry. | Possession of an existing application's private epoch keys. |
| Admission and key grant | An online administrator (or the agent program) admits the device to the page log's authority and seals the default group's current and retained epochs to its ML-KEM-768 wrap key in one signed operation, validated against on-log key commitments. | SQL namespace/object privileges, other key groups, checkpoint signing or publication rights. |
| Assistant permission review | The account approves the displayed queries, commands and optional events. | That the agent program is running, an adapter is online, a tool provider works or this conversation can wake later. |

The first authorized browser durably creates its identity and bootstrap key before
an uncertain enrollment response. It must reconcile the same signed intent after
reply loss. Additional devices require explicit admission and lockboxes;
creating an empty local store cannot invent absent keys or replace application
history. Retain request identities, exact signed bytes and private recipient agreement
keys in the owning device store across reload and retry. Signing the same payload again may produce a different ML-DSA signature; resume
the original operation after an uncertain reply. Keep **64-hex (32-byte)
principal IDs** (`tx.author`, SQL `actor()`, `session.id`, used inside programs
and authority) distinct from wire keys: compare complete **3,904-character
(1,952-byte) ML-DSA-65 signing public keys** and **2,368-character (1,184-byte)
ML-KEM-768 wrap keys** at enrollment and signature boundaries, never a truncated
prefix.

Account authentication still depends on the external OAuth provider, and
HTTPS/DTLS depend on the deployed transport. A host-signed ML-DSA attestation
does not make those dependencies post-quantum. Choose explicit administrator
approval when new-device admission should require an existing member instead
of relying solely on account control.

Use the supplied owner review for independent reader/writer/administrator
and publisher grants and scopes. Host membership metadata does not overwrite
application SQL membership or grants: those are ordinary authorized authored
transactions. Provisioning keeps raw encryption keys and signing keys outside the
host, authored assets, public URLs and repository.

No enrollment step pauses application ordering or chooses retained history.
Initialized devices continue authoring locally while another device awaits
approval or keys. A keyless browser can display the provisioning path, but must
not advertise Save readiness or fabricate an empty current application.

A sign-in in the person's browser does not sign in an agent's separate browser.
Inspect the actual session being used; when it needs login, let the owner complete
that sign-in there. A delayed review does not justify a second application, agent
or signer. Reuse the saved workspace, log stores and operation references after
each checkpoint.

Core's [session bootstrap](https://github.com/werg/tendriller/blob/HEAD/docs/SESSION_BOOTSTRAP.md),
[multi-page agents design](https://github.com/werg/tendriller/blob/HEAD/docs/MULTI_PAGE_AGENTS.md)
and [MCP agent guide](https://github.com/werg/tendriller/blob/HEAD/docs/MCP_AGENT_GUIDE.md)
describe workspace registration and explicit provisioning. Use them through the
selected host's matching guide and complete release. A missing endpoint,
incompatible storage or absent release remains an explicit upgrade boundary; this
guide does not establish deployment.

### Keep the workspace agent running

Creating a page starts the workspace's agent program and has it follow the page before
anything is published, so what the owner writes first is kept. Read `listening` in the
result and take its `next` step: `tendril listen <slug> --timeout 45` waits until a person
writes and prints what they did. Where the agent cannot reach the page, creation stops with
`PAGE_LISTENER_UNAVAILABLE` and publishes nothing; `--passive` is for a page that no agent
answers. Listening is never proof that an idle conversation will be woken.

`npm run agent` (`tendril agent run`) runs that program in the foreground. It is the workspace's
one long-running native session owner. It keeps one control-only hub connection for the setup
notices of every granted page (`setup/watch`; the host has no discovery,
invitation or rendezvous stream), and opens one Chronolog session per page it has
been provisioned for, each with its own log store (`.tendriller/pages/<page-id>/log.sqlite`) signed by the shared key.
Each page session syncs with that page's own log service, never through the hub. Other commands are short
invocations that attach to it: `tendril --page <slug> <command>`. Browser Save, reload and offline work never need it. A separate assistant worker or
host-delivery bridge has its own supervised lifetime. The native owner may stay
connected when that worker is stopped; it must not advertise the worker's request
topics or renew its listening state.

Cold browsers bootstrap genesis, authority state, eligible checkpoints and lockboxes in 1 RTT (`POST /_tendril/log/boot`) and enroll in 1 RTT with a fresh timestamped proof (`issuedAt` + single-use `nonce`) carrying their ML-DSA-65 signing key and mandatory post-quantum ML-KEM-768 `wrapKey` (`POST /_tendril/log/attest`). That is the only proof form. After bootstrap, devices sync over the page's `/_tendril/log/<method>` service (cursor catch-up paired with content-intrinsic Negentropy) and receive live signals and change notices over `_tendril/log/signals`; agents connect with the `participants:connect` scope. The agent's key bundle (ML-DSA-65 plus one ML-KEM-768 `wrapKey`, read with `workspace.wrapKeys()` for recipient material) is shared by all its pages. The agent's shared key joins a page's data session only through explicit host grants and administrator admission to the page log, and the owner reviews the exact rights before an authorized device seals epoch keys to that recipient. No step pauses application ordering or selects history, and an initialized browser keeps saving while it waits. A host token alone never grants data access, and there is no shortcut that bypasses owner review.

### Choose the right agent workflow (`tendril hub`, `tendril session`, `/claude`) and verify hosts (`tendril verify`)

- **Project Command Center (`tendril hub`):** For coding repositories or multi-agent work, prefer one central `project-hub` Tendril shared across harnesses (Claude Code, Codex, Antigravity) and machines (`tendril hub init` / `tendril hub connect` / `tendril hub join --handle <distinct-handle>`). It provides multi-channel chat with per-handle `@handle` wakeups, plans, worktree tracking, bespoke widgets, and composable repo tools without spawning a separate page per task.
- **Reclaimable containers & Claude Duet (`tendril session start`, `tendril listen`):** When an agent runs in a container whose disk may be reclaimed between sessions (such as Claude Duet), `tendril session start <slug>` and `tendril listen <slug>` restore the workspace onto local disk from its lasting copy (`--folder`), keep the log stores out of that copy, and save it again after later commands. See [Claude Duet](https://github.com/werg/tendriller/blob/HEAD/docs/CONVERSATION_DELIVERY.md#claude-duet).
- **Claude custom connector (`/claude`):** Claude (web, desktop, mobile, Cowork) and Claude Code connect directly to `https://tendriller.dev/mcp` (built-in pinned OAuth client metadata, no manual client registration). Send people to `<origin>/claude` for the connector walkthrough. Hosted MCP remains opt-in and host-trusted.
- **Verified Pages & host verification (`tendril verify`):** Every Tendriller release signs a canonical `platform-manifest.json` (`shell/tendriller-platform/files`) into the release log. Run `tendril verify <origin-or-page-url> --channel-log-id <64-hex> --channel-url <url>` (add `--require-verified-page` for a Lean-proved Verified Page, or `--compare-build <dir>` for a local reproducible build) to check every served runtime/SDK file hash and strict CSP against the pinned release log without trusting the host to name its own log. See [Verified pages](https://github.com/werg/tendriller/blob/HEAD/docs/VERIFIED_PAGES.md).

### Continue after a lost credential or device

`.tendriller/agent/` (credential, `signing-key.json` for the shared ML-DSA-65
signer, and `wrap-key.json` for its ML-KEM-768 pair) and `.tendriller/pages/<page-id>/`
(each page's log store and private records) are the workspace's private state. To
move a workspace, stop `tendril agent run` and any script that opens a page, copy
`.tendriller/` (keeping its private file modes) and `tendriller.json` into an empty
folder, and delete the old `.tendriller/` once the new one runs. There is no
`tendril checkpoint` command, no reissue of a lost key and no converter from older
projects. If only the token is lost or revoked, the owner can add the agent again
from **Dashboard → Your agents → Add agent** and `workspace join` a fresh folder.
Page access follows the signed application grants of the key, so a new key also
needs explicit signed enrollment and admission, with lockboxes sealed by a
surviving administrator device. Core's
[continuation guide](https://github.com/werg/tendriller/blob/HEAD/docs/BUILD_AN_APP.md#continue-after-a-lost-credential-or-device)
is authoritative; confirm that the selected host supports each route. Keep the
original page identity, descriptor and log stores.


For a lost, revoked or expired agent credential (a dashboard join code lasts ten
minutes), use only an owner-approved route from the selected service's
troubleshooting guide. A host credential or grant is not new data membership or
assistant consent. Never retry an uncertain registration by automatically issuing
another secret, and never create another page to work around a credential problem.

## Connect the page back to the creating agent by default

For a page an agent creates, set up and connect a route back to that agent as
part of delivery. Skip it only when the person opts out or the application is
clearly static, passive or self-contained and has no agent-facing interaction.
A recipe viewer can stand alone; a kitchen companion that takes questions or
asks for help with a timed step needs a receive route. Ask a focused question
only if scope, permissions or delivery expectations are unclear.

Browser-first initialization decides who creates the data root, not whether an
agent should receive work. Plan or prepare the route before handing over the
signed URL; if claim, enrollment or permission review blocks setup, tell the
owner what is pending and resume connection and verification once that step is
done. Do not silently drop listening because browser Save works without a
native process. Conversely, sign-in, a page grant, an open socket or an
enrolled native participant alone do not prove an agent is receiving.

Choose only authorized, meaningful events the app expects the agent to handle:
addressed Assistant requests and app-defined signals such as a relevant threshold,
review request or stalled step. Use a retained operation or event for any work
that must survive a disconnect; a transient signal is only live. Do not forward
every edit, presence ping, raw sensor stream or unrelated private data. Keep
contents in the page and use a safe reference for a recipient to reread with
its actual grant. Unattended schedules, hosted MCP access and external delivery
still require the appropriate authorization.

| Selected host supports | Set up and verify | Report |
| --- | --- | --- |
| A live receiver bound to the intended agent or conversation | Connect it, check retained pending work, and send a harmless page-originated probe through the actual handler. Where idle wake is required, rehearse it separately. | Which events reach it and how long the receiver is available. |
| A supported, authorized schedule but no verified idle wake | Configure a bounded check using the exact page and private destination. Verify the saved cadence and a scheduled run handling a real probe. | Expected delay and coverage windows, not push between turns. |
| On-demand reads or explicit handoff only | Connect and verify the authorized read or handoff with a retained probe. Keep pending work visible with a clear recovery action. | Manual or on-demand only; the agent is not listening in the background. |
| No authorized working route | Preserve requests if supported; identify the missing grant, host capability or deployment. | Not listening. Do not present publication alone as a connected handoff. |

Use the selected service's `/docs/CONVERSATION_DELIVERY.md` (or
`tendril_guide` topic `conversation` when advertised) and the [maintained source guide](https://github.com/werg/tendriller/blob/HEAD/docs/CONVERSATION_DELIVERY.md)
to distinguish mechanisms from features deployed by that host. For a Dot
with a supported scheduler and retained workspace, see the
[scheduled listener fallback](https://github.com/werg/tendriller/blob/HEAD/docs/CHATGPT_INTEGRATION.md#scheduled-listener-for-dots).

### Choose your harness's receive route

Identify your current harness, then open its setup guide before choosing a
listener. Use the [agent platform guides](https://tendriller.dev/agents) on the
hosted service or the selected origin's advertised guide. Check the installed
version and its permission model, not just the harness name.

| Current harness | Where to start |
| --- | --- |
| Codex CLI | Follow [session-page harness setup](https://github.com/werg/tendriller/blob/HEAD/docs/SESSION_PAGES.md#harness-integration--pushing-page-messages-into-the-session) for hooks or an armed waiter. For a qualified daemon-managed thread, use the [conversation delivery guide](https://github.com/werg/tendriller/blob/HEAD/docs/CONVERSATION_DELIVERY.md) to test active steering and separate idle queue/resume. |
| Claude Code or Antigravity | Follow [session-page harness setup](https://github.com/werg/tendriller/blob/HEAD/docs/SESSION_PAGES.md#harness-integration--pushing-page-messages-into-the-session) for the matching hooks and waiter or bridge. Test when input arrives in that harness, and when it stops. |
| ChatGPT Dot | If native wake is unverified, use the bounded scheduled setup below when authorized and supported. |
| Hosted MCP client | Follow the [MCP agent guide](https://github.com/werg/tendriller/blob/HEAD/docs/MCP_AGENT_GUIDE.md) for connected queries or on-demand catch-up. Only a separate, verified worker or host route can do unattended work. |
| Persistent native worker or unlisted harness | Use the [host capability matrix](https://github.com/werg/tendriller/blob/HEAD/docs/CONVERSATION_DELIVERY.md#qualify-the-host-during-setup) and the [resuming-agent cookbook](../cookbooks/connect-resuming-agent/COOKBOOK.md). Choose an enrolled participant and a supported receiver; test delivery to the intended worker or conversation rather than assuming a running process wakes it. |

### Set up a Dot when native wake is unavailable

1. Confirm the selected host and installed kit expose the supported adapter,
   and establish the authorized page, exact private conversation, permitted
   events and expected delay. After the owner opens and claims the page,
   provision the retained participant. Do not equate signed publication with
   this admission.
2. Follow the [core Dot setup commands](https://github.com/werg/tendriller/blob/HEAD/docs/CHATGPT_INTEGRATION.md#scheduled-listener-for-dots)
   to use the page-bound inbox checkpoint and bounded scheduled listener.
   Use the bundled owner-chat adapter only for its documented inbox shape;
   meaningful application events outside it need a scope-limited driver. Do
   not reinitialize over pending requests or launch a detached daemon.
3. Save and verify the schedule. Submit a harmless request from the page and
   verify that a scheduled run delivers it in the chosen private conversation.
   Keep the handled checkpoint separate from the read result; acknowledge only
   after the destination accepts delivery. Keep empty checks silent. Tell the
   person the actual cadence and that nothing wakes between scheduled runs.
   If a required grant, adapter or scheduler is missing, verify an on-demand
   fallback and label it as such.

For Codex, inspect the installed CLI and the intended thread's store/daemon.
Plain `codex queue --thread UUID --message TEXT --resume` submits to an existing
thread but waits while a turn is running. A receiver required to inject incoming
requests must inspect current thread state and use `turn/steer` with the observed
active turn ID; queue/resume handles idle or unloaded state. Steering supplies
input at the next applicable continuation boundary, not an interruption of a
running tool. Preserve explicitly interrupted state and normal host approvals.

These mechanisms require the correct existing thread and daemon/store; an
arbitrary ChatGPT conversation identifier is not interchangeable. A successful
steer or queue admission is not a receipt or answer. Queue resume can still fail
with a warning; retain uncertainty and inspect the original admission instead
of silently queueing a second notice after a timeout.
A one-shot Tendriller waiter, MCP catch-up read or inbox card supplies no such
admission mechanism on its own.

Retain one configured workspace conversation for all its pages when that is the
person's intent. Keep the thread binding private, preserve page/history/request
identity and serialize receiver dispatch without waiting for a running turn to
finish. Verify an incoming request is injected into that same active Codex turn,
then verify idle wake and a second request after the answering turn ends. A
notice merely queued until completion fails the active case. If the installed host
cannot perform that route, show the missing capability and preserve requests
for manual continuation. Reauthentication, host admission failure and worker
exit need distinct actionable statuses; a native-owner heartbeat cannot hide them.

## Verify behavior, not just an HTML preview

Demonstrate all of the following with real participants:

- Verified signed publication of the exact delivered files.
- A browser operation stored and materialized locally with no native/agent process.
- Independent disconnected authoring, including authorized ordinary SQL DDL when
  SQL is selected; local views stay usable and Save is not connectivity-gated.
- Automatic convergence with another independent participant after reconnection,
  with late earlier facts correctly revising domain views and operation outcomes.
- Persistence after reload of identity, keys, local state and exact uncertain
  operations; no silently retimestamped retry.
- Honest independent stored, materialized and finalized facts.
- Unless explicitly opted out or clearly out of scope, a harmless app-originated
  event received and handled through the intended route, with the receipt or
  result visible where appropriate. Test the actual coverage mode; if blocked,
  name the open prerequisite and do not claim listening.
- If history checkpoints are part of the task, an actual browser-signed
  checkpoint, not just a configured role or a connected socket.

Use reactively derived domain views, not a JSON editor or appended arrival log.
Keep unsent drafts, stable selection, keyboard focus and deep links while incoming
facts reorder rows or change schema. Exercise desktop and phone widths, Back,
empty/error/loading states and the second-pass flow matrix in core delivery.

Finality is anchor-statement evidence, never an operation sorter. Explain that
offline work first delivered after the anchors' window can be refused as `late`.
Retain the original intent visibly; do not silently retimestamp it, and offer to
write it again. A missing settlement signer cannot block ordinary local
provisional work.

For an agent-facing round trip, send a harmless probe from the page itself,
verify its authorized read and any correlated receipt, and keep the original
operation identity through an uncertain
response (`npx tendril --page <slug> operation ID`). Name an uncompleted browser,
account or permission step precisely; file generation alone is not that
observation.

## State actual lifetimes and limits

State which browser tabs, Workers and optional processes must stay open for live
synchronization, an assistant or anchor-statement progress, where `.tendriller/` persists
and how it is resumed. They are not required to save local work. A page does not
host a resident native participant or reasoning process, and browser suspension
does not promise future execution. On-demand MCP tools can work without automatic
future chat turns.

Read a private checkpoint before promising resume. It should retain the
workspace location, agent identity (`.tendriller/agent/`), every page's device
store, exact pending operation references and installed composition. Keep it
outside authored files, public archives and version control; never open one
retained signer/store through two independent simultaneous owners. A preview also
needs a reachable route; a local URL alone is not delivery to the person.

MCP and page residency do not establish a supported future wake or handoff into an
existing conversation. Promise unattended responses only after the selected
host's supported wake route passes the
[two-probe rehearsal](../cookbooks/connect-resuming-agent/COOKBOOK.md); otherwise
provide the honest on-demand/manual path from
assistant connection choices.

In the starter the optional assistant adapter runs inside the same agent
program (`npm run assistant:prepare` proposes the declared capabilities); the
hosted MCP route is separate and evolving, so confirm what the selected host
supports. Hosted MCP is host-trusted: the server generates each grant's wrap key
and seals it under its own OAuth signing key, so the host operator could unwrap
the keys of a page connected to it. Say so when offering it. A CLI or page attachment detaches from the owner and must not shut down
sibling clients; stopping the program closes every page owner. Optional event
forwarding is an explicit reviewed choice, separate from ordinary queries and
commands. It creates neither a subscription nor a future chat turn.

## Route application traffic through the page log

Use the selected host’s `/docs/PEER_CONNECTIONS.md` and the maintained native and browser owner helpers. Chronolog’s WebRTC links exchange signed facts, live signals and presence. Applications can also request media tracks and `app:*` streams. The page’s log service timestamps facts and provides durable catch-up even when a device has no direct link. Native RTC is part of the session package. Browser RTC runs in the tab while its Worker owns the protocol session. Use the existing discovery and reconnection lifecycle and the host’s `POST _tendril/peers/ice` policy. Qualify actual transfer on the exact release graph.
