# Tendriller cookbook reading index

For initial setup, read [connected-app setup](guides/connected-app-setup.md). Keep the selected connector’s serviceOrigin or the origin supplied by the person. Call tendril_guide when available; use the returned same-origin setup links if the installed catalog omits it. Check /api/readiness before new-app downloads or installation, stop on paused or unverified creation, and verify the host’s immutable first-app release composition. An empty app list is not a missing plugin. Prepare and publish before owner sign-in; never block on a claimed reply. Existing apps resume their retained identity and actual permissions. Core’s deployed guide owns runnable setup.

Inspect the task and existing files first. Select only relevant guides; related links are optional reading, not dependencies. Explain consequential choices and a plausible rejected alternative. Implement page-owned source through the public core contract. Reading a guide installs nothing.

Use the current ML-DSA-65 signer and mandatory ML-KEM-768 wrapKey contract. Do not retain classical-only key fallbacks or 32-byte signer assumptions. [Post-quantum application cryptography](guides/post-quantum-cryptography.md) covers exact-source archives, randomized-signature retries, sizes and separate TLS/OAuth/WebAuthn dependencies.

Use the [common application session](guides/application-primitives.md): one log supplies an atomic application owner with reducer-topic components, and a pinned interpretation evaluates an exact input cut. Chronological order is the standard program, not a universal kernel rule. Define fixed topic/command and topic/query routes; put SQL, guards, authorization and read projections in pinned reducer code. The client sends command/arguments or query/arguments, and applicationCommand builds the same invocation for simulate(). Initialized browsers save locally without an agent, peer or checkpoint signer. Keep historical outcomes, current applicability, agreement, assurance, freshness and availability distinct.

For an existing workspace, [choose the update](guides/application-primitives.md#choose-the-update) before changing files or publishing. For a terminal or Python task check [Desktop access and the bound image](cookbooks/build-with-wasm-os/COOKBOOK.md#choose-access-and-check-the-image) first.

For a trusted private team, use [fast private opens](cookbooks/boot-and-reconnect-private-pages/COOKBOOK.md#fast-defaults-for-agents). Keep normal attested admission, verified checkpoints and the signed publisher build. Respect stricter owner settings.

Keep governance, client acceptance policy and deployment settings separate. Key groups control disclosure independently of application ownership; payload roles grant no credentials. Preserve exact logical request identities across retries and transport rewrapping. Missing data, keys or unsupported semantics are requirements, not business rejections. Supported closure policies establish precisely named obligations; closing selection alone cannot close an outcome with evolving authority. Irreversible effects require accepted release evidence, stable identities and destination reconciliation. Restore complete continuation state without rewinding validator journals or delivery obligations. Follow the selected runtime's supported profiles and qualification evidence; do not infer execution from an ordering certificate. The host is blind except for opt-in hosted MCP, opt-in Cloud Agents, and opt-in Page AI Compute, which are host-trusted and disabled on Paranoid pages.

Connect the creating agent to a page's meaningful updates and explicit requests by default unless the person opts out or the app clearly has no agent-facing interaction. Browser-first enrollment does not replace the receiver. Follow the [receive-route handoff checklist](guides/connected-app-setup.md#connect-the-page-back-to-the-creating-agent-by-default) to select and verify the authorized live, scheduled or on-demand route. Identify your current harness, then open its setup guide before choosing a listener. Start at the [agent platform guides](https://tendriller.dev/agents) for the hosted service or the selected origin's advertised platform guide. If your harness is not listed, use the [host capability matrix](https://github.com/werg/tendriller/blob/HEAD/docs/CONVERSATION_DELIVERY.md#qualify-the-host-during-setup) and verify what it actually supports. For unattended replies, read [Connect an agent that actually resumes](cookbooks/connect-resuming-agent/COOKBOOK.md). Bind availability to the actual worker and handled topics, not the native owner or one-shot waiter; verify the exact conversation through a request, receipt and answer, then a second request after the turn ends. Preserve private thread bindings and durable handled checkpoints. Do not promise wake from queue admission, on-demand access or page residency.

For multi-participant workspaces, start with [Coordinate people, views and independent agents](cookbooks/coordinate-participants/COOKBOOK.md). Model requests, claims and results as an ordinary page-log reducer that records each write's signer; labels and availability do not establish agent execution authority.

The [peer application cookbook](cookbooks/run-a-peer-application/COOKBOOK.md) uses public @chronolog/peer-session APIs directly. Prefer createLiveView/createViewStore or equivalent FRP derivation: materialized snapshot plus separate local drafts/view state. Invalidate and rederive after changed order, outcomes or schema; preserve stable selection and focus. Executable checks require matching immutable archives and fresh evidence for this protocol.

Start from an [application journey](guides/use-cases.md) when the user names an outcome rather than a technical decision. Follow the person through first use, correction, completion, and return; preserve the evidence boundary of every claimed check.

### Access and identity

- [Encrypt topics with declared key groups](cookbooks/encrypt-rows-and-scale-group-keys/COOKBOOK.md) — Give confidential topics their own declared key group by person and role, require ML-KEM-768 key distribution, test the boundary with an excluded device, and know what a page log does not do: row-level private groups, envelope padding and tree rotation.

### Build and evolve

- [Develop self-hosted Tendrils with Git, two-way GitHub mirror, or MCP source tools](cookbooks/develop-self-hosted-tendrils-with-git/COOKBOOK.md) — Keep a Tendril's own editable source in its `chronolog/source` Git repository with `@tendriller/kit` and `tendril.json`, develop with `git-remote-tendril` or git-less MCP `source_*` tools, map Chronolog forks as Git remotes, and mirror supported Git histories with GitHub.

### Build on the session

- [Build a shared Wasm OS workspace](cookbooks/build-with-wasm-os/COOKBOOK.md) *(runnable snippets)* — Run shell tools and resumable apps from a real page session; enforce filesystem policy and record signed decisions without turning a file into an authority grant.
- [Export readable work or restore a lost log](cookbooks/export-and-restore-work/COOKBOOK.md) — Separate a portable query snapshot, a historical evidence export and a verified service restore; none is a copy of the device’s secrets.
- [Fork a workspace, split an app, or try it privately](cookbooks/fork-workspaces-and-processes/COOKBOOK.md) — Choose between a named page fork, a constant-size historical continuation fork and an isolated local scratchpad.
- [Publish a public starter people can try privately](cookbooks/publish-forkable-public-starters/COOKBOOK.md) — Publish a read-only public source and offer a named, temporary or permanent copy without equating a public link with editor access.
- [Remix an app or copy the data you can read](cookbooks/remix-and-snapshot-apps/COOKBOOK.md) — Choose a clean source reuse, a separate live-data copy, or signed follow/merge; know what will not be transferred.

### Choose inputs and algorithms

- [Choose a voice interaction](cookbooks/choose-voice-interaction/COOKBOOK.md) *(runnable snippets)* — Compare typed input, push-to-talk, energy detection, and explicit wake engines with consent and reliable stop behavior.
- [Connect an instrument and interpret its protocol](cookbooks/connect-instrument/COOKBOOK.md) *(runnable snippets)* — Separate permission, packet framing, command policy, and bounded telemetry from a task-specific hardware interface.
- [Discover capabilities and design around them](cookbooks/discover-capabilities/COOKBOOK.md) *(runnable snippets)* — Distinguish API presence from usable permission and offer a task-completing alternative before requesting access.
- [Follow location changes and route progress](cookbooks/follow-location-progress/COOKBOOK.md) *(runnable snippets)* — Filter uncertain fixes, choose arrival semantics, and keep a route usable when foreground location stops.
- [Turn noisy motion into useful events](cookbooks/interpret-motion/COOKBOOK.md) *(runnable snippets)* — Calibrate simple motion heuristics and describe their uncertainty before treating an event as progress.

### Collect evidence

- [Capture, review, and send evidence](cookbooks/capture-reviewed-evidence/COOKBOOK.md) *(runnable snippets)* — Design permission, review, durable submission, and recovery around evidence the person actually intends to send.
- [Keep attachments available across devices](cookbooks/store-lazy-peer-media/COOKBOOK.md) — Store compact references in the log, keep the bytes as the page log's content, and fetch verified media only when someone opens it.

### Coordinate participants

- [Configure account-owned cross-tendril Cloud Agents](cookbooks/configure-cloud-agents/COOKBOOK.md) *(runnable snippets)* — Run durable @earendil-works/pi-durable agents in SQLite-backed Durable Objects with Workers AI or encrypted BYOK keys, scoped per-tendril capabilities and trigger policies, and idempotent /_tendril/agents/cloud/:handle turns.
- [Run MCP agent workflows with a review and wake boundary](cookbooks/run-mcp-agent-workflows/COOKBOOK.md) — Use a real grant, an owner-write task or an explicit fallback, and previewed writes reviewed by an authorized publisher rather than giving an agent publication rights.
- [Teams, directory URLs, and access through Home](cookbooks/teams-and-cross-log-delegation/COOKBOOK.md) — Keep Team directory ownership on the host, and let one log decide who holds roles on many others. A Personal Home publishes its people's page roles as a signed delegation view, and a team has a host-kept roster log that publishes the team's members the same way; each linked page log imports them, delegates up to a cap, and verifies every cut itself. The host moves pages to each new cut (for a team removal, before the request returns), members move paranoid pages, and a page's own removal always wins.

### Coordinate people and tools

- [Coordinate people, views and independent agents](cookbooks/coordinate-participants/COOKBOOK.md) — Coordinate people, views and agent runs as an ordinary reducer on the page log: per-tab Workers, independently admitted signers, addressed requests, fenced claims and frozen contribution slots.

### Coordinate state

- [Make bookings, checkouts and payouts final while editing stays offline](cookbooks/make-results-final/COOKBOOK.md) — Distinguish a write that shows locally from one the log's anchors made final; release irreversible effects from the final prefix or give agents offline allowances to match the decision.

### Guide and coordinate work

- [Edit page copy inline as the page owner](cookbooks/edit-page-copy-inline/COOKBOOK.md) — Let page owners and administrators edit headlines, descriptions, and cards directly in place while enforcing admin-only writes in Chronolog and syncing changes live to every visitor.
- [Publish the smallest useful page](cookbooks/publish-smallest-page/COOKBOOK.md) — Start with ordinary authored files and one useful event/reply loop, then add structure only when the task needs it.
- [Share a browser in a call or room](cookbooks/share-a-browser-together/COOKBOOK.md) — Let everyone in a page see and use one live website that loads through one person's computer.
- [Share live signals without recording history](cookbooks/share-live-signals/COOKBOOK.md) *(runnable snippets)* — Send typing, presence, cursors, progress and transient messages through a bounded live channel with explicit expiry and delivery policy.

### Keep work dependable

- [Open a private page quickly and reconnect without losing work](cookbooks/boot-and-reconnect-private-pages/COOKBOOK.md) — Open a page's log from the device first, join with a host attestation or an invite, write locally and let an ordered outbox deliver, verify each signed fact and anchor statement, wait for keys without blocking, and handle removal and an expired sign-in.
- [Choose the right home for application data](cookbooks/choose-data-model/COOKBOOK.md) — Match authority, ordering, lifetime, and privacy to each kind of information instead of putting everything in shared state.
- [Choose who governs a page and say plainly who can get in](cookbooks/choose-page-governance/COOKBOOK.md) — Pick the page log's roles, how devices join (sign-in, approval, invite, an open role, an org group), whether one owner device acts alone or M of N approvers must agree, and when to turn on paranoid mode, and show visitors honestly whenever a page is not private.
- [Connect an agent that actually resumes](cookbooks/connect-resuming-agent/COOKBOOK.md) — Route requests into an active turn or resume the intended idle conversation, and acknowledge only handled work.
- [Evolve live schemas, RLS rules, and ES Module reducers without redeploys](cookbooks/evolve-live-schema-and-reducers/COOKBOOK.md) — Author declarative reducers with defineReducer, package them deterministically with @chronolog/pack, stay inside deterministic fuel, dry-run and simulate before signing, and bind topics to the new module on the page log.
- [Govern guest writes and execution claims separately](cookbooks/govern-guests-and-derivations/COOKBOOK.md) — Let members, signed-in visitors and anonymous visitors contribute with different rights; independently decide whose proof-backed execution claims can count.
- [Ingest telemetry with a bounded budget](cookbooks/ingest-bounded-telemetry/COOKBOOK.md) *(runnable snippets)* — Choose acquisition and spool behavior while making backpressure, retention, and data loss explicit.
- [Produce pages in volume from templates](cookbooks/produce-pages-from-templates/COOKBOOK.md) — Keep a per-repo template set, create thin instances in one call, add manifest-only variants, and roll template changes out to every instance.
- [Report live page errors and diagnostics to your agent](cookbooks/report-page-diagnostics/COOKBOOK.md) *(runnable snippets)* — Capture boot-to-runtime browser errors in a redacted ring buffer and stream live diagnostics over ephemeral signals.
- [Build a local-first peer application](cookbooks/run-a-peer-application/COOKBOOK.md) *(runnable snippets)* — Author durable signed facts over @chronolog/kernel, @chronolog/prolly, @chronolog/datalog, and @chronolog/derivations—with atomic in-app reducer upgrades and a common page-log protocol for Cloudflare and self-hosted services.
- [Safeguard topic invariants and preview edits with simulate()](cookbooks/safeguard-invariants-and-preview-edits/COOKBOOK.md) — Write self-describing reducers with defineReducer, keep shared invariants under one application owner and validate complete candidate state, verify WebAuthn P-256 proofs, and dry-run mutations with session.simulate().
- [Test an adaptive page honestly](cookbooks/test-adaptive-page/COOKBOOK.md) — Use exact authored files and explicit fixtures, then verify authority and transactions at the real service boundary.
- [Upstream templates, agent-free upgrades, and cross-log awareness](cookbooks/upstream-templates-and-cross-log-updates/COOKBOOK.md) — Follow a pinned home-bundle upstream with SHA-256-verified, agent-free fast-forward upgrades published on the page log, roll back from the log's own release history, review diverged updates on a preview branch, and learn of new releases through untrusted hints or direct polling.

### Make sense of information

- [Add stateless Page AI Compute to a Tendril](cookbooks/add-page-ai-compute/COOKBOOK.md) *(runnable snippets)* — Use opt-in /_tendril/ai/* via @tendriller/kit/helpers/ai for structured JSON extraction, decision routing, image generation saved to Chronolog CAS, sqlite-vec embeddings, streaming chat, and speech transcription—with honest offline fallback, reviewed-input UX, and BYOK or cost-proportional Workers AI metering.
- [Build local-first encrypted AI memory and hybrid search](cookbooks/build-local-hybrid-memory/COOKBOOK.md) — Combine chronolog-db FTS5 full-text search, sqlite-vec vector similarity, and write RLS inside Merkle-paged CAS for zero-infrastructure offline semantic search.
- [Present live measurements honestly](cookbooks/present-live-measurements/COOKBOOK.md) *(runnable snippets)* — Choose a bounded data model, rendering approach, and recovery policy without hiding gaps or mixing runs.

See [evidence](guides/evidence.md), [contribution guidance](guides/contributing.md), and [core public entry](https://github.com/werg/tendriller/blob/HEAD/agent.md).
