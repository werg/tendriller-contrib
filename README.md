# Tendriller cookbooks

Practical guides for building local-first, offline-capable web apps with Tendriller and Chronolog — from encrypted AI memory and live schema evolution to zero-login public pages, M-of-N multisig, lazy P2P media, portable blueprints, and multi-agent workspaces.

Find an approach for what you want to build, understand the consequential choices,
and adapt it to the person and task. This collection contributes reasoning—not a
component library, complete starter catalog, or application schema.

## Featured patterns

- **[Build local-first encrypted AI memory with FTS5 and sqlite-vec](cookbooks/build-local-hybrid-memory/COOKBOOK.md)** — combined keyword + semantic vector search with Postgres-style write RLS and zero cloud vector DB.
- **[Open a private page quickly and reconnect without losing work](cookbooks/boot-and-reconnect-private-pages/COOKBOOK.md)** — 1-RTT boot with prolly-tree `authorityRoot` proofs and new-device self-admission, derivations/claims, sequenced cursor catch-up plus intrinsic-keyed Negentropy, offline `minWriteEpoch` rewrap retry, and Layer-1 epoch-rotation wakeups.
- **[Choose who governs a page and say plainly who can get in](cookbooks/choose-page-governance/COOKBOOK.md)** — the page log's five roles, sign-in, approval, invite, open-role and org-group admission, an optional M-of-N quorum for access changes (`setQuorum`, `propose`, `endorse`), paranoid mode, and managing linked pages from Home.
- **[Seal immutable rules, enforce topic invariants, and preview edits with `simulate()`](cookbooks/seal-rules-and-enforce-invariants/COOKBOOK.md)** — `defineReducer`, `ctx.can()`/`ctx.reject()`, `$admission.verify()`, kernel-enforced monotonic `$seals`, `session.simulate()`, and WebAuthn P-256 (`crypto@5`).
- **[Encrypt topics and rows with key groups](cookbooks/encrypt-rows-and-scale-group-keys/COOKBOOK.md)** — envelope key groups bound to topics, private-group row boxes enforced by `groupBoxPolicy`, `session.sealFor()`, pure PQ ML-KEM-768, anonymous padded envelopes, O(log N) Key-Tagged TreeKEM and per-partition roots.
- **[Make bookings, checkouts and payouts final while editing stays offline](cookbooks/make-results-final/COOKBOOK.md)** — height-stratified settlement contracts, governed/timed takeover with monotonic recovery fences and committee finality protection, exact committed dependency `links`, multi-log joint facts (admission-atomic, coupled fold, deterministic 2PC) and sagas, plus offline allowances.
- **[Store rich media lazily over P2P without bloating host storage](cookbooks/store-lazy-peer-media/COOKBOOK.md)** — streaming encrypted/public blobs, LRU cache pinning, agent auto-pinning, and Service Worker P2P recovery of pruned releases.
- **[Evolve SQL schemas and ES Module reducers live](cookbooks/evolve-live-schema-and-reducers/COOKBOOK.md)** — dry-run and hot-publish reducers, atomic in-app `upgrade(topic, newProgramHash, migrationInput)` + `verify(before, after)`, `@chronolog/pack` packages and DDL migrations without redeploying, stay inside deterministic fuel, then seal finished rules with `$seals`.
- **[Remix application structure or fork a live page with reviewed merges](cookbooks/remix-and-snapshot-apps/COOKBOOK.md)** — unified fork primitive (`local` provisional cut vs. `settled` cut), O(1) inherited-epoch forks vs. disclosure-scoped clean-fork SQLite-CAS reconstruction with per-log quota retention, and provenance, union, or Dolt-style 3-way SQL state merges over prolly-indexed views.
- **[Upstream templates, agent-free upgrades, and cross-log awareness](cookbooks/upstream-templates-and-cross-log-updates/COOKBOOK.md)** — push-delivered export/import rules with hash-keyed prolly-tree selective-disclosure lookup proofs, ordered dependency cut activations, and upstream code-domain following.
- **[Query across multiple pages](cookbooks/query-across-pages/COOKBOOK.md)** — fan out read-only SQL queries across independent sessions or up to 8 hosted MCP pages (host-trusted while connected).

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
history-admission checkpoints and how to resume them. By default, connect a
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
command/query/event API, deterministic pure-WASM jets (`authority-jet.wasm`,
`rich-doc.wasm`), and one operation journal. Native and browser peers supply
storage, transport, and dynamic WASM execution; Cloudflare Workers host
Chronolog's `LogService` over native DO SQLite + prolly chunks (with
`server/node-service.mjs` hosting the identical `LogService` over `node:sqlite`
for self-hosted deployments), while application reducers, custom Datalog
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

Ordinary applications default to `open` history admission in `$admission.schedule`. A
configured browser/native/host provider (or `signed-frontier`, `threshold-quorum`,
`member-quorum`, `optimistic-challenge`, `merkle-anchor`, `pinned-checkpoint`) may prove
admission and close an explicitly scoped author-time region. They do not by
themselves prove execution or close an outcome with evolving authority inputs. Irreversible rule locks live
in kernel-enforced `$seals`. Explain that unseen offline work first delivered behind a
sealed frontier can be excluded, and retain its original intent visibly. Irreversible
external work needs verified final prerequisites and an idempotent effect protocol.

The [peer application cookbook](cookbooks/run-a-peer-application/COOKBOOK.md)
uses the public API directly; its [checks guide](cookbooks/run-a-peer-application/checks/README.md)
documents the independent packed-artifact qualification runners. Executable examples
require an explicitly supplied matching `@chronolog/peer-session` archive.

[Live signals](cookbooks/share-live-signals/COOKBOOK.md) cover typing, presence,
cursors, progress and transient messages without a database. The
[standalone composition check](cookbooks/share-live-signals/checks/README.md)
uses the public signal module for live readings and token previews.
Authenticated provenance, unified `$admission`, and operation-bound revisable journals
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
### Access and identity

- [Encrypt topics and rows with key groups, and scale group rotation](cookbooks/encrypt-rows-and-scale-group-keys/COOKBOOK.md) — Give confidential topics their own envelope key group, seal individual SQL rows to private groups enforced by chronolog/rls, require ML-KEM-768 key distribution and choose padding for metadata privacy, and keep rotations of large groups small with CAS lockbox sets.
- [Open a private page on a new device with nobody else online](cookbooks/open-new-devices-with-a-passkey/COOKBOOK.md) — Give a newly admitted device the page keys without waiting for another member: central access (the host's key, on by default), the owner's Home, an invite link that carries the keys, a passkey keyring, or a Home recovery code, and say honestly who could read the page with each.
- [Plan recovery after losing every device, with trusted contacts or without them](cookbooks/setup-social-recovery/COOKBOOK.md) — Choose how a person gets back into private pages after total device loss: the host's central access, Home recovery (account copy, passkey or code), trusted contacts (any M of N Tendriller accounts restore Home after a day's wait that the owner's devices can cancel, and never see the data), a trusted co-admin who seals the keys, or an M-of-N quorum for governance.

### Build and evolve

- [Develop self-hosted Tendrils with Git, two-way GitHub mirror, or MCP source tools](cookbooks/develop-self-hosted-tendrils-with-git/COOKBOOK.md) — Keep a Tendril's own editable source in its `chronolog/source` Git repository with `@tendriller/kit` and `tendril.json`, develop with `git-remote-tendril` or git-less MCP `source_*` tools, map Chronolog forks as Git remotes, and mirror supported Git histories with GitHub.

### Choose inputs and algorithms

- [Choose a voice interaction](cookbooks/choose-voice-interaction/COOKBOOK.md) *(runnable snippets)* — Compare typed input, push-to-talk, energy detection, and explicit wake engines with consent and reliable stop behavior.
- [Connect an instrument and interpret its protocol](cookbooks/connect-instrument/COOKBOOK.md) *(runnable snippets)* — Separate permission, packet framing, command policy, and bounded telemetry from a task-specific hardware interface.
- [Detect meaningful changes cheaply](cookbooks/detect-meaningful-changes/COOKBOOK.md) — Choose baseline, hysteresis, debounce, and cooldown according to the cost of false triggers and missed events.
- [Discover capabilities and design around them](cookbooks/discover-capabilities/COOKBOOK.md) *(runnable snippets)* — Distinguish API presence from usable permission and offer a task-completing alternative before requesting access.
- [Follow location changes and route progress](cookbooks/follow-location-progress/COOKBOOK.md) *(runnable snippets)* — Filter uncertain fixes, choose arrival semantics, and keep a route usable when foreground location stops.
- [Turn noisy motion into useful events](cookbooks/interpret-motion/COOKBOOK.md) *(runnable snippets)* — Calibrate simple motion heuristics and describe their uncertainty before treating an event as progress.
- [Notice meaningful visual changes](cookbooks/notice-visual-changes/COOKBOOK.md) — Choose reference frames, thresholds, and sampling budgets for a task where a changed scene matters.
- [Add local perception with an explicit engine](cookbooks/select-local-perception/COOKBOOK.md) — Choose model assets, confidence rules, coordinate conventions, and evaluation for optional pose, object, or text recognition.

### Collect evidence

- [Annotate a particular image or frame](cookbooks/annotate-a-frame/COOKBOOK.md) — Keep coordinates, identity, and transforms coherent when evidence is resized or replaced.
- [Ask a question about reviewed evidence](cookbooks/ask-about-evidence/COOKBOOK.md) — Bind questions and replies to specific sources and distinguish observation from interpretation.
- [Capture rendered evidence](cookbooks/capture-rendered-evidence/COOKBOOK.md) — Choose between DOM rendering, browser capture, and underlying source data, and review what the capture leaves out.
- [Capture, review, and send evidence](cookbooks/capture-reviewed-evidence/COOKBOOK.md) *(runnable snippets)* — Design permission, review, durable submission, and recovery around evidence the person actually intends to send.
- [Collect and discuss a sketch](cookbooks/collect-sketch/COOKBOOK.md) — Choose a drawing model, preserve local work, and submit a reviewed snapshot with meaningful context.
- [Import information for review](cookbooks/import-for-review/COOKBOOK.md) — Turn pasted or uploaded data into a correctable model with preserved originals and explicit partial acceptance.
- [Keep evidence and interpretation separate](cookbooks/separate-evidence-interpretation/COOKBOOK.md) — Preserve original observations while allowing conclusions, labels, and explanations to evolve.
- [Keep attachments available across devices](cookbooks/store-lazy-peer-media/COOKBOOK.md) — Store compact references in the log, keep the bytes as the page log's content, and fetch verified media only when someone opens it.

### Coordinate participants

- [Teams, directory URLs, and access through Home](cookbooks/teams-and-cross-log-delegation/COOKBOOK.md) — Keep Team directory ownership on the host, and let one log decide who holds roles on many others. A Personal Home publishes its people's page roles as a signed delegation view, and a team has a host-kept roster log that publishes the team's members the same way; each linked page log imports them, delegates up to a cap, and verifies every cut itself. Removals reach pages before the removal request returns, the host moves pages to each new cut, members move paranoid pages, and a page's own removal always wins.

### Coordinate people and tools

- [Connect an application to an assistant and choose a fallback](cookbooks/connect-chatgpt/COOKBOOK.md) — Keep application state in Chronolog while combining account-linked hosted MCP tools, on-demand event catch-up, explicit card actions, and retained local-agent routes.
- [Coordinate people, views and independent agents](cookbooks/coordinate-participants/COOKBOOK.md) — Coordinate people, views and agent runs as an ordinary reducer on the page log: per-tab Workers, independently admitted signers, addressed requests, fenced claims and frozen contribution slots.
- [Federate queries across multiple pages from Hosted MCP or a local agent](cookbooks/query-across-pages/COOKBOOK.md) — Introspect live chronolog-db schemas and run parallel read-only SQL or declared queries across several pages with strict per-page capability isolation.
- [Steer a running agent session from its page](cookbooks/steer-an-agent-session-remotely/COOKBOOK.md) — Route chat, voice, quick actions and approvals from a session page into the running Claude Code, Codex or Antigravity session, and be honest about when they arrive.

### Coordinate state

- [Guard CRDT edits with causal and row assumptions](cookbooks/guard-crdt-assumptions/COOKBOOK.md) — Attach signed outcome dependencies (op_accepted, op_rejected) and ergonomic SQL row guards (based_on_row, row_matches) so offline edits self-heal or surface cleanly in a conflict inbox.
- [Make bookings, checkouts and payouts final while editing stays offline](cookbooks/make-results-final/COOKBOOK.md) — Settle contested bookings, checkouts and payouts with height-stratified settlement contracts, governed/timed takeover with monotonic recovery fences, committee finality protection, exact committed dependency links, multi-log joint facts and sagas, and offline allowances.
- [Preview AI agent edits with zero-copy SQL branches](cookbooks/preview-agent-sql-branches/COOKBOOK.md) — Let agents fork a Merkle-paged chronolog-db in O(1), compute exact row diffs, and submit guarded proposals humans can approve with one click.

### Decide and act

- [Build a comparison and decision workspace](cookbooks/compare-options/COOKBOOK.md) — Make criteria, units, provenance, and uncertainty inspectable instead of disguising assumptions behind a single score.
- [Explore assumptions with what-if scenarios](cookbooks/explore-what-if-scenarios/COOKBOOK.md) — Build a bounded model with an inspectable baseline, comparable scenarios, sensitivity checks, and explicit uncertainty.
- [Observe long-running work and enable intervention](cookbooks/observe-long-running-process/COOKBOOK.md) — Separate freshness, progress, failures, and intervention from the agent conversation that may come and go.
- [Review an exact proposal before acting](cookbooks/review-exact-proposal/COOKBOOK.md) — Bind approval to immutable content and an explicit version, expiry, and execution policy.
- [Review and execute a batch with clear partial outcomes](cookbooks/run-reviewed-batch-actions/COOKBOOK.md) — Freeze the selected work, preview per-item effects, and expose bounded execution, cancellation, retries, and uncertain outcomes without hiding partial completion.

### Design everyday interactions

- [Build forms people can complete and correct](cookbooks/build-correctable-forms/COOKBOOK.md) — Choose progressive fields, validation, saved drafts, review, and submission recovery that preserve meaning and user-entered work.
- [Make the complete interaction accessible](cookbooks/complete-accessible-interactions/COOKBOOK.md) — Preserve keyboard operation, focus, understandable status, and equivalent task paths from first use through errors, recovery, and completion.
- [Localize language, numbers, and direction coherently](cookbooks/localize-an-interaction/COOKBOOK.md) — Keep language, locale, time zone, source values, plural messages, and bidirectional layout consistent without losing drafts or changing meaning.
- [Search and filter a growing collection](cookbooks/search-and-filter-collections/COOKBOOK.md) — Make query scope, filtering, ordering, and selection understandable as results grow, change, or become unavailable.
- [Undo and revise work without changing its meaning](cookbooks/undo-and-revise-work/COOKBOOK.md) — Choose local undo, revision history, guarded reversal, or explicit compensation according to what changed and who may have acted on it.
- [Write and review a document across revisions](cookbooks/write-with-versioned-feedback/COOKBOOK.md) — Keep drafts, anchored feedback, suggested changes, reviewer decisions, and publication tied to the document versions they concern.

### Guide and coordinate work

- [Choose when to interrupt](cookbooks/choose-interruptions/COOKBOOK.md) — Match quiet telemetry, agent wake, local cues, timers, and notifications to a meaningful decision point.
- [Collect private responses and publish a reviewed aggregate](cookbooks/collect-private-responses/COOKBOOK.md) — Keep answers and assignments private while giving a facilitator an explicit, versioned path to shared results.
- [Coordinate views and attention across devices](cookbooks/coordinate-devices/COOKBOOK.md) — Assign useful device purposes while keeping authority, freshness, focus, and completion receipts distinct.
- [Complete a field inspection with reviewable evidence](cookbooks/document-a-field-inspection/COOKBOOK.md) — Combine a versioned checklist, measurements, annotated evidence, exceptions, offline draft recovery, and a reviewed handover report.
- [Guide a task with explicit checkpoints](cookbooks/guide-explicit-checkpoints/COOKBOOK.md) — Separate task definition from progress, and choose intentional completion, resume, and replanning behavior.
- [Guide practice with useful feedback](cookbooks/guide-practice-and-feedback/COOKBOOK.md) — Make attempts, hints, scoring, reflection, and return sessions transparent without confusing assistance or activity with demonstrated mastery.
- [Hand off responsibility with a clear acceptance](cookbooks/hand-off-responsibility/COOKBOOK.md) — Transfer task context and unresolved work through an explicit offer and acceptance without confusing assignment, access, or completion.
- [Join or transfer a page across devices](cookbooks/join-across-devices/COOKBOOK.md) — Choose role-aware links and a usable transfer method without turning device purpose into authority.
- [Plan work across time zones and deadlines](cookbooks/plan-time-and-deadlines/COOKBOOK.md) — Distinguish dates, timed commitments, and recurring intent while making overdue work, rescheduling, and real reminder delivery understandable.
- [Publish the smallest useful page](cookbooks/publish-smallest-page/COOKBOOK.md) — Start with ordinary authored files and one useful event/reply loop, then add structure only when the task needs it.
- [Run a companion page for an agentic session](cookbooks/run-a-session-companion-page/COOKBOOK.md) — Decide when a long agent session gets its own page, pick a session template, keep it current from the CLI or helpers, and archive it with ref-counted daemon shutdown when the session ends.
- [Reserve shared resources without double booking](cookbooks/schedule-shared-resources/COOKBOOK.md) — Guide people from availability to a confirmed reservation with explicit holds, time interpretation, capacity, and authoritative conflict checks.
- [Share live signals without recording history](cookbooks/share-live-signals/COOKBOOK.md) *(runnable snippets)* — Send typing, presence, cursors, progress and transient messages through a bounded live channel with explicit expiry and delivery policy.
- [Show an agent's progress people can trust](cookbooks/show-agent-progress/COOKBOOK.md) — Model status, tasks, key points and events so a person can tell at a glance what an agent is doing, how much is left, and what needs them.
- [Track routines without misleading progress](cookbooks/track-habits-and-routines/COOKBOOK.md) — Separate recurring intentions from observed completion, skips, corrections, reminders, and explicit day-boundary rules.
- [Triage an incoming queue without losing work](cookbooks/triage-incoming-work/COOKBOOK.md) — Turn incoming items into owned, prioritized work with explicit duplicate, snooze, escalation, and resolution policies.

### Keep work dependable

- [Adapt an interface without losing work](cookbooks/adapt-without-losing-work/COOKBOOK.md) — Choose ordinary DOM, framework state, or declarative rendering while preserving drafts, focus, and stable task identity.
- [Open a private page quickly and reconnect without losing work](cookbooks/boot-and-reconnect-private-pages/COOKBOOK.md) — Open a page's log from the device first, join with a host attestation or an invite, write locally and let an ordered outbox deliver, verify every pulled statement, wait for keys without blocking, and handle removal and an expired sign-in.
- [Choose the right home for application data](cookbooks/choose-data-model/COOKBOOK.md) — Match authority, ordering, lifetime, and privacy to each kind of information instead of putting everything in shared state.
- [Choose who governs a page and say plainly who can get in](cookbooks/choose-page-governance/COOKBOOK.md) — Pick the page log's roles, how devices join (sign-in, approval, invite, an open role, an org group), whether one owner device acts alone or M of N approvers must agree, and when to turn on paranoid mode, and show visitors honestly whenever a page is not private.
- [Connect an agent that actually resumes](cookbooks/connect-resuming-agent/COOKBOOK.md) — Route requests into an active turn or resume the intended idle conversation, and acknowledge only handled work.
- [Evolve live schemas, RLS rules, and ES Module reducers without redeploys](cookbooks/evolve-live-schema-and-reducers/COOKBOOK.md) — Author declarative reducers with defineReducer, package them deterministically with @chronolog/pack, stay inside deterministic fuel, dry-run and simulate before signing, hot-publish to $reducers, and lock finished rules with $seals.
- [Export, inspect, and restore portable work](cookbooks/export-and-restore-work/COOKBOOK.md) — Make exports explicit about their contents and limits, then preview identity mappings and conflicts before restoring reviewed work.
- [Ingest telemetry with a bounded budget](cookbooks/ingest-bounded-telemetry/COOKBOOK.md) *(runnable snippets)* — Choose acquisition and spool behavior while making backpressure, retention, and data loss explicit.
- [Keep an active task usable](cookbooks/keep-task-active/COOKBOOK.md) — Choose foreground wake lock and interruption behavior without promising background execution.
- [Give people control over sensitive information](cookbooks/manage-sensitive-data/COOKBOOK.md) — Minimize collection, keep private and shared representations distinct, and make redaction, export, retention, and deletion reflect actual authority.
- [Produce pages in volume from templates](cookbooks/produce-pages-from-templates/COOKBOOK.md) — Keep a per-repo template set, create thin instances in one call, add manifest-only variants, and roll template changes out to every instance.
- [Publish coherent page updates](cookbooks/publish-coherent-updates/COOKBOOK.md) — Keep authored assets, runtime identity, nested paths, and draft-aware updates consistent within one target system.
- [Publish public starters with temporary forks](cookbooks/publish-forkable-public-starters/COOKBOOK.md) — Publish a read-only Tendril with editable source so visitors can try it locally, create a temporary private fork, or keep a permanent copy.
- [Maintain a shared editable collection](cookbooks/reconcile-concurrent-edits/COOKBOOK.md) — Choose stable identities and explicit conflict behavior for additions, edits, ordering, and deletion.
- [Recover from queued, repeated, and outdated work](cookbooks/recover-outdated-work/COOKBOOK.md) — Keep original command meaning across interruption and distinguish retry from a new, deliberately reviewed action.
- [Remix application structure or copy a live page](cookbooks/remix-and-snapshot-apps/COOKBOOK.md) — Reuse an app with a clean copy, or copy a page with the data you can read into a new page whose log is seeded by an encrypted command; on public pages a copy can follow its parent and merge back with the authors' signed commands.
- [Report live page errors and diagnostics to your agent](cookbooks/report-page-diagnostics/COOKBOOK.md) *(runnable snippets)* — Capture boot-to-runtime browser errors in a redacted ring buffer and stream live diagnostics over ephemeral signals.
- [Resume across devices and agent sessions](cookbooks/resume-across-sessions/COOKBOOK.md) — Keep task context, consumer progress, view checkpoints, and device focus separate so a handoff does not skip work.
- [Build a local-first peer application](cookbooks/run-a-peer-application/COOKBOOK.md) *(runnable snippets)* — Author durable signed facts over @chronolog/kernel, @chronolog/prolly, @chronolog/datalog, and @chronolog/derivations—with atomic in-app reducer upgrades, pure-WASM jets (authority-jet.wasm), and identical LogService hosting across Workers and self-hosted Node.
- [Seal immutable rules, enforce topic invariants, and preview edits with simulate()](cookbooks/seal-rules-and-enforce-invariants/COOKBOOK.md) — Write self-describing reducers with defineReducer, keep shared invariants under one application owner and validate complete candidate state, lock finalized rules forever with kernel-enforced $seals, verify WebAuthn P-256 proofs, and dry-run mutations with session.simulate().
- [Share verified information between logs](cookbooks/share-verified-information/COOKBOOK.md) — Connect independent logs using post-quantum signed replayable exports, with explicit disclosure, coverage and revocation semantics.
- [Test an adaptive page honestly](cookbooks/test-adaptive-page/COOKBOOK.md) — Use exact authored files and explicit fixtures, then verify authority and transactions at the real service boundary.
- [Upstream templates, agent-free upgrades, and cross-log awareness](cookbooks/upstream-templates-and-cross-log-updates/COOKBOOK.md) — Follow a pinned home-bundle upstream with SHA-256-verified, agent-free fast-forward upgrades published on the page log, roll back from the log's own release history, review diverged updates on a preview branch, and learn of new releases through untrusted hints or direct polling.
- [Keep a task useful offline and reconnect deliberately](cookbooks/work-offline-and-reconnect/COOKBOOK.md) — Prepare the exact page for offline use, preserve local drafts and pending intent, and reconcile current authority and task context on return.

### Make sense of information

- [Build local-first encrypted AI memory and hybrid search](cookbooks/build-local-hybrid-memory/COOKBOOK.md) — Combine chronolog-db FTS5 full-text search, sqlite-vec vector similarity, and write RLS inside Merkle-paged CAS for zero-infrastructure offline semantic search.
- [Monitor a long run from the session page](cookbooks/monitor-a-run-from-the-session-page/COOKBOOK.md) — Push machine metrics and result series from an agent to its session page with bounded storage, one unit per chart, and batched writes.
- [Present live measurements honestly](cookbooks/present-live-measurements/COOKBOOK.md) *(runnable snippets)* — Choose a bounded data model, rendering approach, and recovery policy without hiding gaps or mixing runs.
- [Run a bounded measurement experiment](cookbooks/run-measurement-experiment/COOKBOOK.md) — Choose acquisition, aggregation, intervention, and export policies before treating a dashboard as an experimental record.
- [Turn messy records into useful signals](cookbooks/turn-records-into-signals/COOKBOOK.md) — Project fields, preserve units, and bound flattening without silently changing the meaning of a source record.
<!-- cookbook-index:end -->

## Contribute and verify

See [contribution guidance](guides/contributing.md) and [evidence levels](guides/evidence.md).
Useful failures and rejected alternatives are valuable contributions.

```sh
npm ci
npm run check
npm run build
```

The ordinary check is local and content-focused: metadata, reading links, generated
output, and deterministic snippet checks. It needs no service or
contrib/core release synchronization. `dist/` contains a content-only site snapshot
and an archive manifest. See [validation](guides/validation.md) for browser and
hosted qualification using explicitly supplied public core artifacts.

See [sources and terms](SOURCES.md). This collection grants no new license.
