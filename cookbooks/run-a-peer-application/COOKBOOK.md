---
id: "run-a-peer-application"
title: "Build a local-first peer application"
summary: "Author durable signed facts over @chronolog/kernel, @chronolog/prolly, @chronolog/datalog, and @chronolog/derivations—with atomic in-app reducer upgrades, pure-WASM jets (authority-jet.wasm), and a common page-log protocol for Cloudflare Workers and self-hosted Node."
group: "Keep work dependable"
tags: ["peers", "events", "sql", "offline", "history-admission", "key-groups"]
choices: ["Events or permissioned SQL", "Open history or a scheduled history admission policy", "Local durability and independent peer retention"]
capabilities: []
evidence: "explained"
related: ["choose-data-model", "make-results-final", "encrypt-rows-and-scale-group-keys"]
sources: ["chronolog:docs/CRDT_CONTRACT.md", "chronolog:docs/POST_QUANTUM_CRYPTOGRAPHY.md", "chronolog:packages/peer-session/src/wrap-keys.ts", "chronolog:examples/playground/peer.mjs", "chronolog:examples/playground/policies.mjs", "chronolog:packages/peer-session/src/runtime.ts", "tendriller:docs/design/REDESIGN.md", "chronolog:docs/ARCHITECTURE.md", "chronolog:docs/DATALOG_SPEC.md", "chronolog:packages/prolly/src/tree.ts", "chronolog:packages/kernel/src/domain-fold.ts", "chronolog:packages/derivations/src/derivations.ts", "tendriller:server/src/notary-log.ts", "tendriller:server/src/log-r2-store.ts", "tendriller:server/node-service.mjs", "chronolog:packages/peer-session/src/log-application.test.ts"]
---

# Build a local-first peer application

Use the public `@chronolog/peer-session` composition for browser and native
participants. Each authorized author durably stores their signed transaction
without another participant, application server or checkpoint signer. Replicas union
immutable authenticated operations and derive their own application views.

Devices retain one ML-DSA-65 signing key and one ML-KEM-768 `wrapKey`. Use these
through the public device/session APIs, and preserve the original signed bytes
on retry. See [Post-quantum application cryptography](../../guides/post-quantum-cryptography.md)
for the key sizes and external transport/account boundaries.

This example chooses the standard chronological interpretation: signed author
timestamp, signing public-key bytes and stable fact identity. Another pinned
interpretation can choose a different order or authority view. Delivery order is not application order. Earlier
operations arriving later can revise a previously displayed SQL outcome, remove
its effective events, change schema, or reorder a list. A provisional successful
claim is not globally exclusive authority for irreversible external work.

The [application primitive guide](../../guides/application-primitives.md) explains
the independent guarantees. The [multi-participant reference](../coordinate-participants/COOKBOOK.md)
shows requests, claims and results as an ordinary page-log reducer.
These examples remain independently installed public consumers, not another
application database or production connection manager.

Retain the original command, input and operation ID on the device before sending. After a lost reply, look up that ID locally and retry it. Clear the editor only if it still contains the submitted draft. A member can resolve a private topic binding only after receiving its group key.

When implementing a log service, route `proveExportedViewRange` as a read.
Apply the same view permissions as for `proveExportedViewLookup`, including
the private Home delegation roster.

For an existing log, [choose a first-read boundary](../../guides/application-primitives.md#read-after-opening-a-page). In a direct session, `await app.caughtUp()` includes the checkpoint work a single `sync()` can leave running. Use the local materialized outcome to render your own write.

## Choose the data model and history policy

| Need | Starting point | Important boundary |
| --- | --- | --- |
| Typing, cursors, disposable progress | [Live signals](../share-live-signals/COOKBOOK.md) | No durable history or finality. |
| Durable conversation or observations | [Conversation definition](snippets/peer-conversation.mjs) | Lazy event materialization; no SQL engine required. |
| Guarded tasks or schema/data programs | [Task-board definition](snippets/peer-task-board.mjs) | The pinned task program owns schema, SQL guards, writes and its board projection. |

Ordinary offline-first applications choose `{ kind: 'open' }` in `$admission.schedule`. Local authoring and
provisional reads do not depend on a provider. `operation.finalized()` explicitly
rejects as unsupported under this policy; it never reports fake finality.

Applications that need admission or closed-time evidence explicitly schedule
`signed-frontier`, `threshold-quorum`, `member-quorum`, `optimistic-challenge`, `merkle-anchor`, or `pinned-checkpoint` admission with `session.admission.schedulePolicy()`, and close ranges with `session.admission.createCheckpoint()`. Browser and native signers use the
same verified checkpoint contract, and the blind host evaluates it identically.
An offline checkpoint signer does not block durable local writes. An offline
operation first seen behind a closed frontier in that checkpoint's scope is `excluded`
(`session.admission.opStatus(opId)`). Keep its original ID, timestamp, and signed
intent inspectable; do not silently change its time or submit a replacement.
Closed history neither promises retention nor makes an external effect exactly
once. See [history admission](../make-results-final/COOKBOOK.md).

A checkpoint is a replay derivation over exact signed inputs, with a shared
operation map and a committed output cache. Public admission checkpoints on
private logs cover public control history; they neither finalize encrypted
application operations nor exclude late encrypted work. Full private replay
manifests remain private. Computing a checkpoint does not itself close history.

For separate lines of work, use `session.fork({ mode: 'closed' | 'open' })`.
Every fork pins derived state and an unrestricted origin rewrite. The open preset
adds parent-source permission; transferred parent facts use branch rules and
never reconstruct its origin. `followOperations` transfers original signatures
explicitly; it does not start a subscription.
Source-target admission remains independent of actor roles. `includeHistory`
and `mergeFork` bring approved changes into one destination partition atomically,
with importer permissions established from the explicit source and destination cut. Keep normal transport
retries byte-identical and use a new reviewed import when a new destination intent
is required. See [Remix or fork](../remix-and-snapshot-apps/COOKBOOK.md).

## Separate device, host, and application permissions

1. Create or resume the retained device store. Use `identity.publicKey` as the signing identity.
2. Pin the exact `LogGenesis` with the reducer imports, topic bindings, initial rights and history policy.
3. On a private log, an administrator creates the initial epoch with `rotateEpoch()` or by admitting a reader (`admitMember`). An enrolled device opens its lockbox in `$keys.groups.default` locally (the session does this; code that reads a box itself uses `resolveGrantedBox` / `readLockboxFromSet`, because a large group keeps its boxes in public CAS). Topics that need a narrower audience get their own [key group](../encrypt-rows-and-scale-group-keys/COOKBOOK.md). Use the selected service’s admission helper for hosted pages.
4. Reopen the retained identity, genesis, keys and facts before contacting the host or any peer. An offline browser reload also needs the immutable application assets cached.

Use `createApplicationSession({ device, definition, genesis, casNodes })` for initial open and the retained log ID for reopening. The task program is pinned as `app/tasks` and invokes `chronolog/sql` inside its owner. Apply `initializeTaskBoard` as an ordinary signed command. Its migration installs write predicates that bind task claims to `actor()`. After a disconnected claim race the earlier eligible operation wins by authored time, and the other intent remains inspectable.

In a Worker, provide the precompiled QuickJS `wasmModule`, and give the session
a `builtins` runtime whose SQLite provider can load the module
(`createBuiltinRuntime({ providers: [sqliteProvider({ url })] })`, or
`sqliteProvider({ module })` for a module the host injects). SQLite then loads
only when a replay needs it, including when a session verifies observations or
builds checkpoints: the destination may need SQLite to replay a source even when
its own application has no SQL. Native Node sessions load the bundled runtime by
default. Direct blind-control replay accepts a prepared driver through
`sqliteDriver`. A missing or mismatched runtime is an
unsupported local capability; it must never become an application rejection or
certify a different result.

## Keep meaning in the pinned program and core engine packages

Four cleanly factored engine packages sit beneath `@chronolog/peer-session`:

- **`@chronolog/prolly`:** Content-defined, history-independent prolly trees for canonical sets, authority roots (`authorityRoot`), settlement deltas, exported lookup views, $O(\Delta)$ diffs, and pure-JS selective-disclosure inclusion/absence proofs.
- **`@chronolog/datalog`:** One stratifiable Biscuit-style Datalog authority engine with three parity-tested evaluators—the Reference Interpreter, the incremental SQL/DBSP + DRed evaluator (for custom rulesets and recursive revocations), and the ahead-of-time Rust pure-WASM jet (**`authority-jet.wasm`**) for standard admission, settlement, publishing, and builder presets.
- **`@chronolog/kernel`:** Fact/content codecs, flow-rule enforcement, verification of committee settlement contracts, domain fold execution, deterministic fuel (`UsageVector` weighted by the one protocol `CostSchedule` in `SovereignFuelMeter`, identical on every replica), the crypto suite registry (ML-DSA-65, TreeKEM), and intrinsic-keyed Negentropy reconciliation. CRDTs live in the standard programs (`chronolog/crdt`, `chronolog/text`).
- **`@chronolog/derivations`:** Unified ML-DSA-65 signed derivation records, claims, challenges, sanctions, checkpoint ladders, rewraps, and disclosure-scoped clean-fork SQLite-CAS reconstruction.

**Page upgrades.** An atomic upgrade part belongs to the lower-level kernel. A page client should use the declared migration routes and binding tools, verify each result and test with an older client. See [choose the update](../../guides/application-primitives.md#choose-the-update).

**Deterministic pure-WASM jets:** Pinned WASM modules (`authority-jet.wasm`, custom reducers) pass a build-time determinism gate (no SIMD, no threads, no unlisted imports, no randomly seeded hashers, automatic fuel metering and NaN canonicalization) and differential parity tests against the reference interpreter for results. Fuel boundaries are not identical across Datalog evaluators: the reference's from-scratch usage is the normative counter, the incremental engine matches it on its first apply, and the WASM jet runs the same semi-naive, hash-indexed algorithm and counts exactly the reference's `sqlSteps` component (not the whole vector, so it exhausts at a different `maxFuel`).

**Hosting Tendriller page logs:** A stateless Cloudflare Worker runs `LogService`
against an R2 manifest. A single conditional write publishes the new index
ranges together. Several ranges can share an immutable pack, so count
physical writes separately from the number of logical rows changed.
Durable Objects relay ephemeral signals; they are not durable log storage.
Self-hosted Node runs the same receipt protocol over `node:sqlite`. In either
case readers verify receipts against the genesis key and fold their own data.
See [private page boot and reconnect](../boot-and-reconnect-private-pages/COOKBOOK.md)
for the page protocol, distinct from the application-session example above.

`defineCommand({ topic, command, input })` names one owner and a pinned entry
point. `defineQuery({ topic, query, input })` names the corresponding read
program. Client descriptors have no handwritten SQL or projection callbacks.
The conversation, task-board and their public-package checks use these exact
routes. Low-level participants are checked by the same pinned reducer as the UI.

An application outcome receipt (not the notary’s timestamp receipt) identifies a historical outcome; a current query identifies the
present interpretation. A late fact or a changed authority cut can change current
applicability without invalidating the old receipt. Explain both when the task
requires a durable audit and a revisable current view.

## Observe four independent facts

- **Stored locally:** command/submission resolves after exact signed storage is
  durable. The ordinary Save action depends on local signing and storage, not
  network readiness.
- **Materialized locally:** `operation.materialized()` observes a current
  accepted or rejected outcome at a coherent revision. This can change.
- **Retained by peers:** `operation.retained()` observes authenticated availability
  evidence from independent named stores. It is not finality.
- **Finalized:** `operation.finalized()` observes verified checkpoint evidence
  under a scheduled history admission policy, after bodies, keys, and replay are
  available. `session.admission.opStatus(opId)` summarizes it as `local`,
  `synced`, `finalized`, `excluded` or `equivocated`.

Inspect all these facts rather than collapsing them into one success label.
Retry the exact original operation (`session.operations.retry(operationId)`)
after an uncertain reply. Every rejection except `operation_conflict` consumes
the operation ID, so a new decision needs a new ID. Preview a risky command with
`session.simulate()`, which signs and stores nothing. The session owns its durable journal; an application must not build a
second retry queue or regenerate signed time on retry.

Keep the signed log, target topic, request scope (`public` or
`encrypted/<group>`), author and logical request ID together. Different private
groups have independent request ledgers. Repeating an ID within one scope must
preserve the original intent; a new nonce or encryption wrapper does not create
a new command.
A followed parent operation keeps its original target through local folding and
reopening; it does not consume a child's own operation ID. Use its exact `opId`
when inspecting that source fact. A reviewed cherry-pick or history inclusion
has a new destination-signed operation identity and preserves its source evidence.

## Render snapshots, preserve local drafts

The [board page](checks/peer-ui/board.html) and compact layout render coherent
materialized snapshots plus separate local view state. `createLiveView`
(typed by the session it follows, so it also follows a page's
`LogApplicationSession` and its port client) invalidation re-derives lists, counts, and details. It does not append transport
arrivals to another mutable UI database. Stable `opId`s preserve selection
and links while earlier facts revise the view. Unsent text and keyboard focus
remain local. Schema invalidation exposes an explicit view error without
corrupting state or disabling unrelated offline authoring.

Chronolog’s page mesh exchanges facts and live signals over direct links when
available. Pass `topicAffinity: { mode: 'focused', always: [...] }` on
`LogApplicationSession.open` and join active resource topics via
`session.interests.join(topic)` or `createTopicGroup` (`@chronolog/peer-session/browser`,
with `createOrderedSignalLane` for reliable signal lanes) so windows and CLI clients
prioritize peers, fast-exchange, and eager folding for open topics while keeping
background updates sparing for inactive ones. The log service remains the durable
catch-up path and carries live signals for devices without a link. See
[private page boot and reconnect](../boot-and-reconnect-private-pages/COOKBOOK.md).
The independent log-service package check uses two native devices and an
in-process log service. Each device materializes its own verified view and
keeps its own SQLite store.

## Qualify the exact artifact graph

Run the [packed peer check](checks/README.md) with the candidate archive. Its
native scenario covers competing SQL claims, ML-KEM-768 lockboxes, signed retry,
`simulate()`, independent query replay, group rotation and durable reopen.
The historical peer archive has a separate fixture for history-admission
checkpoints and blind control replay. Use the selected Tendriller
composition’s first-app and browser gates for physical transports and host
publication. Record the actual artifact identities with the observed results.

Keep participating pages or native processes open for live synchronization. They
are not required to save local work. A history-admission checkpoint signer must be online
to advance its frontier; its absence does not prevent local provisional writes.
No page residency promise implies wake-up of an existing assistant conversation.

## Verified cross-log sharing

Use session.observations to export, verify, receive and reconcile cross-log results. Independent observation facts travel through ordinary fact/CAS sync after import; a transport bridge must still deliver new source evidence. The followObservation helper retries failed delivery with capped backoff and exposes close() for lifecycle cleanup. See share verified information.

The kernel SDK exposes `createSequenceProofVerifier` and `sequenceSnapshotCommitment` for standalone private projections. Provide the locally pinned verifier WASM and every authentication receipt named by the query proof; a query receipt alone is insufficient. See programmable sequence proofs.

Non-paranoid `createLiveView` and browser reads may use provisional snapshot data
immediately; native sessions opt in with `{ provisional: true }`. Owners can open
saved snapshots with `backgroundReplay: true`. Keep drafts and original operation
IDs until replay confirms or corrects the view; permissions and external effects
still use verified reads. See [responsive boot](../boot-and-reconnect-private-pages/COOKBOOK.md#verification-stays-on-the-device).
