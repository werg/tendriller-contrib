# Tendriller cookbook reading index

For initial setup, read [connected-app setup](guides/connected-app-setup.md). Keep the selected connector’s serviceOrigin or the origin supplied by the person. Call tendril_guide when available; use the returned same-origin setup links if the installed catalog omits it. Check /api/readiness before new-app downloads or installation, stop on paused or unverified creation, and verify the host’s immutable first-app release composition. An empty app list is not a missing plugin. Prepare and publish before owner sign-in; never block on a claimed reply. Existing apps resume their retained identity and actual permissions. Core’s deployed guide owns runnable setup.

Inspect the task and existing files first. Select only relevant guides; related links are optional reading, not dependencies. Explain consequential choices and a plausible rejected alternative. Implement page-owned source through the public core contract. Reading a guide installs nothing.

Use the current ML-DSA-65 signer and mandatory ML-KEM-768 wrapKey contract. Do not retain classical-only key fallbacks or 32-byte signer assumptions. [Post-quantum application cryptography](guides/post-quantum-cryptography.md) covers exact-source archives, randomized-signature retries, sizes and separate TLS/OAuth/WebAuthn dependencies.

Use the [common application session](guides/application-primitives.md): one log supplies an atomic application owner with reducer-topic components, and a pinned interpretation evaluates an exact input cut. Chronological order is the standard program, not a universal kernel rule. Define fixed topic/command and topic/query routes; put SQL, guards, authorization and read projections in pinned reducer code. The client sends command/arguments or query/arguments, and applicationCommand builds the same invocation for simulate(). Initialized browsers save locally without an agent, peer or checkpoint signer. Keep historical outcomes, current applicability, agreement, assurance, freshness and availability distinct.

Keep governance, client acceptance policy and deployment settings separate. Key groups control disclosure independently of application ownership; payload roles grant no credentials. Preserve exact logical request identities across retries and transport rewrapping. Missing data, keys or unsupported semantics are requirements, not business rejections. Supported closure policies establish precisely named obligations; closing selection alone cannot close an outcome with evolving authority. Irreversible effects require accepted release evidence, stable identities and destination reconciliation. Restore complete continuation state without rewinding validator journals or delivery obligations. Follow the selected runtime's supported profiles and qualification evidence; do not infer execution from an ordering certificate. The host is blind except for opt-in hosted MCP, which is host-trusted.

Connect the creating agent to a page's meaningful updates and explicit requests by default unless the person opts out or the app clearly has no agent-facing interaction. Browser-first enrollment does not replace the receiver. Follow the [receive-route handoff checklist](guides/connected-app-setup.md#connect-the-page-back-to-the-creating-agent-by-default) to select and verify the authorized live, scheduled or on-demand route. Identify your current harness, then open its setup guide before choosing a listener. Start at the [agent platform guides](https://tendriller.dev/agents) for the hosted service or the selected origin's advertised platform guide. If your harness is not listed, use the [host capability matrix](https://github.com/werg/tendriller/blob/HEAD/docs/CONVERSATION_DELIVERY.md#qualify-the-host-during-setup) and verify what it actually supports. For unattended replies, read [Connect an agent that actually resumes](cookbooks/connect-resuming-agent/COOKBOOK.md). Bind availability to the actual worker and handled topics, not the native owner or one-shot waiter; verify the exact conversation through a request, receipt and answer, then a second request after the turn ends. Preserve private thread bindings and durable handled checkpoints. Do not promise wake from queue admission, on-demand access or page residency.

For multi-participant workspaces, start with [Coordinate people, views and independent agents](cookbooks/coordinate-participants/COOKBOOK.md). Model requests, claims and results as an ordinary page-log reducer that records each write's signer; labels and availability do not establish agent execution authority.

The [peer application cookbook](cookbooks/run-a-peer-application/COOKBOOK.md) uses public @chronolog/peer-session APIs directly. Prefer createLiveView/createViewStore or equivalent FRP derivation: materialized snapshot plus separate local drafts/view state. Invalidate and rederive after changed order, outcomes or schema; preserve stable selection and focus. Executable checks require matching immutable archives and fresh evidence for this protocol.

Start from an [application journey](guides/use-cases.md) when the user names an outcome rather than a technical decision. Follow the person through first use, correction, completion, and return; preserve the evidence boundary of every claimed check.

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

See [evidence](guides/evidence.md), [contribution guidance](guides/contributing.md), and [core public entry](https://github.com/werg/tendriller/blob/HEAD/agent.md).
