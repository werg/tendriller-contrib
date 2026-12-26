---
id: boot-and-reconnect-private-pages
title: "Open a private page quickly and reconnect without losing work"
summary: "Open a page's log from the device first, join with a host attestation or an invite, write locally and let an ordered outbox deliver, verify each signed fact and anchor statement, wait for keys without blocking, and handle removal and an expired sign-in."
group: "Access, privacy and governance"
tags: ["offline", "admission", "encryption", "sync", "keys", "performance"]
choices: ["Retained profile or fresh enrollment", "Attested join, invite or administrator approval", "Passkey, Home or invite keyring, or a member online, for keys", "Pushed change notices or timer sync"]
capabilities: ["Chronolog application session", "Tendriller page log"]
evidence: "explained"
sources: ["tendriller:tools/cli/lib/page-derivation.mjs", "tendriller:session/log-page.mjs", "tendriller:session/log-admission.mjs", "tendriller:session/log-groups.mjs", "tendriller:session/log-home-keyring.mjs", "tendriller:session/log-invite-keyring.mjs", "tendriller:session/page-session.mjs", "tendriller:session/browser.mjs", "tendriller:docs/tutorial/shared/helpers/page-worker.mjs", "tendriller:docs/tutorial/shared/helpers/persisted-view.mjs", "tendriller:docs/tutorial/shared/helpers/boot-fetch.mjs", "tendriller:runtime/src/device.ts", "tendriller:server/src/log-service.ts", "tendriller:server/src/self-host.ts", "tendriller:docs/design/HOME_KEYRING.md", "tendriller:docs/MEMBERSHIP.md", "tendriller:docs/MULTI_TAB.md", "chronolog:packages/peer-session/src/log-application.ts", "chronolog:packages/peer-session/src/log-session.ts", "chronolog:packages/peer-session/src/log-session-store.ts", "chronolog:packages/peer-session/src/log-service.ts", "tendriller:tools/cli/lib/proc-timers.mjs", "tendriller:server/src/notary-log.ts", "tendriller:server/src/log-r2-store.ts", "tendriller:server/src/do-quotas.ts", "chronolog:packages/peer-session/src/log-session-checkpoints.ts", "chronolog:packages/peer-session/src/log-anchors.ts", "chronolog:packages/peer-session/src/log-session-sync.ts"]
related: ["choose-page-governance", "encrypt-rows-and-scale-group-keys", "run-a-peer-application"]
---

# Open a private page quickly and reconnect without losing work

A signed-in owner opens a page on a new phone. The phone needs the page's log
genesis, the authority state that says who may do what, and the page keys sealed
to it. The owner's laptop already holds a retained store, so it opens from disk
and keeps editing while the phone waits. Once enrolled, the phone has the same
offline path.

Use `await session.caughtUp()` before checking an online result after reopening.
A sync can finish while a checkpoint is still installing. Public content GETs
can use the browser cache. A fresh request checks the mutable log tail.

A checkpoint can refer to data the device has yet to download. A query
through a captured read view can fetch those blocks as needed. Its answer
still belongs to the revision at which you opened the view. Release that
view before opening another one to see newer edits.

Each page is one Chronolog log. On Cloudflare, ordinary `/_tendril/log/<method>`
requests go to a stateless Worker. A conditional R2 manifest update commits log
entries, anchor statements, indexes and content together. The page Durable Object
relays ephemeral WebSocket signals; it is not the log store. A self-hosted
service (`tendril host`) runs the same Worker. Use `openLogPage` rather
than implementing sync against those routes yourself.

On reconnect, reuse the page’s signed tracking rule. A new `track` option only
takes effect at creation. A follower targeting a private domain needs its current
group epoch before it can apply releases.

On a warm reopen the device may retire expired invite keyrings in the background. Recheck membership after a concurrent withdrawal before starting another rotation.

## What opening a page does

1. **Ask the host which log the page is.** `GET _tendril/log/page` returns the
   log id, the caller's account and role, the page's `anchorKeyHex` and `finality`
   (`host` or `owners`: who signs its anchor statements) and any invite the link
   carries. A page with no log yet is created by its owner's
   first device, by an agent that may create it, or in an anonymous room by any
   visitor; anyone else gets `PAGE_LOG_MISSING`. Declared key groups are domains of the genesis and are
   fixed then: a log created without a group cannot gain it.
2. **Fetch and check the genesis.** The log id is the hash of the genesis, so
   the host cannot substitute another log.
3. **Boot from the host.** `bootFromHost` checks the genesis hash, pulls
   signed authority facts and opens this device’s lockboxes. For each readable
   domain it can start from an eligible checkpoint and pull the remaining entries
   in pages. The pull cursor is the opaque `next` the host returns (with
   `nextAnchors` for anchor statements): keep it as returned and never build one
   from a time, so entries that share a millisecond are not skipped.
4. **Join if the device is not a member yet.** A signed-in device asks
   `POST _tendril/log/attest` for a host attestation of its public key and
   calls `app.join`. A guest redeems an invite instead (`admission.redeem`);
   the invite token travels in the URL fragment, which browsers never send to
   the host. In paranoid mode the log is in approval admission mode and holds
   every account back (`approval_scope: 'every'`): an attestation admits nobody,
   the owner's own account included, the device shows
   `phase: 'waiting-approval'`, and an administrator approves it.
5. **Keep what was learned.** A successful open stores the host's page info and
   the genesis under `tendriller/log-page-opened`, so the next open works
   without the host.

Agent accounts (`agent:<id>`) and hosted MCP accounts (`mcp:<grant>`) join
through the same attestation path.

Template builds put the worker module graph in one download by default
(`compactWorker`). Desktop sets `"compactWorker": false` in `tendril.json`
instead, so its build records `runtimeGroups: 1` and groups dynamic imports
inside the pinned session and QuickJS packages: the worker downloads them
together and still initializes the code on demand. `"sharedRuntime": true`
goes further and shares one dependency graph between the worker and the page
(it cannot be combined with `compactPage`). Keep independent controls and local
apps in the first module.
Wait for a non-provisional view before enabling shared actions. Previous window
labels are navigation hints only. Check `workerModules` in
`tendriller-boot.json` when diagnosing a slow cold start. Keep topics that
must commit together in the same domain, including topics bound after the
first open. Existing bindings keep their original domain.

Desktop lists shared GUI windows before mounting their contents. An unopened
background tab can wait until it becomes visible. A spectator can also wait
for the first saved point before downloading the app. Keep mounted windows
alive when switching tabs so an unfinished edit survives. Seat-based simulations
need their controls even before the first save.

Heavy builtins stay off the boot. SQLite-CAS and the Linux machine load the
first time one of the page's programs needs them (the Worker's
`createBuiltinRuntime`); a page Worker passes no SQL engine. A page with
machines passes `derive: 'submitters'` to `servePageWorker` so each tab runs
and signs the commands it submits while taking other submitters' signed results
(and re-running unclaimed or disputed ones). A cold builtin or CAS fault is retryable; it is not a reducer rejection. An authenticated
reconnect does not promote a visitor’s scratchpad or sign any shared intent. See
[Private Sandbox and named forks](../fork-workspaces-and-processes/COOKBOOK.md). A log with SQL bindings can suggest a worker prefetch.
Pass `prefetch: false` to `servePageWorker` to load only on demand.
While a fold
waits on one (the page's state stops at that fact until it is ready), the
page shows "Preparing SQL…" or "Loading the Linux machine · 34 of 52 MB" at
the top. If the download failed, it shows "Try again" (`builtins.retry`). A
failed load refuses nothing, and the next sync tries it again.

### When to trust a first read

Render the retained local view immediately. On a direct
`LogApplicationSession`, await `app.caughtUp()` before using a missing
binding or an empty query to decide to initialize, migrate or overwrite
state. One `sync()` can return while the device is still catching up.
If offline, keep the decision pending. On reconnect, check access and
read again. Catching up does not give the device a missing group key or
make a transaction final.

## Verification stays on the device

The host is an untrusted store and relay. A pulled entry is a fact its author
signed, and the session checks that signature, the author's role at the fact's
place in authored order, and any envelope before folding it. The host cannot
alter, reorder or forge a fact. It can withhold one, so a pull that promises
more but supplies no advancing cursor is an incomplete read, not an empty log.

| Code | Meaning |
| --- | --- |
| `PULL_UNAUTHORIZED` | The principal may not read that domain. |

Finality is separate evidence. The log's settlement signers publish signed
votes listing the entries they hold, and the session verifies each against the
signer keys the genesis names: an entry is final once signers move `quietMs`
past its author time with it listed (see
[make results final](../make-results-final/COOKBOOK.md)). A fast
open trusts the fold of an owner or admin, not a snapshot signed by the host:
a checkpoint binds the domain's state root and the authority position it was
taken at, and the reader verifies the claim, the signer's role at that cut and
the referenced content. Without an acceptable checkpoint it replays the
available history; Paranoid pages require replay.

To verify the host's served platform code or a Lean-proved Verified Page with `tendril verify`, see
[Paranoid mode, "Only I hold the key", and Verified Pages](../choose-page-governance/COOKBOOK.md#paranoid-mode-only-i-hold-the-key-and-verified-pages).

## Write locally, deliver in order

A write is durable in the device store (`ls/<logId>/` in `LogSessionStore`) and
folded provisionally before any network call. `submit` resolves with the
operation. Its `finalized()` resolves only once the log's anchor statements list
the fact, which a normal write never waits for. While writes wait
to be sent, `session.status.pendingOperations` is above zero. That count
describes the outbox, not finality.
Retry the original operation id after an uncertain reply to avoid duplicates.

The outbox is flushed in order, in batches of at most 256 facts and about 2 MiB.
The store is written in order too, so what is on disk is always a prefix of what
the session knew, and `flush()` rejects after a failed write instead of
pretending it saved.

- **Retryable refusals stay queued:** `RATE_LIMITED`, `INGRESS_RATE_LIMITED`,
  `EPOCH_ROTATION_REQUIRED`, `EPOCH_EXPIRED` and `FACT_FROM_FUTURE`.
- **A permanent refusal leaves the outbox and this device's state,** so no write
  exists only on one device. Its outcome stays readable by fact id
  (`refusalOf(factId)`); show it from there.
- **Rewrap after a rotation.** When the service wants a newer epoch
  (`EPOCH_ROTATION_REQUIRED`, `minWriteEpoch`), the session opens that key,
  re-encrypts the same signed facts under it and resends them, keeping the
  original operation id, author time and signature. If the device has no key for
  that epoch, a still-authorized member waits (`AWAITING_GROUP_KEY`); a removed
  one loses the write (`MEMBER_REMOVED_NO_KEY`).
- **Author time** uses the service's clock skew, so a device with a wrong clock
  does not write into the future.

Read these from `session.status`: `phase`, `online`, `pendingOperations`,
`lastSyncAtMs`, `syncError`, `canAuthor` and `awaitingKeys`.

## Wait for keys without blocking

A device stops reading before a fact of a group whose key it does not hold yet.
`status.awaitingKeys` is then `true` and the page status reports
`keyState: 'missing-keys'`; the session retries on a backed-off timer rather than
failing. Keys arrive in one of five ways, none needing a particular device to be
online:

- **Central access** (`keyring:central`, on by default) is a key courier the host
  keeps so new devices receive keys immediately (turning it off per page or via
  **Only I hold the key** in Home keeps keys off the host).
- **A member online** seals the current epoch key to the new device's wrap key.
  Admitters seal every epoch they hold.
- **A passkey keyring** (`keyring:<scope>`) is a reader member whose keys derive
  from a passkey secret; a device that unlocks it adopts the keys sealed to it.
- **Home** keeps a keyring for each private page (`keyring:home`, stored via
  `_tendril/log/home-seal`) so a new device of the account opens the page
  through Home. See [Home as keyring](https://github.com/werg/tendriller/blob/HEAD/docs/design/HOME_KEYRING.md).
- **An invite keyring** (`keyring:invite:<id>`) derives from the token in the
  link, so the invitee's device adopts keys that were sealed to it beforehand.
  The keyring is retired when the invite is withdrawn, expires or is used up.

In paranoid mode, central access, Home, passkey and invite keyrings are removed
so new devices wait for an approved administrator (or use an owner-generated
recovery code); see
[Paranoid mode, "Only I hold the key", and Verified Pages](../choose-page-governance/COOKBOOK.md#paranoid-mode-only-i-hold-the-key-and-verified-pages).
Put confidential topics in their own
[key group](../encrypt-rows-and-scale-group-keys/COOKBOOK.md) and say who holds
it in `tendril.json` `groups`.

## Sync: pushed notices, with a timer behind them

A write can arrive before the log's anchors make it final. Show the local result and follow the signed operation with `finalized()` only where finality matters. Check the original ID again after an interruption. Repeated local inspections alone cannot advance the replica.

On services that support inline authority catch-up, an authority-write reply
can include the next verified authority entry and page of anchor statements.
Older replies and a changed cursor use a normal pull to catch up.

Without pushed notices a session syncs every 2 seconds while there is activity
and backs off toward 60 seconds when idle. When the page's `signals` WebSocket
(`chronolog-log-signals.v1`, which also carries the session's own signals) is up, the host pushes a `$log` change
notice and the session syncs on it instead. A session that is still waiting
(unsent writes, a missing key, a failed sync) keeps a timer that backs off
toward 60 seconds. A live listener lease in D1 lets the Worker notify the page’s
signal room after an R2 commit. Notices carry a change mark, not a fact or
an anchor statement; the session still pulls and verifies the entries. If a DO-backed
route returns `429 do_daily_quota_exceeded`, honor `Retry-After` rather than
reopening the socket in a loop. A failed signal stream does not lose log history.

### Recover an overdue process

In the [Wasm OS integration](https://github.com/werg/tendriller/blob/HEAD/docs/WASM_OS_INTEGRATION.md), the
host knows the earliest wake time registered by each managing
agent, even for a private page. Consider whether that timing reveals activity
you want to keep private. Automatic wakes are opt-in.

Test with a disconnected agent. Let a deadline pass, reconnect, and inspect the
settled checkpoint and the process state. The agent synchronizes and checks
whether the process still needs an input or timeout before signing a step.
Repeating the wake should leave the consumed step unchanged. Timer steps run
only for the exact `pageId:topic:pid` triples listed in `TENDRIL_PROC_TIMERS`.
The Desktop template's own agent program admits devices, brings the OS image
up to date and warms the shared Python kernel and program templates. It starts
no process driver, compute provider or build server, and each browser runs its
own operations.

## Open from the device, whatever the network does

After the first visit the service worker opens the saved release and the
retained profile opens its session from local state. If the page-info request
cannot reach the host (offline, DNS, reset, 502/503/504), `openLogPage` uses the
retained `{ page, genesis }` and returns `offline: true`; it syncs once the host
is back. A host refusal, such as a revoked sign-in or a missing page, is not
treated as offline.

- Pass `pictures: openPictures({ profileId, logId, account })` (from
  `@chronolog/peer-session/browser`) to `createLiveView` so the last picture of
  a view is kept in the profile's IndexedDB and painted, marked stale, before
  the Worker opens. It may include writes the service has not taken yet;
  snapshots over the picture limit are not kept.
- The page runtime starts the page Worker during document boot; `openBrowserOwner`
  takes it with `tendril.takeWorker(workerUrl)` and passes it as `worker` to
  `connectTabWorkerOwner`.
- A first open that fails for a transient reason (host unreachable, timeout, 429,
  5xx) retries by itself with jittered backoff from 1 s to 30 s and honours
  `Retry-After`; show the wait from `onRetry`. Permanent causes (sign-in,
  removal, missing page, local storage) reject at once. Load `configuration.json`
  with `loadPublicConfiguration()`, which retries 408, 429, 5xx, network
  errors and truncated JSON and fails on a 404 or another 4xx.
- Never request persistent storage at boot; the runtime asks on install or when
  writes cannot be delivered. See
  [local-first page loading](https://github.com/werg/tendriller/blob/HEAD/docs/LOCAL_FIRST.md).

On a first visit, a view with zero records must not claim the page is empty.
The page status adds `extensions.history`: `awaiting-admission` (not a member),
`catching-up` (member, online, no sync completed yet), `current` (a sync has
completed) or `unknown` (member, offline, no sync completed yet). Show "Joining, waiting for approval"
or "Syncing existing records" until `current` (`zeroRecordState` in
`persisted-view.mjs`) and keep Save available. `current` alone is not enough: a read
that began while the device was still catching up can finish after the status turns
`current`, and its empty value would then read as an empty page. Create the live view
over `currentSnapshotReads(session)`, call `reads.updateHistory(status.extensions.history)`
on every status change, call `reads.refresh(live)` when it becomes `current` (it
obtains a read begun after the transition, also for a page that is genuinely
empty), and pass `reads.historyFor(snapshot)` to `zeroRecordState`. A saved copy
and a provisional presentation never count as current. `connectedPeers` counts the
devices this session is linked to directly. The log service is not one of them:
`status.online` says whether the session syncs with it.

## Let tabs share one profile

`openBrowserOwner` gives each tab its own dedicated Worker and its own session
over the profile's shared IndexedDB store and device key. There is no network
leader: every tab syncs for itself and picks up what its siblings wrote from the
store (`syncFromStore`). An open tab is connected whatever the other tabs do,
every tab reaches `history: current` by its own sync, and each tab owns its views
and drafts. Use the starter's owner rather than adding a tab lock. See
[multi-tab](https://github.com/werg/tendriller/blob/HEAD/docs/MULTI_TAB.md).

## Link a new device

When the person adds a phone from a signed-in laptop, show the link as a QR code
with `tendril.qrSvg(url, { label })` and always show the link text beside it.
The phone still enrolls with its own keys; the QR code carries no secret.

## Removal and an expired sign-in

An expired sign-in is not lost access: the page keeps working locally under a
"Sign in to sync" notice and syncs after sign-in.

Only a confirmed on-log removal wipes the local copy. When this device's key is
revoked in the authority, the admission state becomes `phase: 'removed'` with
`selfRemoved: true`, the runtime wipes the profile's databases and keys, and a
tab opened later boots to the removal page without running any page code. One
tab's confirmation closes and wipes every tab of the page. From the moment the
wipe starts (`tendril.local.closed`), nothing in the document may write local
data: keep drafts in the starter's `openPageStorage()`, which then stops
writing, stop views from `tendril.local.onClose`, and look elements up with
`pageElement()` so a late handler does not throw once the removal page has
replaced the app. Removing a member rotates, in the same fact, every group the
removing device holds and may start; a group it cannot key stays stale until an
entitled administrator rotates it.

## Measure boot honestly

Measure navigation until the first view is ready, the expected records are shown
and authoring is enabled. A cached first paint alone is not readiness.
`tendril.perf()` returns the local boot timeline (runtime, owner, session Worker
and admission marks) without a network request; record it for a cold open, a warm
reload and a waiting device rather than guessing which phase is slow.

## Verify the actual failure paths

- Open a page cold, then reload it with the host unreachable. Confirm it opens
  from the retained `{ page, genesis }`, does not show `history: current`, and accepts a
  write that is delivered after reconnect.
- Queue several writes offline, reconnect and confirm their signed facts survive reconnect, that
  `pendingOperations` returns to `0`, and that a retried operation id never
  creates a duplicate.
- Rotate a group's key while a device is offline and has authored under the old
  epoch. After reconnect the write settles under the new epoch with its original
  operation id. Repeat after removing that device: the write is refused and
  `refusalOf` explains it.
- Join a new device with no member online. Confirm `awaitingKeys` is `true` until
  a keyring or a member seals the keys, and that the view never reads as empty.
- Join through an invite link, a passkey, an attestation and, in paranoid mode,
  an approval; confirm the admission state at each step.
- Alter a pulled entry's bytes or domain on a test host: the session refuses it.
  Page through two entries signed in the same millisecond and check neither id
  is missed. A write newer than the log's final cut must not report final; sync
  again once a signer's vote past its author time plus `quietMs`
  lists it.
- Open two same-profile tabs, edit in both, reload one and close the other;
  each reloaded tab reaches `history: current`.
- Revoke a device and rotate keys. Once the removal is confirmed, check that the
  removed browser deleted its local copy, that no `chronolog-*` database or page
  key remains, and that a reload shows the removal page with no page errors. With
  two tabs open (one through an invite link, one through the page link), confirm
  both close.
- Let the page sign-in expire and reload: the saved release opens, local Save
  still works, and "Sign in to sync" appears without a reload loop.

Use the [peer checks](../run-a-peer-application/checks/README.md) to qualify the
native operation-set path, and the first-app browser gates for real enrollment,
offline reload and removal.

A reconnect can change a result that looked settled offline: an earlier signed
operation may arrive and reorder history. Keep the signed operation id of a
changed local result and inspect it again after the sync, so the UI can explain a
conflict with the application's own data. A copy of a page is a new log; follow
[the copy workflow](../fork-workspaces-and-processes/COOKBOOK.md#remix-an-app-copy-readable-data-or-follow-and-merge) rather than treating
it as a renamed local snapshot.

## Run the checks

Compare a warm public content read with a cold read after reconnecting. The short in-memory cache for small immutable responses separates page links and encodings. Private responses must never be reused across readers.


## Fast defaults for agents

Start with Notes or Session for a trusted private team. Keep the existing membership and owner settings. Use normal attested admission, verified administrator checkpoints and the browser’s retained store. Publish the logged revision with `tendril source publish <slug> --ref main`. For an initialized private Notes or Session page, `tendril page publish <slug>` also selects encrypted publication automatically. Check the release reports `encrypted: true`. Custom Worker extensions need a compatibility check before choosing the generic encrypted shell.

Let the authorized publisher build once. For shared machines with mutually trusted writers, use `derive: 'submitters'` on the Worker and the native owner. An uncontested false claim can be accepted. For independent verification use `derive: 'execute'` and no native jet. Keep Paranoid pages on their existing policy. Test a new browser and a retained offline reopen.

## Identify the private bundle builder

Inspect `tendriller-build.json` inside the unlocked encrypted application files. The receipt names the build engine, its protocol, the source and the digest of each output. Private releases, paranoid or not, are built with the pinned Wasm compiler (`tendril-build.wasm`), not with native esbuild. Reopening the signed release does not require the viewer to repeat compilation. Keep the receipt and its private paths out of public configuration.
