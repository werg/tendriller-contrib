---
id: "run-a-peer-application"
title: "Build a local-first peer application"
summary: "Author durable signed facts over @chronolog/kernel, @chronolog/prolly, @chronolog/authority, and @chronolog/derivations—with atomic in-app reducer upgrades and a common page-log protocol for Cloudflare and self-hosted services."
group: "Verification and operations"
tags: ["peers", "events", "sql", "offline", "finality", "key-groups"]
choices: ["Events or permissioned SQL", "Local-only outcome or an outcome the log's anchors made final", "Local durability and the log service's copy"]
capabilities: []
evidence: "exercised"
verifiedBy: ["cookbooks/run-a-peer-application/checks/run-packed.ts", "cookbooks/run-a-peer-application/notes/2026-12-31-architecture-qualification.md"]
related: ["choose-data-model", "make-results-final", "encrypt-rows-and-scale-group-keys"]
sources: ["chronolog:docs/CRDT_CONTRACT.md", "chronolog:docs/POST_QUANTUM_CRYPTOGRAPHY.md", "chronolog:packages/peer-session/src/wrap-keys.ts", "chronolog:examples/playground/peer.ts", "chronolog:examples/playground/policies.ts", "chronolog:packages/peer-session/src/runtime.ts", "chronolog:docs/ARCHITECTURE.md", "chronolog:docs/AUTHORITY_MODEL.md", "chronolog:packages/prolly/src/tree.ts", "chronolog:packages/kernel/src/domain-fold.ts", "chronolog:packages/derivations/src/derivations.ts", "tendriller:server/src/notary-log.ts", "tendriller:server/src/log-r2-store.ts", "tendriller:server/src/self-host.ts", "chronolog:packages/peer-session/src/log-application.test.ts"]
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

Every domain folds in authored order, `(authorTime, factId)`: each author signs
its own time and the fact id breaks ties. Delivery order is not application order. Earlier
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

## Choose the data model

| Need | Starting point | Important boundary |
| --- | --- | --- |
| Typing, cursors, disposable progress | [Live signals](../share-live-signals/COOKBOOK.md) | No durable history or finality. |
| Durable conversation or observations | [Conversation definition](snippets/peer-conversation.ts) | Lazy event materialization; no SQL engine required. |
| Guarded tasks or schema/data programs | [Task-board definition](snippets/peer-task-board.ts) | The pinned task program owns schema, SQL guards, writes and its board projection. |

Ordinary offline-first applications need no finality: every valid operation merges
in authored order however late it arrives, and `operation.finalized()` is an opt-in
hook for the few transactions that must be settled (see
[make results final](../make-results-final/COOKBOOK.md)). Local authoring and
provisional reads do not depend on any provider.

For separate lines of work, copy the page or branch it; see
[Remix or fork](../fork-workspaces-and-processes/COOKBOOK.md#remix-an-app-copy-readable-data-or-follow-and-merge).

## Separate device, host, and application permissions

1. Create or resume the retained device store. Use `identity.id` (the 64-hex `PrincipalId` derived from `identity.publicKey`) as the member principal, and `identity.publicKey` as the ML-DSA-65 signing key.
2. Pin the exact genesis from `createLog`: its domains and topics, initial grants and settlement signers. Reducer imports and topic bindings are bound on the log by a holder of `bind`.
3. On a private log the creator starts each key group's first epoch in the genesis (`initialGroups`), and an administrator admits a reader with `admitMember`, which seals every epoch it holds to that device. Removing a reader or revoking its grant rotates the group. An enrolled device opens its lockbox locally (the session does this). Topics that need a narrower audience get their own [key group](../encrypt-rows-and-scale-group-keys/COOKBOOK.md). Use the selected service’s admission helper for hosted pages.
4. Reopen the retained identity, genesis, keys and facts before contacting the host or any peer. An offline browser reload also needs the immutable application assets cached.

Open the log with `LogApplicationSession.open` for the first open and reopen it by its retained log ID. The task program is pinned as `app/tasks` and invokes `chronolog/sql` inside its owner. Apply `initializeTaskBoard` as an ordinary signed command. Its migration installs write predicates that bind task claims to `actor()`. After a disconnected claim race the earlier eligible operation wins by authored time, and the other intent remains inspectable.

In a Worker, provide the precompiled QuickJS `wasmModule`, and give the session
a `builtins` runtime whose SQLite provider can load the module
(`createBuiltinRuntime({ providers: [sqliteProvider({ url })] })`, or
`sqliteProvider({ module })` for a module the host injects). SQLite then loads
only when a replay needs it, including when a session verifies observations or
builds checkpoints: the destination may need SQLite to replay a source even when
its own application has no SQL. Native Node sessions load the bundled runtime by
default. A missing or mismatched runtime is an
unsupported local capability; it must never become an application rejection or
certify a different result.

## Keep meaning in the pinned program and core engine packages

Four cleanly factored engine packages sit beneath `@chronolog/peer-session`:

- **`@chronolog/prolly`:** Content-defined, history-independent prolly trees for canonical sets, exported lookup views, and $O(\Delta)$ diffs.
- **`@chronolog/authority` (`rights.wasm`):** Compiled Rust→WASM authority engine evaluating principals, roles, capabilities, keyrings, quorums, invitations, and bans directly over canonical state-tree rows (`docs/AUTHORITY_MODEL.md`).
- **`@chronolog/kernel`:** Fact/content codecs, flow-rule enforcement, domain fold execution, deterministic fuel (`UsageVector` weighted by the one protocol `CostSchedule` in `SovereignFuelMeter`, identical on every replica), the crypto suite registry (ML-DSA-65 and ML-KEM-768 via `hpke-mlkem768-aes256gcm`, the sole suite), and intrinsic-keyed Negentropy reconciliation. CRDTs live in the standard programs (`chronolog/crdt`, `chronolog/text`).
- **`@chronolog/derivations`:** Unified ML-DSA-65 signed derivation records, claims, challenges, sanctions, checkpoint ladders, rewraps, and disclosure-scoped clean-fork SQLite-CAS reconstruction.

**Page upgrades.** An atomic upgrade part belongs to the lower-level kernel. A page client should use the declared migration routes and binding tools, verify each result and test with an older client. See [choose the update](../../guides/application-primitives.md#choose-the-update).

**Hosting Tendriller page logs:** A stateless Cloudflare Worker runs `LogService`
against an R2 manifest. A single conditional write publishes the new index
ranges together. Several ranges can share an immutable pack, so count
physical writes separately from the number of logical rows changed.
Durable Objects relay ephemeral signals; they are not durable log storage.
`tendril host` runs the same Worker on your own machine. In either
case readers verify signed facts and anchor statements against the genesis and
fold their own data.
See [private page boot and reconnect](../boot-and-reconnect-private-pages/COOKBOOK.md)
for the page protocol, distinct from the application-session example above.

`defineCommand({ topic, command, input })` names one owner and a pinned entry
point. `defineQuery({ topic, query, input })` names the corresponding read
program. Client descriptors have no handwritten SQL or projection callbacks.
The conversation, task-board and their public-package checks use these exact
routes. Low-level participants are checked by the same pinned reducer as the UI.

A signed operation identifies a historical outcome; a current query identifies the
present interpretation. A late earlier fact can change current applicability
without changing the signed operation. Explain both when the task requires a
durable audit and a revisable current view.

## Observe three independent facts

- **Stored locally:** command/submission resolves after exact signed storage is
  durable. The ordinary Save action depends on local signing and storage, not
  network readiness.
- **Materialized locally:** `operation.materialized()` observes a current
  accepted or rejected outcome at a coherent revision. This can change.
- **Final:** `operation.finalized()` resolves once the log's anchors listed the
  fact within their window, after bodies, keys, and replay are available. A
  fact no signer listed in time is refused as `late`; write it again.

Inspect all these facts rather than collapsing them into one success label.
Retry the exact original operation (`session.operations.retry(operationId)`)
after an uncertain reply. Keep an operation ID only for retrying the same
decision; a new decision needs a new ID. Preview a risky command with
`session.simulate()`, which signs and stores nothing. The session owns its durable journal; an application must not build a
second retry queue or regenerate signed time on retry.

Keep the signed log, target topic, request scope (`public` or
`encrypted/<group>`), author and logical request ID together. Different private
groups have independent request ledgers. Repeating an ID within one scope must
preserve the original intent; a new nonce or encryption wrapper does not create
a new command.

## Render snapshots, preserve local drafts

Views built with `createLiveView` (typed by the session it follows, so it also follows a page's
`LogApplicationSession` and its port client) render coherent materialized snapshots plus separate
local view state. Invalidation re-derives lists, counts, and details. It does not append transport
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
Use the selected Tendriller
composition’s first-app and browser gates for physical transports and host
publication. Record the actual artifact identities with the observed results.

See the [2026-12-31 architecture qualification report](notes/2026-12-31-architecture-qualification.md)
and its raw captures under `notes/evidence/` for measured Protocol 10 (`@chronolog/peer-session@0.22.0`)
route and fallback performance, dated Cloudflare Workers/DO/R2/D1/TURN cost modeling,
CAS/R2 durability assumptions, real-Chromium key-group rotation/revocation, browser storage
boundaries, and negative transport verification—along with the explicit boundary between
automated/local evidence and physical-network or live-billing field checks.

Keep participating pages or native processes open for live synchronization. They
are not required to save local work. A settlement signer must be online to
anchor new facts; its absence does not prevent local provisional writes.
No page residency promise implies wake-up of an existing assistant conversation.

## Verified cross-log sharing

Use `app.show(domain, rows)` (or `refs: [{ log, domain, path, ... }]` on `app.write` / `app.submit`) to prove rows from a source log under its signed state root, and attach them as `shown` on a target log write whose domain names the source via `setSource(name, { logId, domain, topics }, { for: domain })`. Target programs read verified rows directly from `tx.shown` (docs/SHOWN.md §2). See [share verified information](https://github.com/werg/tendriller/blob/HEAD/docs/INFORMATION_SHARING.md).

Process proofs verify automatically when a run or proof needs them (Cloudflare Workers install `receipt-verifier-metered.wasm` via `installReceiptVerifierModule` from `@chronolog/peer-session/proofs`). See [WASI process proofs](https://github.com/werg/chronolog/blob/HEAD/docs/WASI_PROCESS_PROOFS.md).

Non-paranoid `createLiveView` and browser reads may use provisional snapshot data
immediately; native sessions opt in with `{ provisional: true }`. Owners can open
saved snapshots with `backgroundReplay: true`. Keep drafts and original operation
IDs until replay confirms or corrects the view; permissions and external effects
still use verified reads. See [responsive boot](../boot-and-reconnect-private-pages/COOKBOOK.md#verification-stays-on-the-device).
