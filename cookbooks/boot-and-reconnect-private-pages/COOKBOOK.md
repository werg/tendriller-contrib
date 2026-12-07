---
id: boot-and-reconnect-private-pages
title: "Open a private page quickly and reconnect without losing work"
summary: "Use 1-RTT boot with prolly-tree authority proofs and new-device self-admission, derivations/claims, sequenced cursor catch-up plus intrinsic-keyed Negentropy, offline rewrap retry on minWriteEpoch, and Layer-1 epoch-rotation wakeups while preserving offline authoring."
group: Keep work dependable
tags: ["offline", "admission", "encryption", "peers", "sync", "snapshots", "performance"]
choices: ["Retained profile or fresh enrollment", "Direct peer sync or the host sync-v3 path", "Full replay or a checked snapshot bootstrap", "Padded envelopes or exact payload lengths"]
capabilities: ["Chronolog application session", "Tendriller participation controller"]
evidence: explained
sources: ["tendriller:docs/tutorial/shared/helpers/private-app-loader.mjs", "tendriller:docs/tutorial/shared/helpers/page-worker.mjs", "tendriller:docs/tutorial/shared/helpers/persisted-view.mjs", "tendriller:scripts/test/first-data.test.mjs", "tendriller:scripts/test/browser/provisional-snapshot.test.mjs", "tendriller:docs/tutorial/shared/helpers/hub-tools.mjs", "tendriller:docs/tutorial/templates/project-hub/page.mjs", "tendriller:scripts/test/tool-module-verification.test.mjs", "tendriller:tools/cli/lib/page-derivation.mjs", "tendriller:server/src/application.ts", "tendriller:scripts/bench/browser.mjs", "tendriller:scripts/bench/workspace.mjs", "tendriller:scripts/bench/README.md", "tendriller:scripts/test/browser/private-publication.test.mjs", "tendriller:scripts/test/browser/page-forks.test.mjs", "tendriller:scripts/test/browser/bench-instrumentation.test.mjs", "tendriller:docs/design/PRIVATE_PUBLICATIONS_AND_REDUCERS.md", "tendriller:docs/SECURITY_VERIFICATION.md", "tendriller:session/diagnostic-actions.mjs", "tendriller:collaboration/test/diagnostic-actions.test.mjs", "tendriller:docs/SESSION_BOOTSTRAP.md", "tendriller:docs/LOCAL_FIRST.md", "tendriller:docs/PERFORMANCE_PLAN.md", "tendriller:docs/PROTOCOL.md", "tendriller:docs/VERIFIED_CHECKPOINTS.md", "tendriller:docs/tutorial/shared/helpers/browser-bootstrap.mjs", "tendriller:session/admission.mjs", "tendriller:session/home-governance.mjs", "tendriller:docs/tutorial/shared/helpers/page-data.mjs", "tendriller:docs/STATE_MODELS.md", "tendriller:session/checkpoint-writer.mjs", "tendriller:session/participation.mjs", "tendriller:session/participation.d.mts", "tendriller:session/sync-scheduler.mjs", "tendriller:session/readiness.mjs", "tendriller:contract/transport-diagnostics.d.mts", "tendriller:runtime/src/transport.ts", "tendriller:server/src/log-service.ts", "tendriller:server/src/mailbox.ts", "chronolog:docs/CRDT_CONTRACT.md", "chronolog:docs/PERFORMANCE.md", "chronolog:examples/inspect-reservation.mjs", "chronolog:packages/peer-session/src/fact-store.ts", "chronolog:packages/peer-session/src/cas-ownership.ts", "chronolog:packages/peer-session/src/session.ts", "chronolog:packages/records/src/bytes-store.ts", "chronolog:packages/records/src/cas-retention.ts", "chronolog:packages/records/src/cas.ts", "chronolog:packages/records/README.md", "chronolog:packages/materializer/src/materialized-cache.ts", "chronolog:packages/peer-session/src/http-sync.ts", "chronolog:packages/peer-session/src/browser-tab-owner.ts", "chronolog:packages/peer-session/src/session-types.ts", "tendriller:session/host-sync.mjs", "chronolog:docs/SHARING.md", "chronolog:packages/peer-session/src/worker-application.ts", "chronolog:packages/peer-session/src/live-view.ts", "chronolog:bench/ordered-replay.mjs", "chronolog:bench/replay-workload.mjs", "tendriller:docs/design/REDESIGN.md", "chronolog:packages/prolly/src/proof.ts", "chronolog:packages/kernel/src/negentropy.ts", "chronolog:packages/derivations/src/derivations.ts"]
related: ["join-across-devices", "work-offline-and-reconnect", "encrypt-rows-and-scale-group-keys", "run-a-peer-application"]
---

# Open a private page quickly and reconnect without losing work

A signed-in owner opens a page on a new phone. The phone needs the log's genesis,
the public control records and an admitted reader's lockbox. The owner's
existing laptop can open its retained store and keep editing while the phone
waits. Once enrolled, the phone has the same offline path.

## Use the starter's bootstrap and admission controller

1. Keep the page selection, Chronolog log ID and device signing key distinct.
2. **1-RTT boot (live `application?bootstrap=1` and `LogService` `/_tendril/log/boot`):**
   - **Live Tendriller pages (`application?bootstrap=1`):** A cold open fetches the page selection, genesis, control state/snapshot, and admission metadata in one request; waiting devices can prefetch sealed app/control snapshot candidates outside Paranoid mode while original history verifies independently in the background.
   - **Chronolog `LogService` (`/_tendril/log/boot`):** A returning authenticated principal receives the latest settlement statement of each readable domain, a compact **prolly-tree authority proof** (`authorityRoot` inclusion + hash-keyed non-revocation absence proofs, verified in pure JS without SQLite WASM), checkpoint claims, and deltas in one round trip; an unauthenticated new device self-admits in RTT #2 with a fresh host attestation (`chronolog/host-attestation/v2`).
3. **Prolly-tree `authorityRoot` and derivations/claims (`@chronolog/derivations`):** Under `LogService`, both the SQL/DBSP evaluator and the hand-written Rust pure-WASM `authority-jet.wasm` commit proof-relevant authority relations into the same canonical prolly tree (`authorityRoot`), while checkpoints, index roots, view results, builds, and rewraps share one **derivation + claim** model. Outside Paranoid mode, a waiting device can prefetch sealed snapshots or checkpoint claims while awaiting keys; Paranoid mode, an unknown account, or a used-up invite waits for explicit administrator approval instead.
4. Open admitted browsers from their retained stores before starting remote
   discovery. Keep drafts scoped to the individual view.

The selected service's first-app kit supplies this lifecycle. Keep a visible
waiting-for-approval or waiting-for-keys status for a new device. A returning
device can show its current local projection and author new work during an outage.

Measure navigation until the current first view is ready, expected records are
shown and authoring is enabled (`usable` in the maintained load benchmark).
A cached first paint alone does not qualify readiness. Genesis/control bootstrap
does not poll upstream pages. The encrypted shell avoids the broad kit's eager
imports, loads device controls only while access is needed, and overlaps Service
Worker readiness with verified release retrieval. Authentication, independent
history replay, content hashes and key checks still precede their dependent uses.
The real encrypted-page browser check includes offline reload and a durable write.
Use the release gate's five runs in the same scenario order when comparing
replay counters. Cold visits add devices to the page. Warm reloads start after
history is current and reuse the membership history from those visits.

## Link a new device

When the person adds a phone from a signed-in laptop, show the link as a QR code
with `tendril.qrSvg(url, { label })` and always show the link text beside it.
The phone still enrolls with its own keys; the QR code carries no secret.

## Let tabs share one profile

`openBrowserOwner` gives each tab its own dedicated Worker. Same-profile tabs
share the retained IndexedDB identity and signed facts, and broadcast new facts
to each other. One tab at a time is the network leader for host sync and relay
traffic; another tab takes over when the leader closes. Every tab keeps local
reads and Save, and every tab reaches `history: current` by its own host round,
so a follower tab never reads as offline while its leader syncs. Each tab owns its own view, drafts, media and direct RTC
handles. Chronolog's `connectTabWorkerOwner` and `serveTabWorkerOwner` provide
this; use the starter's owner rather than adding a tab lock.

## Keep one fact path: sequenced catch-up, intrinsic-keyed Negentropy, and offline rewrap retry

Facts and content are hashes, so one sync protocol spans HTTP, WebSocket, and WebRTC:

- **Sequenced cursor catch-up:** Against a sequencer or settled domain, clients ask for "facts after position `N`" with settlement statements and their prolly-tree `delta` roots as integrity checks—$O(\text{new facts})$ with no fingerprinting. Assertions sync first, then commands for labels the principal `can` read, then CAS content lazily by reference.
- **Intrinsic-keyed Negentropy reconciliation (`@chronolog/kernel`):** For peer-to-peer links, a device's own unsequenced local edits, and author-clock (no-contract / Paranoid) logs, range-based **Negentropy** reconciles unsequenced fact sets. Ranges are always keyed by a **content-intrinsic key**—`(authorTime, factId)`, or `(0, factId)` when Hardened Metadata hides outer `authorTime`—never by local or sequencer-assigned positions, guaranteeing identical range boundaries on both peers. When both sides already hold the prolly tree of a set, they can diff the trees directly in $O(\Delta)$.
- **Honest offline-writer rewrap retry on `minWriteEpoch`:** After a member removal triggers group key rotation, the sequencer rejects writes encrypted under the superseded epoch (`minWriteEpoch` check on outer epoch metadata). When an honest offline device reconnects with queued local edits encrypted under an older epoch, the session automatically fetches the newly sealed epoch key, **rewraps (re-encrypts) the same original signed intent** under the active epoch (re-binding any outer notice header), and re-submits it—so honest offline work is never lost or duplicated, while the removed member stays locked out.
- **Layer-1 epoch-rotation notification wakeup fallback:** Because rotating a group epoch rotates the epoch-derived HMAC notify key and invalidates every Layer-2 opaque notification tag, every epoch rotation emits a content-free **Layer-1 position wakeup** to subscribed devices and agents. Sleeping Web Push browsers and idle agents wake once, sync the new epoch key, and re-register their derived Layer-2 tags rather than deadlocking silently. (Under Hardened Metadata / Paranoid mode, Layer-2 opaque tags are disabled altogether and only Layer-1 position wakeups run.)

After bootstrap, each session holds one HTTP sync link to the host
(`connectHttpSync`, composed by Tendriller's `session/host-sync.mjs`).
The link pages complete encoded requests within its 8 MiB default budget and
host replies within their 16 MiB ceiling. That accounting includes the larger
ML-DSA identities/signatures and encoded CAS bytes. A `casMore` continuation
keeps fetching the remaining CAS pages before reporting convergence; it does
not create another transport path or treat a partial object as complete.
`sync/control` exchanges public control facts and the public CAS they name.
`sync/mailbox` exchanges opaque encrypted envelopes and requires reader
membership. Each envelope uses an epoch the destination key group has reached;
anonymous authors and operations following from another signed log target need
a valid destination `mailboxTag`. The replica's admission rules still decide
whether the original target and author may act. The reply reports
`controlRevision`, `mailboxRevision`, `casWant`, `factsRejected`,
`casRejected` and `refused`. The link re-sends retryable refusals (`rejected`
once its retries are spent). A permanent refusal (a read-only member's write is
`auth`) is `refused`: the fact stays local, later rounds neither offer it nor
count it against convergence, and a change of this device's access offers it
again. An id the host lists but cannot serve (a mailbox tombstone, evicted or
covered by a checkpoint) comes back `unavailable` and counts as held. The session
publishes both as `status.extensions.hostRefused` and `hostStorage.unavailable`.
A catch-up merges and materializes once per reconcile, not per reply page.
A busy host answers `429 sync_busy`; back off rather than
opening a second path. A page or owner budget that is spent answers
`429 page_rate_limited` or `account_rate_limited` with `Retry-After`; honour it.
Control syncs still pass on a small per-principal control lane, so admission and
removal are never starved by other traffic. Agents use the same link with the
`participants:connect` scope.

Direct RTC and encrypted relay carry the same signed facts between peers. A
host mailbox reply records delivery progress. A retention receipt is a separate
signed statement from a member peer that actually holds the operation. Track
both independently of the local render and checkpoint status.

## Scale public broadcasts and large active groups

- **Viewers.** A device's role is one readiness fact (`readiness.role`): on an
  unencrypted public page, a device that is neither a writer nor an
  administrator is a `viewer`. It polls the short-lived edge cache with a
  staggered interval and skips discovery presence, invitation listeners and
  WebRTC dialing; no peer links it. The feed gives it immutable fact packs plus
  the live tail. The role follows membership: a viewer made a writer becomes a
  peer and starts dialing, and a demoted writer stops. Peers that use regular
  sync can still retrieve packed operations by id.
- **Bounded peer overlay.** Active peers link their neighbours in a ring of online
  identities. At most eight ordinary neighbours carry fact replication. A call can
  prefer direct links to its media participants, within the overall limit of
  twelve links.
- **Automatic admission with standby.** Eligible online members rank themselves
  for each arrival. The first acts immediately. The scheduler wakes other
  members after a delay to retry if the arrival is still pending.

## Verify snapshots against original operations

A foreign snapshot is a candidate computation result. Its seal authenticates the
sender and bytes; it never grants authority over state, even when the sender is
an administrator. The recipient checks the original signed operations, the exact
input cut, the pinned interpretation and deterministic execution before using the
result as verified computation. The standard interpretation uses signed chronological
order and historical admission rules.
Admission checkpoint evidence proves its particular history policy, not arbitrary
reducer execution. Neither a checkpoint signer nor a host supplies trusted state.

While that check is incomplete, `session.status.snapshot` or
`session.status.controlSnapshot` reports `'pending-verification'`. Non-paranoid
browser sessions can immediately render candidate application data using verified
code and controls. `WorkerApplicationSession.query()` and `readView()` select this presentation by
default; pass `{ provisional: false }` for a verified direct read. Native session
methods default to verified reads. The shared `createLiveView` presentation helper
explicitly requests provisional reads on both native and browser sessions.
The starter opens saved snapshots with `backgroundReplay: true`, and
`syncState(status)` says “Checking in background…” without disabling editing.
Paranoid sessions keep verified reads. Public logs with retained control-changing
operations replay those changes before choosing responsive mode.

Candidate data never installs executable reducers, source or releases, grants
membership or keys, or supplies receipts, outgoing messages, checkpoints or verified
exports. Only eligible newer application operations are projected; backdated edits
and controls wait for independent replay. Save acknowledges durable local storage;
keep drafts and exact operation IDs until their replayed outcome is known. A
mismatch corrects presentation without deleting those drafts or signed operations.
Executable descriptors in ordinary application tables are also checked separately:
`loadToolModule` fetches the publisher-approved catalog through a verified read
before selecting code or configuring the tool's bridge. A provisional approval flag
or code reference cannot authorize execution.
Provisional live views are never persisted as verified view caches. State and SQL
queries can render from O(state) snapshots; covered historical events still need
their originals, and absent verified application code must arrive before it executes.

Host sync fetches every required original history segment, including history
covered by a candidate snapshot. Storage may pack and archive those bytes but
must retain them for independent replay. Missing original history fails closed
with `REPLAY_HISTORY_UNAVAILABLE`; a signed state bundle cannot repair it.
`auditSnapshot()` can force backfill and verification, but verification does not
depend on a user requesting an audit. Snapshot trust settings and administrator
or sampled trust modes have been removed.

A one-shot public read or Git clone completes only after the recipient holds the
required signed facts. `readPublicPage()` also checks the snapshot candidate's
declared operation IDs against actual held facts; missing archived operations
reject with `HISTORY_INCOMPLETE` instead of returning an empty repository.

Only locally verified computation can produce a reusable frontier. The in-process
frontier is an opaque capability; serialized caches must reconstruct correctness
from original facts. A saved local UI view may still render as stale while its
Worker opens, but it does not become an authorization input. Bounded proof-backed
projections are a separate optional verification route for supported computations;
they do not prove arbitrary QuickJS or SQL snapshots.

Paranoid mode disables host snapshot distribution as a privacy choice. All modes
require independent computation verification. Public admission checkpoints on
private logs cover the public control partition; private application history and
outputs remain encrypted.

Local suffix folding limits repeated reducer work in a long-lived session. Its
stored checkpoints retain application state and complete execution-state roots;
late operations rewind both together to an earlier checkpoint. Diagnostic
outcomes and events move into a CAS archive, while original signed facts remain
available for deeper replay. Folding changes neither the state commitment nor
history-admission policy. Execution-state buckets load lazily on demand; the
bounded replay suffix is not a bound on all startup work.

On private logs, folded, settled encrypted envelopes can move into immutable
journal fact packs. A compact index preserves their original signed log target,
author, operation ID and order; the bodies load only when a rewind, proof export
or checkpoint needs them. Packed bodies no longer contribute one store key each
to the warm-open listing. Public operations and local pending writes remain
individual facts, and explicit full-history reads still include packed inputs.

The hash-checked pack bodies belong to the retained signed-fact journal, outside
collectible CAS and the per-log warm listing. Publication writes each body
durably, atomically merges the index through `BytesStore.compareAndSwap`, then
removes the individual envelope keys. Concurrent tabs preserve each other's
facts; a missing atomic-store capability or exhausted retry keeps the individual
records. An index delivered after a sibling missed those keys still schedules
its missing operations for materialization. A stale tab's CAS collection cannot
delete the packed journal bodies.

## Keep CAS safe across logs and tabs

A device profile shares one CAS namespace across its logs and same-profile tabs.
Use the session's collection path, including the participation controller's
ordinary maintenance, rather than treating the current page's roots as the
whole store.

Private read access is scoped to the verified genesis `logId`.
`ApplicationSession.open` establishes that identity before indexing or importing
nodes; a custom log-bound store must use
`new ContentAddressedStore({ store, scope: verifiedLogId })`. An application alias,
provenance hash, DAG link or retention root grants no access. Importing a node's
full verified canonical bytes grants that node to the receiving log; each linked
private descendant needs its own grant. Public nodes remain shared. Local grants
share one physical private body per hash and do not change hashes or exported
wire bytes. Keep unscoped storage utilities outside reducers and peer serving.

Chronolog's shared retention catalogue separately distinguishes these owners:

| Owner | What it keeps available | When ownership can change |
| --- | --- | --- |
| Durable original and external inputs | Signed operations' required resources, code and external dependencies, even after those references leave current topic state | Independent input roots accumulate without a stale cache replacing another writer's contribution |
| Current state and stored cache references | The topic, execution-state and resource graphs belonging to those exact references | A replacement publishes its reference and roots together under a storage revision guard |
| Captured read views | The state and execution roots the view actually captured | The view releases its own hold; a live-kernel rewind cannot release it |
| Pending graph publications | Every persisted chunk of an upload, key tree, derivation or other incomplete graph | Completion transfers ownership to the final reference; explicit discard retires only that publication |

This does not retain every historical materialized state forever. Live and cache
state can be superseded, and views can be released. Original or external inputs
needed for retained signed facts remain separately owned. Restoring a cache
validates its references without fetching all their graphs, so private source
provenance stays lazy. Ownership records are local availability metadata: they
grant no authority and stay out of canonical checkpoint outputs.

An unchanged warm open avoids rereading every initial-input ownership bucket.
The session keeps one 32-byte receipt for the last fully retained initial root
set, published only after all durable ownership unions finish. Concurrent opens
with different sets may replace that receipt, but cannot remove one another's
retained inputs. A failed union leaves no completion receipt for that set.
This local optimization does not bypass CAS imports, private grants or snapshot
verification checks.

For a custom multi-node CAS producer, use `cas.beginPublication()` and write
through its scoped `publication.cas`. Finish only when the durable reference and
its ownership can be published together. A crashed or interrupted publication
keeps its chunks until explicit recovery or discard; an elapsed timer is not
proof that a writer has died. Temporary views and completed publications use
non-reusable generation tokens, so releasing them does not require accumulating
permanent tombstones or allow a late completion to recreate the old hold.

Collection reads the shared catalogue, marks all owners' graphs, then deletes
bounded batches through `BytesStore.conditionalBatch`. The catalogue revision
is checked in the same transaction as deletion. A new root or pending hold
invalidates an old mark and causes a retry. This protects other logs and stale
active tabs without assigning a single packing or collection leader. A custom
backend without atomic conditional batches keeps the bytes and skips destructive
collection; a separate read followed by deletion is not a substitute.

Log-scoped private writes require a real `conditionalBatch` transaction and prefix
enumeration, and fail with `CAS_SCOPE_REQUIRES_ATOMIC_STORE` when unavailable.
The same storage revision guards both grant unions and collection, so concurrent
writers cannot replace each other's grants. Storage wrappers must forward the
actual backend capability; a per-owner queue cannot make separate reads and
writes atomic across tabs. Memory, native SQLite and IndexedDB stores provide
the required capability.

Distinguish a failed comparison from an uncertain write acknowledgement. A
failed comparison changed nothing and can be retried after reading the current
reference. A storage error may arrive after the transaction committed: reconcile
the stored reference or retained publication instead of assuming nothing was
saved or allocating a second copy. Preserve exact upload, operation and fork
identity across that recovery.

For a page fork, preserve immutable fork bootstrap and its required CAS along
with genesis. Every fork starts from a pinned state derivation and an
unrestricted origin rewrite. Permission for parent updates is separate; every
incoming operation uses fork rules. Fresh destination envelope
keys and preserved source scopes for sealed rows serve different purposes. Follow
[the fork workflow](../remix-and-snapshot-apps/COOKBOOK.md) rather than treating a
fork as a renamed local snapshot.

When a browser fork handoff already has a received package or a pending exact
genesis, a reload must resume that intent with the same target signer, private
CAS and keys. Compare an already hosted genesis before adopting or overwriting
local state. A lost successful initialization reply is a retry of the same fork;
a different hosted genesis is a conflict, not a reason to silently replace it.

## Let the participation controller keep the host checkpoint current

The starter uses `session/checkpoint-writer.mjs` after a completed host sync,
scheduling backoff tasks through the session's `sync-scheduler`.
An eligible writer may upload independently verified local computation. The
writer defers while application or control verification remains pending; paranoid
mode disables host distribution. A `null` export does not advance its uploaded
frontier or consume the next upload attempt. Snapshot storage eligibility never
makes the writer an authority over the recipient's computed state.

The writer compares the cost of uncovered history with export and upload cost,
using the host's checkpoint frontier and cold-visit bucket. It starts with a
16-operation floor and normally waits at least five minutes between attempts.
Large uncovered histories and a host mailbox at half capacity provide backstops.
A randomized delay lets a newer checkpoint reported by an ordinary sync cancel
the attempt. A write due within one second of the last successful host sync can
finish that activity; a later write becomes deferred until the next successful
ordinary sync. The writer initiates no sync of its own, and storing a host
checkpoint does not push another mailbox round. An unchanged page does not
start periodic uploads.
Keep this controller in the participant or Worker that owns the network;
page views share its status and lifecycle.

Use the controller's read-only `pendingWork` getter, the browser owner's
`participation.pendingWork` extension, or the typed
`tendril.transport.pendingWork()` convenience. The browser bridge reads the
owner explicitly registered with `tendril.transport.install(session)`;
`application.backend` intentionally does not expose owner extensions. The bridge
rejects an unavailable owner or invalid response.

The diagnostic `network` flag includes scheduled or running control, admissions,
mailbox and directory work from the shared session scheduler, including retries
whose backoff has not expired. It also includes checkpoint evaluation, scheduled
checkpoint backoff, writing and control-snapshot upload. Deferred work stays visible as
`checkpoint.deferred` but has no timer and awaits new activity, so it alone does
not set `network`. Local audit timers and replay are reported separately.
Reading these diagnostics never starts synchronization or changes the checkpoint
schedule. A bounded idle check should finish pending network work before opening
its measurement window, and report a settlement failure if that work outlives
the bound; a quiet HTTP interval alone is insufficient.

The unified Log Service in `server/src/log-service.ts` (`/_tendril/log/*`) serves 1-RTT boot, Prolly-tree authority proofs, sequenced pull, Negentropy reconciliation, and per-log CAS retention; original signed history stays recoverable in the archive.

## Open from the device, whatever the network does

After the first visit the service worker opens the saved release and the
retained profile opens its session from local genesis, so a weak network never
blocks launch. Pass `storage: liveViewStorage(profileId)` (the starter's
`persisted-view.mjs`) with `persistKey` to `createLiveView` so the last snapshot
is kept in the profile's IndexedDB and painted, marked stale, before the Worker
opens. Pass the session directly to `createLiveView`; foreign snapshots remain
pending until checked and never supply a view. The page runtime starts the page Worker during document boot; `openBrowserOwner`
takes it with `tendril.takeWorker(workerUrl)` and passes it as `worker` to
`connectTabWorkerOwner`, and constructs its own when none is handed over. A first open that fails for a transient reason (host
unreachable, timeout, 429, 5xx) retries by itself with backoff; show the wait
from `openBrowserOwner`'s `onRetry` rather than parking on a retry button. A Worker
that fails to load or boot (`WORKER_LOAD_FAILED`, `BOOT_TIMEOUT`) is retried the same
way, and the runtime retries a page module script that fails to load, with an
"Opening retries in N s…" notice, so a flaky first visit never sits silent. Load
`configuration.json` with the starter's `loadPublicConfiguration()` rather than a bare
`fetch`: it retries 5xx, network errors and truncated JSON, and fails only on 404.

On a first visit, a view with zero records must not claim the page is empty.
`session.status.extensions.history` is `awaiting-admission`, `catching-up`, `current` or
`unknown`; it becomes `current` only after a host round that started after
admission and key arrival converged (control, and mailbox on a private log).
The owner keeps retrying with backoff until one does, and again after a failed
round turns `current` into `unknown`. A round that ended only because its link
was closed (a tab handing over the network role) is not a failure.
Show "Joining — waiting for approval" or "Syncing existing records…" until then
(`zeroRecordState` in the starter's `persisted-view.mjs`) and keep Save
available. After the back/forward cache, `attachment.resume()` re-sends status
and one change notice, so live views re-derive without a manual refresh.

Treat `revision.basis.state` and `revision.basis.control` as part of the readable
revision. UI reads may carry `state: 'provisional'`, while `control` stays
`'replayed'`. Verified reads use `{ provisional: false }`. Snapshot progress is
reported separately through status, and access decisions use verified controls.
`session.onChange` reports those transitions, and `sameReadableRevision` compares
the basis as well as the digest and event coverage. Re-read access decisions
from the new coherent view; a digest-only cache must not keep a removed reader's
controls or hide a newly admitted device's actions.

An expired sign-in is not lost access: the page keeps working locally under a
"Sign in to sync" notice and syncs after sign-in. Only a confirmed on-log
removal of this device wipes its local copy. One tab's confirmation closes and
wipes every tab of the page, and a tab opened later boots to the removal page
without running any of the page's code.
From the moment that wipe starts
(`tendril.local.closed`), nothing in the document writes local data again: keep
drafts in the starter's `openPageStorage()` storage, which then stops writing,
and stop views from `tendril.local.onClose`. Look up elements with the
starter's `pageElement()`, so a handler that runs after the removal page
replaced the app does not throw. Never request persistent storage
at boot; the runtime asks on install or when writes cannot be delivered. See
[local-first page loading](https://github.com/werg/tendriller/blob/HEAD/docs/LOCAL_FIRST.md).

## Harden what the host sees

Every private log already requires ML-KEM-768 key distribution, including when
`minSuite` is omitted. For sensitive metadata, additionally configure padding
(`paddingBucketBytes`) and `hideEnvelopeAuthor` on the default key group. The signed inner operation still names its author. The
mailbox checks the epoch's `mailboxTag` and still sees the upload account or
agent, timing, group id, epoch and padding bucket. Put confidential topics in
their own [key group](../encrypt-rows-and-scale-group-keys/COOKBOOK.md).

## Measure boot honestly

Subscribe to admission changes before reading the initial snapshot. A newer event takes precedence over a delayed snapshot. Encrypted pages can wait for a readable release while keeping unlock controls available and opening automatically when keys arrive.

`tendril.perf()` returns the local boot timeline (`tendril:*` marks and spans
for the runtime, owner, session Worker, admission and participation steps).
Record it for cold open, warm reload and a waiting device rather than guessing
which phase is slow. It makes no network request.
For a warm reload measurement, let the previous visit reach a verified current
view first. Count the retained first paint separately from the work to reopen
the session and verify its original operations.

## Verify the actual failure paths

- Capture the cold bootstrap and enrollment requests. Confirm one request for
  each stage and check that an admitted device can reload with the host offline.
- Open two same-profile tabs. Keep editing in both, reload one, then close the
  network leader and confirm the other tab takes over sync and catches up.
  Each reloaded tab, follower or leader, must reach `history: current`.
- Force a `429 sync_busy` and a refused fact; confirm the link backs off, the
  UI shows the permanent refusal (`status.extensions.hostRefused`) and the page
  still reaches `history: current`.
- Bootstrap a fresh device with a forged administrator-signed snapshot and
  missing original history. In non-paranoid mode confirm data renders immediately
  with provisional basis, edits remain durable, and no new roles or outgoing effects
  are granted. Confirm Paranoid mode keeps verified reads, including after reload.
  Fetch originals and check correction converges without losing the signed edits.
- Confirm snapshot export and checkpoint signing never launder foreign state
  through a locally sealed cache. Removing the signer does not affect a result
  already independently verified from its original operations.
- Settle a control snapshot without changing the application digest. Confirm
  the change notification refreshes current membership and available actions.
- Disconnect the peers, author distinct work, reconnect and compare coherent
  results. Repeat through a forced relay and through the mailbox.
- Revoke a device, rotate keys, and verify the remaining members can author
  and the removed device lacks the new epoch key. Once the removal is
  confirmed, check that the removed browser deleted its local copy, and that
  closing its tab leaves no `chronolog-*` database and no page key behind.
  With two tabs open (one entered through an invite link, one through the
  page link), confirm both close, and that a reload shows the removal page
  with no page errors.
- Let the page sign-in expire and reload: the saved release opens, local Save
  still works, and the "Sign in to sync" notice appears without a reload loop.

Use the [peer checks](../run-a-peer-application/checks/README.md) to qualify the
native operation-set path. Execute the first-app browser gates from the same
service composition for actual enrollment, offline reload and transport behavior.

A reconnect can change a transaction that succeeded offline. Test by inserting an earlier signed operation into a materialized history and checking the new outcome. Chronolog’s standalone SQLite reservation example exercises this over Iroh.

## Verified cross-log sharing

Observation and key-exposure context accompanies replay continuations. Imported state remains a candidate until original signed facts and required evidence independently reproduce it. Missing bytes require bounded transfer; a `requires-inputs` result instead requires a replacement certificate with the named original facts in its input cut. Keep permissions and authoring based on the verified view while completing that work. See [share verified information](../share-verified-information/COOKBOOK.md).

A sequence-proved records-topic snapshot verifies only the named records profile. It does not certify a general QuickJS/SQLite state or the execution receipts, control state and partition context required to resume authoring. See [programmable sequence proofs](../share-verified-information/COOKBOOK.md#programmable-sequence-proofs).

Exact-recipient private invitations can prepare a receive permit under the pinned authority policy and ML-KEM key capsule before the recipient arrives. With the target public/control history and evidence retained, the invited Worker can self-admit and persist its own normal group boxes while every other participant is offline. A pending receive permit alone grants no member or write capability; a capsule for an older rotated epoch cannot provide fresh keys.

Home browser bootstrap also retains the exact signed initialization envelope and initial authority-endorsement operation ID across uncertain replies. The host prepares assets without generating a founding controller or epoch key. After owner-created genesis, normal signed startup publication and local durable authoring use the existing browser-first flow. Organization controller thresholds are explicit; a pending proposal does not become authority merely because the application booted successfully.

For offline device replacement, enroll Home recovery, then link the desired page groups. On the new browser, recover Home first and open the linked page. A single-approval Personal Home restores management authority along with the group keys.

When a new account chooses a Personal Home from an agent link, allow its owner browser to finish setup before testing the target. Refresh during recovery selection and verify that completion opens the original Tendril. The private reducer seed is retained locally until installation finishes.

The first browser retains its private reducer initialization intent across a lost host reply and cached reopen. Setup succeeds only after reducer installation and requested seals materialize as accepted; a rejected seal leaves setup retryable.


Diagnostic coverage includes the shipped browser/native helpers and structured
error-code assignments, not just runtime exception constructors. A rejected
unqualified authority proof has a specific next action and never recommends an
automatic switch to disclosed replay. Ask for replay only when its source permits
that disclosure. Keep error identity separate from user-facing copy so wording
changes cannot hide which authorization check rejected a request.

For a changed local result, retain the signed operation ID and inspect it again
after reconnecting. Chronolog’s standalone seat example records the successful
operation ID in the SQL row and can recover both receipts after a process restart.
This lets a UI explain a conflict using the application’s own data.
