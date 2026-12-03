---
id: boot-and-reconnect-private-pages
title: "Open a private page quickly and reconnect without losing work"
summary: "Use one-request genesis bootstrap, timestamped enrollment, per-tab Workers, one sync-v3 fact path and checked snapshots while preserving offline authoring."
group: Keep work dependable
tags: ["offline", "admission", "encryption", "peers", "sync", "snapshots", "performance"]
choices: ["Retained profile or fresh enrollment", "Direct peer sync or the host sync-v3 path", "Full replay or a checked snapshot bootstrap", "Padded envelopes or exact payload lengths"]
capabilities: ["Chronolog application session", "Tendriller participation controller"]
evidence: explained
sources: ["tendriller:docs/SESSION_BOOTSTRAP.md", "tendriller:docs/LOCAL_FIRST.md", "tendriller:docs/PERFORMANCE_PLAN.md", "tendriller:docs/PROTOCOL.md", "tendriller:docs/design/ADMIN_CHECKPOINTS.md", "tendriller:docs/tutorial/shared/helpers/browser-bootstrap.mjs", "tendriller:session/checkpoint-writer.mjs", "tendriller:session/participation.mjs", "tendriller:session/participation.d.mts", "tendriller:session/readiness.mjs", "tendriller:session/host-sync.mjs", "tendriller:contract/transport-diagnostics.d.mts", "tendriller:runtime/src/transport.ts", "tendriller:server/src/app-snapshot.ts", "tendriller:server/src/mailbox.ts", "chronolog:docs/CRDT_CONTRACT.md", "chronolog:docs/PERFORMANCE.md", "chronolog:packages/peer-session/src/fact-store.ts", "chronolog:packages/records/src/bytes-store.ts", "chronolog:packages/materializer/src/materialized-cache.ts", "chronolog:packages/peer-session/src/http-sync.ts", "chronolog:packages/peer-session/src/browser-tab-owner.ts", "chronolog:packages/peer-session/src/session-types.ts", "chronolog:docs/SHARING.md"]
related: ["join-across-devices", "work-offline-and-reconnect", "encrypt-rows-and-scale-group-keys", "run-a-peer-application"]
---

# Open a private page quickly and reconnect without losing work

A signed-in owner opens a page on a new phone. The phone needs the log's genesis,
the public control records and an admitted reader's lockbox. The owner's
existing laptop can open its retained store and keep editing while the phone
waits. Once enrolled, the phone has the same offline path.

## Use the starter's bootstrap and admission controller

1. Keep the page selection, Chronolog log ID and device signing key distinct.
2. On a cold open, use `application?bootstrap=1` to fetch genesis, public CAS,
   control operations and checkpoint evidence in one request. Preserve the
   returned control revision with the bundle. Keep the exact locally retained
   genesis and key material when an initialization reply is lost.
3. A new browser sends one timestamped, nonce-bound enrollment proof
   (`issuedAt` + single-use `nonce`) with its ML-DSA-65 signing key and one X-Wing
   `wrapKey`, bound to the page's selection id. There is no other
   proof form. It needs no control state, so the starter sends it at boot,
   beside the bootstrap request, and only on a first visit. The host signs a
   `chronolog/host-attestation/v2` attestation bound to this log and an expiry.
   Any online member (or the agent program) admits the device with exactly the
   grant the page's signed policy names for it, and seals the default group's
   current and retained epochs to it in one signed operation. The host pushes
   that operation over the waiting device's discovery socket (an `admitted`
   frame), so the device needs no control round trip. Outside paranoid mode, the
   device can prefetch the sealed snapshot and, on the owner's account, the newer
   mailbox envelopes, all still ciphertext. Paranoid mode, an unknown account or a
   used-up invite waits for an administrator instead.
4. Open admitted browsers from their retained stores before starting remote
   discovery. Keep drafts scoped to the individual view.

The selected service's first-app kit supplies this lifecycle. Keep a visible
waiting-for-approval or waiting-for-keys status for a new device. A returning
device can show its current local projection and author new work during an outage.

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

## Keep one fact path to the host

After bootstrap, each session holds one HTTP sync-v3 link to the host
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

## Start from a checked snapshot

A fresh device can adopt an encrypted materialized snapshot instead of
replaying the whole log. The bundle's plaintext header states what it covers:
state and history roots, partition roots, the covered signed operation ids and
envelope digests, and the replay derivation and admission
evidence that attest it. The current v6 bundle binds the exact materialized cache,
including explicit execution-state roots and their CAS dependencies,
to the derivation output; branch origins remain genesis provenance, not operation
bodies. The replica evaluates embedded proof against its own admission policy.
New Tendriller pages using the standard presets explicitly choose
`snapshotTrust: 'administrators'` unless configured otherwise; paranoid pages use
`'none'`. A custom admission keeps its own policy, and Chronolog treats an absent
`snapshotTrust` field as `'verify'`. With the verification policy there are two
outcomes:

- **Verified:** its last evidence record is a checkpoint that the log's
  `$admission` policy verifies, and the checkpoint's roots and inclusion set
  match the header. The state is adopted as an attested frontier.
- **Provisional:** anything else, under `$admission.snapshotTrust: 'verify'`.
  An unverified bundle whose sealer does not qualify for administrator trust
  is provisional under `'administrators'` too. The state is shown as a first
  paint (`session.snapshotProvisional`)
  but never re-exported, and replay of the covered ops settles it
  (`settleProvisionalSnapshot()`): matching roots establish the local state, a mismatch
  discards it (`status.snapshotRejections`), re-derives from signed ops and
  never adopts it again. Tendriller shows a security notice in Devices and
  access ("A snapshot from <member> did not match the page's history and was
  discarded"). Chronolog stores a provisionally adopted bundle on the device and
  re-adopts it when the session opens again, so a reload before replay settles
  it shows the snapshot's state again, not just the newer operations.
  Checking the displayed state does not verify every remote derivation field;
  the session compiles fresh local provenance from the signed facts before
  using that computation as a verified base.

`session.status.snapshot` reports which case applies: `'provisional'` while
replay is pending, `'trusted'` for an administrator's bundle used without
replay, and absent for own or verified state. The starter's `syncState(status)`
shows "Syncing…" only for `'provisional'`.

`snapshotTrust: 'administrators'` serves a bundle an administrator sealed
immediately (`session.snapshotTrusted`). Once every covered signed operation is
held, including operations in cold journal packs, an application snapshot is
audited in the background. The replayed kernel becomes the main one, restoring
covered events as well as state (`revision().eventsFrom` becomes `0`).
`auditSnapshot()` waits for a running application audit and audits trusted control
snapshots on demand.
Host sync fetches the history a bundle covers only for a provisional bundle's
verifying replay or an audit (the network owner backfills before it calls
`auditSnapshot()`), so under `administrators` a cold device downloads only what
is newer than the bundle.
It trusts administrators not to forge state, including content attributed to
others: keep it for single-owner pages, or choose `verify` when other
administrators should not have that authority. The host serves an administrator
checkpoint only while its sealer is still an administrator. This trust stays
conditional on the device too. The device
retains the original signed bundle and checks the sealer's current authority and
the policy again on reload; it cannot turn that bundle into independent proof by
sealing a local copy. App/control snapshot exports and snapshot deltas return
`null` while they depend on administrator-trusted state. Admission checkpoint
signing fails with `CHECKPOINT_BASE_AUDIT_REQUIRED` until a successful audit;
receiving the covered facts starts the application audit but does not by itself
clear the trust dependency.
`snapshotTrust: 'none'` never adopts another device's bundle, and the host neither
stores nor serves those snapshots. Set the policy with
`npm run init -- <slug> --snapshot-trust` or `tendril page snapshot-trust`.

The bundle's seal identifies who sealed it and detects tampering; it does not
make the bundle trusted, and neither do membership signatures (except an
administrator's under `snapshotTrust: 'administrators'`). An independently
verified local cache uses the same bundle format sealed by the device's own key;
pending or administrator-trusted state keeps its original bundle instead.
Snapshots are not exported
while non-default key groups are bound. A device waiting for its key prefetches
the snapshot and holds back the mailbox until the snapshot is adopted. Label a
provisional first paint as such. A replay checkpoint can be computed under open
history without closing author time; it does not acquire trusted admission evidence
merely by existing. Public admission checkpoints on private logs cover public
control operations only. Full private replay histories and outputs stay private.

Local suffix folding bounds repeated reducer work in a long-lived session without
changing the state commitment or history-admission policy: old outcomes move into
paged CAS archives, folded private envelopes compact into immutable journal packs
so warm opens do not list one store key per historical op, and execution-state
buckets load lazily on demand (zero execution-state CAS reads on warm open).
Original signed facts and replay-resource pins remain retained locally so deeper
rewinds, audits, and full-history exports still work cleanly across reloads and
concurrent tabs.

For a page fork, preserve immutable branch bootstrap and its required CAS along
with genesis. Every branch starts from a pinned state derivation and an
unrestricted origin rewrite. Permission for parent updates is separate; every
incoming operation uses branch rules. Fresh destination envelope
keys and preserved source scopes for sealed rows serve different purposes. Follow
[the fork workflow](../remix-and-snapshot-apps/COOKBOOK.md) rather than treating a
branch as a renamed local snapshot.

When a browser fork handoff already has a received package or a pending exact
genesis, a reload must resume that intent with the same target signer, private
CAS and keys. Compare an already hosted genesis before adopting or overwriting
local state. A lost successful initialization reply is a retry of the same fork;
a different hosted genesis is a conflict, not a reason to silently replace it.

## Let the participation controller keep the host checkpoint current

The starter uses `session/checkpoint-writer.mjs` after a completed host sync,
scheduling its backoff tasks through the session's `sync-scheduler`. On an
`administrators` page an administrator may write the checkpoint; under `verify`
an eligible writer may do so; under `none` or paranoid mode no checkpoint is
written. The writer defers export until both application and public control
state are settled and backed by this device's own replay (neither `provisional`
nor unaudited `trusted`). An unchanged page starts no periodic uploads, and
storing a host checkpoint does not push another mailbox round. Keep this
controller in the network-leading browser tab or native participant rather than
adding a writer to every page view.

The host endpoint in `server/src/app-snapshot.ts` checks the current policy,
sealer, epoch and exact known operation/envelope coverage before storing a
replacement. An encrypted bundle alone does not authorize deletion of private
mailbox facts: compaction needs matching verified admission evidence.

## Open from the device, whatever the network does

After the first visit the service worker opens the saved release and the
retained profile opens its session from local genesis, so a weak network never
blocks launch. Pass `storage: liveViewStorage(profileId)` (the starter's
`persisted-view.mjs`) with `persistKey` to `createLiveView` so the last snapshot
is kept in the profile's IndexedDB and painted, marked stale, before the Worker
opens. Pass the session through `adoptedSnapshotReads(session)` (same module):
while `status.snapshot` is set it reads with `readView({ settled: false })`, so
the adopted state renders without waiting for the newer envelopes to fold. The
page runtime starts the page Worker during document boot; `openBrowserOwner`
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
revision. Each is `replayed`, `provisional` or `trusted`: a settlement, rejection
or trust change can alter current permissions without changing the state digest.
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

Every private log already requires X-Wing key distribution, including when
`minSuite` is omitted. For sensitive metadata, additionally configure padding
(`paddingBucketBytes`) and `hideEnvelopeAuthor` on the default key group. The signed inner operation still names its author. The
mailbox checks the epoch's `mailboxTag` and still sees the upload account or
agent, timing, group id, epoch and padding bucket. Put confidential topics in
their own [key group](../encrypt-rows-and-scale-group-keys/COOKBOOK.md).

## Measure boot honestly

`tendril.perf()` returns the local boot timeline (`tendril:*` marks and spans
for the runtime, owner, session Worker, admission and participation steps).
Record it for cold open, warm reload and a waiting device rather than guessing
which phase is slow. It makes no network request.

## Verify the actual failure paths

- Capture the cold bootstrap and enrollment requests. Confirm one request for
  each stage and check that an admitted device can reload with the host offline.
- Open two same-profile tabs. Keep editing in both, reload one, then close the
  network leader and confirm the other tab takes over sync and catches up.
  Each reloaded tab, follower or leader, must reach `history: current`.
- Force a `429 sync_busy` and a refused fact; confirm the link backs off, the
  UI shows the permanent refusal (`status.extensions.hostRefused`) and the page
  still reaches `history: current`.
- With `snapshotTrust: 'verify'`, bootstrap a fresh device from an unattested
  snapshot and confirm it is labelled
  provisional until replay settles it. Reload before it settles and confirm
  the view shows the snapshot's records again, never only the newer ones.
- Under `administrators`, reload trusted state and confirm the original sealer
  and policy are rechecked. Snapshot export and checkpoint signing must remain
  blocked until audit succeeds. Revoke that sealer or change the policy before
  reopening; the old trust must not survive through a locally sealed copy.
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

## Verified cross-log sharing

Observation and key-exposure context is included in state/control snapshots and checked independently on import. A sharing-dependent frontier needs its signed history for later correction. If evidence reaches an older history-free frontier, the session reports OBSERVATION_REPLAY_HISTORY_UNAVAILABLE, blocks effective rights and authoring, and persists the barrier until ordinary sync restores the named history dependencies. See [share verified information](../share-verified-information/COOKBOOK.md).
