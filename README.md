# Tendriller cookbooks

Practical guides for building local-first, offline-capable web apps with Tendriller and Chronolog — from encrypted AI memory and live schema evolution to zero-login public pages, M-of-N multisig, lazy media, portable blueprints, and multi-agent workspaces.

Find an approach for what you want to build, understand the consequential choices,
and adapt it to the person and task. This collection contributes reasoning—not a
component library, complete starter catalog, or application schema.

## Featured patterns

- **[Build local-first encrypted AI memory with FTS5 and sqlite-vec](cookbooks/build-local-hybrid-memory/COOKBOOK.md)** — combined keyword + semantic vector search with Postgres-style write RLS and zero cloud vector DB.
- **[Add stateless Page AI Compute to a Tendril](cookbooks/add-page-ai-compute/COOKBOOK.md)** — opt-in `/_tendril/ai/*` via `@tendriller/kit/helpers/ai` for JSON extraction, `decide` classifiers, FLUX/BYOK images staged to Chronolog CAS, `sqlite-vec` embeddings, streaming chat, and speech transcription with honest offline fallback.
- **[Configure account-owned cross-tendril Cloud Agents](cookbooks/configure-cloud-agents/COOKBOOK.md)** — durable `@earendil-works/pi-durable` agents in SQLite-backed Durable Objects with Workers AI or encrypted BYOK keys, scoped per-tendril capabilities and trigger policies, and idempotent `/_tendril/agents/cloud/:handle` turns.
- **[Open a private page quickly and reconnect without losing work](cookbooks/boot-and-reconnect-private-pages/COOKBOOK.md)** — 1-RTT boot with prolly-tree `authorityRoot` proofs and new-device self-admission, derivations/claims, sequenced cursor catch-up plus intrinsic-keyed Negentropy, offline `minWriteEpoch` rewrap retry, and Layer-1 epoch-rotation wakeups.
- **[Choose who governs a page and say plainly who can get in](cookbooks/choose-page-governance/COOKBOOK.md)** — the page log's five roles, sign-in, approval, invite, open-role and org-group admission, an optional M-of-N quorum for access changes (`setQuorum`, `propose`, `endorse`), paranoid mode, and managing linked pages from Home.
- **[Safeguard topic invariants and preview edits with `simulate()`](cookbooks/safeguard-invariants-and-preview-edits/COOKBOOK.md)** — `defineReducer`, `ctx.can()`/`ctx.reject()`, `session.simulate()`, and WebAuthn P-256 (`crypto@6`).
- **[Encrypt topics with declared key groups](cookbooks/encrypt-rows-and-scale-group-keys/COOKBOOK.md)** — key groups declared by person and role in `tendril.json`, pure PQ ML-KEM-768 lockboxes, testing the boundary with an excluded device, and what a page log does not do.
- **[Make bookings, checkouts and payouts final while editing stays offline](cookbooks/make-results-final/COOKBOOK.md)** — votes/`quietMs` finality, releasing irreversible effects from the final prefix, and offline allowances.
- **[Keep attachments available across devices](cookbooks/store-lazy-peer-media/COOKBOOK.md)** — compact references in the log, encrypted or public bytes as the page log's content, pinning on a device, and verified fetch when someone opens the attachment.
- **[Evolve SQL schemas and ES Module reducers live](cookbooks/evolve-live-schema-and-reducers/COOKBOOK.md)** — dry-run and hot-publish reducers, atomic in-app `upgrade(topic, newProgramHash, migrationInput)` + `verify(before, after)`, `@chronolog/pack` packages and DDL migrations without redeploying, and stay inside deterministic fuel.
- **[Build a shared Wasm OS workspace](cookbooks/build-with-wasm-os/COOKBOOK.md)** — run shell tools and resumable processes, check native VFS ACLs, use signed Mail and Sudo, and query shared SQLite with FTS5.
- **[Fork a workspace, split an app, or try it privately](cookbooks/fork-workspaces-and-processes/COOKBOOK.md)** — publish forkable public starters, remix or copy readable data with signed follow/merge, share O(1) process checkpoints, or try locally in an isolated scratchpad.
- **[Run MCP agent workflows with a review and wake boundary](cookbooks/run-mcp-agent-workflows/COOKBOOK.md)** — connect a scoped agent (Hosted `/mcp`, Claude custom connector `/claude`, `tendril listen` in a reclaimable container, or local `tendril mcp-stdio`), use owner wait tasks where supported, and preview or review changes before committing them.
- **[Share a browser in a call or room](cookbooks/share-a-browser-together/COOKBOOK.md)** — share a live website with `tendril share` (`@chronolog/browser`) with optional recording and per-person action controls.
- **[Follow a verified upstream](cookbooks/upstream-templates-and-cross-log-updates/COOKBOOK.md)** — fast-forward pinned code, preview diverged updates, verify live hosts or Verified Pages with `tendril verify`, and keep rollback separate from restoring application data.

## Build a workspace with people and independent agents

Start with [Coordinate people, views and agent runs](cookbooks/coordinate-participants/COOKBOOK.md)
for a shared application with several tabs, devices or agents. Coordination is
ordinary application state: a reducer bound to a topic of the page log records the
addressed requests, exclusive claims, frozen contribution slots and results under
each write's actual signer (`tx.author`, `tx.opId`), with one retained browser
signer, per-tab Workers and independent local drafts on the client side. Tendriller
ships no separate collaboration module.

A reducer sketch and a browser owner's qualification are separate records. An agent's label, a connected route and active reasoning are
separate facts. Choose explicit claim and completion policies before starting
external work; shared data does not make that work exactly once.

## Build and reuse the browser-first app

For an app request, start with [connected-app setup](guides/connected-app-setup.md).
Use the origin returned by the selected connector or supplied by the person.
Call `tendril_guide` when available; if the installed catalog omits it, follow the
same-origin setup links from discovery. Before new-app downloads or installation,
check `/api/readiness` and the service descriptor. A paused or unverified host
stops creation; it does not justify switching to another deployment.

Use the host's advertised immutable first-app release and verify its complete
composition. Prepare and publish the first version before asking for owner
sign-in; do not wait for a “claimed” reply. Existing apps resume their retained
participant and use the actual permission-review route. Keep the starter's
session/Worker composition and adapt its
[live-view, operation and review helpers](https://github.com/werg/tendriller/blob/HEAD/docs/APP_PATTERNS.md).
For camera/file, voice or optional inference, follow the [reviewed media flow](https://github.com/werg/tendriller/blob/HEAD/docs/AI_INPUT.md)
and adapt its supplied `media/` modules. These are editable application files,
not new contrib exports. Reading a cookbook alone does not integrate them.

Deliver the hosted page with a verified signed publication, browser-local durable
and materialized work, independent offline authoring, automatic peer convergence
and persistence after reload. A native process is optional, not a Save prerequisite.
State which browsers and optional processes remain open for synchronization or
anchor statements and how to resume them. By default, connect a
receive route for meaningful page updates and explicit requests, unless the
person opts out or the application clearly has no agent-facing interaction.
Browser-first data enrollment does not remove this step. Follow the
[receive-route handoff checklist](guides/connected-app-setup.md#connect-the-page-back-to-the-creating-agent-by-default)
to test the actual coverage and explain live, scheduled, manual or unavailable
delivery. **Identify your current agent harness, then read its setup guide** in
[Agent platform guides](https://tendriller.dev/agents) before choosing a listener.
Use [the host capability matrix](https://github.com/werg/tendriller/blob/HEAD/docs/CONVERSATION_DELIVERY.md#qualify-the-host-during-setup) if your harness isn't listed or its capabilities differ.
Then use the relevant cookbook for task-specific choices and checks.

## Browse the cookbooks

Start with the [hosted cookbook gallery](https://cookbooks.tendriller.dev/),
[browsable source index](index.html), [agent reading index](agent.md), or
[plain reading catalog](catalog.json). The canonical guide is
`cookbooks/<stable-id>/COOKBOOK.md`; a guide can stand alone with only an ID, title,
and summary as metadata. Reading it installs nothing.

The gallery is served as Cloudflare Workers static assets on the Tendriller
domain. To publish a reviewed `main` commit, run `npm ci`, `npm run check`,
`npm run build`, then `npx wrangler deploy --config wrangler.jsonc`. Publish
from a clean checkout so `dist/manifest.json` records the exact source commit
with `source_dirty: false`. Check `https://cookbooks.tendriller.dev/catalog.json`
with both a browser and Python's default `urllib` user agent after deployment.

Your page owns its HTML, CSS, JavaScript, state vocabulary, and interaction model.
Copied snippets become editable application source. Core owns the public runtime,
service guarantees, and optional [session, publishing, and preview tools](https://github.com/werg/tendriller/tree/HEAD/tools).
The default core installs no application workflow. Deliberately selected trusted
references live beside the cookbook that explains their policy.

For application architecture, start with
[application primitives and roles](guides/application-primitives.md). Every
application uses one public Chronolog session built over `@chronolog/prolly`,
`@chronolog/datalog`, `@chronolog/kernel`, and `@chronolog/derivations`—with one
command/query/event API, deterministic pure-WASM reducers (`rich-doc.wasm`),
and one operation journal. Native and browser peers supply
storage, transport, and dynamic WASM execution; a stateless Cloudflare Worker
hosts Chronolog's `LogService` over an R2 log and R2 CAS behind a conditional
manifest (`tendril host` runs the same Worker on your own machine), while application reducers, custom Datalog
rulesets, predicate programs, and dynamic WASM crypto suites run on the
participants. A service with no decryption keys is simply a
zero-key participant under the flow rule. A log organizes application components
into domains and reducer topics; its pinned interpretation and settlement
contracts choose selection, order, and authority from exact committed cuts.
Atomic in-app reducer upgrades run via `upgrade(topic, newProgramHash, migrationInput)`
and `verify(before, after, ctx)` inside the domain fold.

Durability, computation, agreement, current applicability and availability are independent facts. Late
earlier operations can revise current outcomes, rows and schema. DDL and permission
changes are ordinary authored transactions, not fixed setup metadata. Prefer
reactively derived snapshots plus separate local draft/view state, and use
`session.simulate()` to preview mutations safely before signing.

Ordinary applications fold every fact in authored order and need no finality. The
signers a log names (by default the page's host, or the owner and admin devices on an
`owners` page) publish signed votes listing the entries they hold; an entry is final
once its signers move `quietMs` past its author time with it listed. An offline write
that missed `quietMs` is rewritten automatically with a fresh author time unless it
carried an explicit `authorTimeMs` or would undo newer work, in which case it ends as
`late`. Votes do not by themselves prove execution or close an outcome with evolving
authority inputs. Path seals (frozen or append-only JSON subtrees) are not on the page log. Retain
a refused fact's original intent visibly. Irreversible external work needs verified
final prerequisites and an idempotent effect protocol.

For multi-agent coding repositories, use **Project Hub (`tendril hub`)** for a shared
command center across harnesses, **`tendril session start`** and **`tendril listen`** to
resume pages from reclaimable containers, **`tendril share`** for collaborative browsing,
and **`tendril verify`** to verify a live host or Verified Page against a pinned release log.

The [peer application cookbook](cookbooks/run-a-peer-application/COOKBOOK.md)
uses the public API directly; its [checks guide](cookbooks/run-a-peer-application/checks/README.md)
documents the independent packed-artifact qualification runners. Executable examples
require an explicitly supplied matching `@chronolog/peer-session` archive.

[Live signals](cookbooks/share-live-signals/COOKBOOK.md) cover typing, presence,
cursors, progress and transient messages without a database, through the page
session's `signals` port.
Authenticated provenance, the page log's one authority, and operation-bound revisable journals
govern agent work; irreversible actions have a separate declared guarantee.

## Use the collection

Read [the adaptation loop](guides/using-cookbooks.md), choose only relevant guides,
and write a short plan explaining important choices and an alternative you rejected.
Preserve the referenced platform guarantees, then verify the failure cases that
matter for the implementation. Example markup, paths, parameters, and layouts are
choices. Publication integrity describes the actual final files, not source-snippet
byte equality.

## Start with a complete use case

The [application journeys](guides/use-cases.md) connect a small first version to
richer features and a concrete failure rehearsal. Choose a route for an intake
form, field inspection, private workshop, team inbox, document review, comparison,
resource reservation, routine or learning loop, experiment, change observer,
remote operator console, portable notebook, batch operation, or growing page.

Each route explains what a useful completion looks like and points to the few
guides that resolve its important decisions. Read only the approaches the task
needs. Cookbooks include user journeys, feature tradeoffs, data and authority
boundaries, correction and recovery paths, and scenarios with expected outcomes.

## Browse by outcome

<!-- cookbook-index:start -->
### Build and evolve

- [Build a shared Wasm OS workspace](cookbooks/build-with-wasm-os/COOKBOOK.md) *(runnable snippets)* — Run shell tools and resumable apps from a real page session; enforce filesystem policy and record signed decisions without turning a file into an authority grant.
- [Develop self-hosted Tendrils with Git, two-way GitHub mirror, or MCP source tools](cookbooks/develop-self-hosted-tendrils-with-git/COOKBOOK.md) — Keep a Tendril's own editable source in its `chronolog/source` Git repository with `@tendriller/kit` and `tendril.json`, develop with `git-remote-tendril` or git-less MCP `source_*` tools, map Chronolog forks as Git remotes, and mirror supported Git histories with GitHub.
- [Edit page copy inline as the page owner](cookbooks/edit-page-copy-inline/COOKBOOK.md) — Let page owners and administrators edit headlines, descriptions, and cards directly in place while enforcing admin-only writes in Chronolog and syncing changes live to every visitor.
- [Fork a workspace, split an app, or try it privately](cookbooks/fork-workspaces-and-processes/COOKBOOK.md) — Choose between a forkable public starter, a named page fork or remix, signed follow/merge, a constant-size historical continuation fork, and an isolated local scratchpad.
- [Produce pages in volume from templates](cookbooks/produce-pages-from-templates/COOKBOOK.md) — Keep a per-repo template set, create thin instances in one call, add manifest-only variants, and roll template changes out to every instance.
- [Publish the smallest useful page](cookbooks/publish-smallest-page/COOKBOOK.md) — Start with ordinary authored files and one useful event/reply loop, then add structure only when the task needs it.
- [Upstream templates, agent-free upgrades, and cross-log awareness](cookbooks/upstream-templates-and-cross-log-updates/COOKBOOK.md) — Follow a pinned home-bundle upstream with SHA-256-verified, agent-free fast-forward upgrades published on the page log, roll back from the log's own release history, review diverged updates on a preview branch, and learn of new releases through untrusted hints or direct polling.

### Data and state

- [Add stateless Page AI Compute to a Tendril](cookbooks/add-page-ai-compute/COOKBOOK.md) *(runnable snippets)* — Use opt-in /_tendril/ai/* via @tendriller/kit/helpers/ai for structured JSON extraction, decision routing, sqlite-vec embeddings, streaming chat (including vision input), and speech transcription—with honest offline fallback, reviewed-input UX, and BYOK or cost-proportional Workers AI metering.
- [Build local-first encrypted AI memory and hybrid search](cookbooks/build-local-hybrid-memory/COOKBOOK.md) — Combine chronolog-db FTS5 full-text search, sqlite-vec vector similarity, and write RLS inside Merkle-paged CAS for zero-infrastructure offline semantic search.
- [Choose the right home for application data](cookbooks/choose-data-model/COOKBOOK.md) — Match authority, ordering, lifetime, and privacy to each kind of information instead of putting everything in shared state.
- [Evolve live schemas, RLS rules, and ES Module reducers without redeploys](cookbooks/evolve-live-schema-and-reducers/COOKBOOK.md) — Author declarative reducers with defineReducer, package them deterministically with @chronolog/pack, stay inside deterministic fuel, dry-run and simulate before signing, and bind topics to the new module on the page log.
- [Make bookings, checkouts and payouts final while editing stays offline](cookbooks/make-results-final/COOKBOOK.md) — Distinguish a write that shows locally from one the log's anchors made final; release irreversible effects from the final prefix or give agents offline allowances to match the decision.
- [Safeguard topic invariants and preview edits with simulate()](cookbooks/safeguard-invariants-and-preview-edits/COOKBOOK.md) — Write self-describing reducers with defineReducer, keep shared invariants under one application owner and validate complete candidate state, verify WebAuthn P-256 proofs, and dry-run mutations with session.simulate().
- [Keep attachments available across devices](cookbooks/store-lazy-peer-media/COOKBOOK.md) — Store compact references in the log, keep the bytes as the page log's content, and fetch verified media only when someone opens it.

### Access, privacy and governance

- [Open a private page quickly and reconnect without losing work](cookbooks/boot-and-reconnect-private-pages/COOKBOOK.md) — Open a page's log from the device first, join with a host attestation or an invite, write locally and let an ordered outbox deliver, verify each signed fact and anchor statement, wait for keys without blocking, and handle removal and an expired sign-in.
- [Choose who governs a page and say plainly who can get in](cookbooks/choose-page-governance/COOKBOOK.md) — Pick the page log's roles, how devices join (sign-in, approval, invite, an open role, an org group), whether one owner device acts alone or M of N approvers must agree, and when to turn on paranoid mode, and show visitors honestly whenever a page is not private.
- [Encrypt topics with declared key groups](cookbooks/encrypt-rows-and-scale-group-keys/COOKBOOK.md) — Give confidential topics their own declared key group by person and role, require ML-KEM-768 key distribution, test the boundary with an excluded device, and know what a page log does not do: row-level private groups, envelope padding and tree rotation.
- [Teams, directory URLs, and access through Home](cookbooks/teams-and-cross-log-delegation/COOKBOOK.md) — Keep Team directory ownership on the host while linked pages follow Home or a team roster via setSource, from:<alias>/<audience> grants, seat proofs, and per-page caps.

### Coordination and agents

- [Configure account-owned cross-tendril Cloud Agents](cookbooks/configure-cloud-agents/COOKBOOK.md) *(runnable snippets)* — Run durable @earendil-works/pi-durable agents in SQLite-backed Durable Objects with Workers AI or encrypted BYOK keys, scoped per-tendril capabilities and trigger policies, and idempotent /_tendril/agents/cloud/:handle turns.
- [Connect an agent that actually resumes](cookbooks/connect-resuming-agent/COOKBOOK.md) — Route requests into an active turn or resume the intended idle conversation, and acknowledge only handled work.
- [Coordinate people, views and independent agents](cookbooks/coordinate-participants/COOKBOOK.md) — Coordinate people, views and agent runs as an ordinary reducer on the page log: per-tab Workers, independently admitted signers, addressed requests, fenced claims and frozen contribution slots.
- [Design seamless agentic DX and UX with status protocols, command palettes, mentions and attention queues](cookbooks/design-seamless-agentic-ux/COOKBOOK.md) — Adopt OSC 7501/7577 terminal status and resume protocols, universal ⌘K command palettes and interactive pickers, @ entity mentions, local read marks, self-documenting API introspection, and multi-harness skill management without weakening Chronolog's local-first or cryptographic boundaries.
- [Run MCP agent workflows with a review and wake boundary](cookbooks/run-mcp-agent-workflows/COOKBOOK.md) — Use a real grant, an owner-write task or an explicit fallback, and previewed writes reviewed by an authorized publisher rather than giving an agent publication rights.
- [Share live signals without recording history](cookbooks/share-live-signals/COOKBOOK.md) *(runnable snippets)* — Send typing, presence, cursors, progress and transient messages through a bounded live channel with explicit expiry and delivery policy.

### Media, sensors and live views

- [Capture, review, and send evidence](cookbooks/capture-reviewed-evidence/COOKBOOK.md) *(runnable snippets)* — Design permission, review, durable submission, and recovery around evidence the person actually intends to send.
- [Choose a voice interaction](cookbooks/choose-voice-interaction/COOKBOOK.md) *(runnable snippets)* — Compare typed input, push-to-talk, energy detection, and explicit wake engines with consent and reliable stop behavior.
- [Connect an instrument and interpret its protocol](cookbooks/connect-instrument/COOKBOOK.md) *(runnable snippets)* — Separate permission, packet framing, command policy, and bounded telemetry from a task-specific hardware interface.
- [Discover capabilities and design around them](cookbooks/discover-capabilities/COOKBOOK.md) *(runnable snippets)* — Distinguish API presence from usable permission and offer a task-completing alternative before requesting access.
- [Follow location changes and route progress](cookbooks/follow-location-progress/COOKBOOK.md) *(runnable snippets)* — Filter uncertain fixes, choose arrival semantics, and keep a route usable when foreground location stops.
- [Ingest telemetry with a bounded budget](cookbooks/ingest-bounded-telemetry/COOKBOOK.md) *(runnable snippets)* — Choose acquisition and spool behavior while making backpressure, retention, and data loss explicit.
- [Turn noisy motion into useful events](cookbooks/interpret-motion/COOKBOOK.md) *(runnable snippets)* — Calibrate simple motion heuristics and describe their uncertainty before treating an event as progress.
- [Present live measurements honestly](cookbooks/present-live-measurements/COOKBOOK.md) *(runnable snippets)* — Choose a bounded data model, rendering approach, and recovery policy without hiding gaps or mixing runs.
- [Share a browser in a call or room](cookbooks/share-a-browser-together/COOKBOOK.md) — Let everyone in a page see and use one live website that loads through one person's computer.

### Verification and operations

- [Export readable work or restore a lost log](cookbooks/export-and-restore-work/COOKBOOK.md) — Separate a portable query snapshot, a historical evidence export and a verified service restore; none is a copy of the device’s secrets.
- [Report live page errors and diagnostics to your agent](cookbooks/report-page-diagnostics/COOKBOOK.md) *(runnable snippets)* — Capture boot-to-runtime browser errors in a redacted ring buffer and stream live diagnostics over ephemeral signals.
- [Build a local-first peer application](cookbooks/run-a-peer-application/COOKBOOK.md) *(runnable snippets)* — Author durable signed facts over @chronolog/kernel, @chronolog/prolly, @chronolog/authority, and @chronolog/derivations—with atomic in-app reducer upgrades and a common page-log protocol for Cloudflare and self-hosted services.
- [Test an adaptive page honestly](cookbooks/test-adaptive-page/COOKBOOK.md) — Use exact authored files and explicit fixtures, then verify authority and transactions at the real service boundary.
<!-- cookbook-index:end -->

## Contribute and verify

See [contribution guidance](guides/contributing.md) and [evidence levels](guides/evidence.md).
Useful failures and rejected alternatives are valuable contributions.

```sh
npm ci
npm run check
npm run build
```

The JavaScript type check runs separately, because it reads the declarations Tendriller's
packages ship. Point it at a Tendriller checkout after `npm run build && npm run build:tools` there:

```sh
npm run typecheck -- --tendriller <tendriller-checkout>
```

The ordinary check is local and content-focused: metadata, reading links, generated
output, and deterministic snippet checks. It needs no service or
contrib/core release synchronization. `dist/` contains a content-only site snapshot
and an archive manifest. See [validation](guides/validation.md) for the separate packed-consumer, browser and hosted evidence.

See [sources and terms](SOURCES.md). This collection grants no new license.
