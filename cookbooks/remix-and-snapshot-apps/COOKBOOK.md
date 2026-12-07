---
id: "remix-and-snapshot-apps"
title: "Remix application structure or fork a live page with reviewed merges"
summary: "Use one unified fork primitive (local provisional cut for offline simulate/forkSql vs. settled cut), choose O(1) inherited-epoch forks or disclosure-scoped clean-fork SQLite-CAS reconstruction with per-log quota retention, and merge with provenance, union, or Dolt-style 3-way SQL state merge."
group: "Keep work dependable"
tags: ["blueprint", "remix", "fork", "branches", "history-admission", "snapshots"]
choices: ["Copy application structure or authorized live state", "Independent fork or allow parent updates", "One reviewed operation or an atomic selected history"]
capabilities: []
evidence: "explained"
related: ["export-and-restore-work", "choose-page-governance", "encrypt-rows-and-scale-group-keys", "publish-coherent-updates", "make-results-final"]
sources: ["tendriller:docs/AUTHORITY_AND_PUBLICATIONS.md", "tendriller:docs/PAGE_FORKS.md", "tendriller:docs/tutorial/shared/helpers/forks-view.mjs", "tendriller:session/browser-forks.mjs", "tendriller:session/forks.mjs", "tendriller:session/private-publication.mjs", "tendriller:scripts/test/page-fork-private.test.mjs", "tendriller:docs/tools/CLI.md", "tendriller:docs/tutorial/shared/helpers/retained-feed.mjs", "tendriller:docs/tutorial/templates/notes/domain.mjs", "chronolog:docs/FORKS.md", "chronolog:packages/materializer/src/execution-state.ts", "chronolog:packages/records/src/cas-retention.ts", "chronolog:packages/records/src/cas.ts", "chronolog:packages/peer-session/src/snapshot.ts", "chronolog:packages/peer-session/src/admission.ts", "chronolog:packages/peer-session/src/session-forks.ts", "chronolog:docs/SHARING.md", "tendriller:docs/design/REDESIGN.md", "chronolog:packages/derivations/src/derivations.ts", "chronolog:packages/prolly/src/tree.ts"]
---

# Remix application structure or fork a live page with reviewed merges

A person may want the design of a useful page, a private copy of its current
work, or a place to develop a change that can later return to the original.
These are different operations. Name the choice before creating the destination
and show its owner, audience and source lineage when creation completes.

A copied publication keeps its authored favicon. Change that favicon in the new page's source when changing its identity: it supplies Home cards, page settings, and generated install icons. The creation/metadata `icon` is only a fallback and cannot override published artwork. For encrypted releases, expose only deliberate branding through `publication.publicBranding` and `publicAssets`.

## One unified fork primitive: base-cut mode, scope, lifetime, and following

Every fork-like capability (`session.simulate`, `session.forkSql`, ephemeral tryouts, persistent page forks, domain forks, and template instances) sits on one unified fork primitive parameterized by its **base-cut mode** plus three axes:

| Dimension | Choices |
| --- | --- |
| **Base-cut mode** | **`local` (possibly provisional):** captures current locally materialized state including unsynced offline writes without contacting a clock (`session.simulate`, `session.forkSql`, and no-contract logs), sharing Merkle state with explicit provisional stability. **`settled` (settled and verified cut):** required for persistent, ephemeral, or shared forks; genesis names the parent's settled cut and bootstrap derivation. |
| **Scope** | Whole log, one isolated domain (e.g., fork `ledger` to test a migration or fork `source` to stage an upgrade), or one topic. |
| **Lifetime** | In-memory (`simulate`), local (`forkSql`), ephemeral (a tryout that expires unless kept), or persistent. |
| **Following** | None (`closed`), all (`open`), or an import rule (e.g., following only an upstream template's code domain). |

Publication branches (`P~<branch>/` or `#~<branch>`) stay register views over one log's state, not separate logs.

## Choose privacy mode and per-log quota retention

Private forks distinguish two explicit privacy modes so a fork never silently leaks deleted secrets:

- **O(1) full-history fork (inherited epochs):** When the child is meant to carry prior history (such as cloning a private Git repository), creation is $O(1)$ because the child references the parent's Merkle state root and checkpoint claim directly instead of copying pages. The child's group keys wrap the parent epoch keys it starts from, letting child readers decrypt the shared historical ciphertext without re-encryption, while later parent rotations never reach the child.
- **Disclosure-scoped clean-fork SQLite-CAS reconstruction (`@chronolog/derivations`):** Simply re-encrypting raw SQLite-CAS pages does **not** erase deleted parent secrets, which can linger in SQLite freeblocks, unallocated page space, or FTS shadow tables. When a fork must share only permitted live state at the cut—excluding deleted rows, omitted topics, audit tables, or sibling topics that shared the parent's key—the clean-fork derivation (`reconstructCleanForkDb`) rebuilds the permitted live schema, rows, indexes, triggers, and FTS tables into a brand-new empty SQLite-CAS database, traverses only the child-permitted content closure, and encrypts that fresh closure under a new child epoch key (zero residual deleted bytes, scaling with live state rather than $O(1)$).

**Per-log quota retention:** Retention follows signed references per owning log, not parent lifetimes. A persistent fork's genesis carries its own retention facts for the parent root it starts from, charged to the **child's** owning account and storage quota. Stores reference-count per content root per owning log across all logs: deleting or expiring the parent removes only the parent's references without letting a child block parent deletion or pin storage on the parent's quota. A persistent fork becomes **durable** once one of its `store` principals confirms it holds the parent root's closure (ephemeral and in-memory forks skip this wait).

## Choose what is inherited

| Intent | Mechanism | Starting point and continued changes |
| --- | --- | --- |
| Reuse an application's design | Secret-free `PageBlueprint` or host Fork | Code, schema and public assets; no private rows or source operation history. |
| Work independently from reviewed current state | **Copy state** (`closed`) | State derived from an exact pinned source history, followed by the origin rewrite. Later source changes need explicit permission and import. |
| Develop alongside the parent | **Copy state and allow parent updates** (`open`) | The same fixed checkpoint state and unrestricted rewrite, with admission permitting explicitly delivered parent operations under the child's rules. |

A branch identity extends the root genesis hash with a Merkle chain of signed
origins. The origin may replace state, reducers, admission, keys and seals for
the new child. That freedom grants no authority in the parent. Every branch signs
its exact input-history root and required replay derivation. Allowing parent
updates is a separate admission choice; an authorized participant still delivers
each later update explicitly. The choice starts no background subscription.
Even a late earlier parent operation runs under child rules and cannot reconstruct
its origin from an evolving parent history.

## Reuse application structure without private state

A `PageBlueprint` (`@tendriller/core/blueprint`) and the host's **Fork**
(`POST /dashboard/t/:id/fork`, one `allocateFork` with every other fork entry
point) copy reducer bindings and public modules,
requested schema DDL and RLS rules, structural admission/seal templates, and
current public publication assets. New configuration names the destination.
Private rows, group keys, operation history, signing keys, invite links and
agent grants are outside that export. The remixer generates fresh identity and
key material locally.

## Fork live work deliberately

```sh
tendril page fork SOURCE NEW-SLUG --name "Navigation proposal"
# Allow explicitly delivered parent updates under the new page's rules:
tendril page fork SOURCE LIVE-PROPOSAL --follow-parent --announce
```

The CLI prepares the origin and private state on the admitted source device,
initializes new destination access and keys, copies source/template assets, then
builds and publishes. `--no-publish` leaves publication as a separate step. A
lost reply must resume the retained exact fork intent; changing it creates a
new origin. A source revision guard makes a review stale when the source has
changed before capture.

In the browser's **Forks and branches** panel, **Starting data** offers **Copy
current data** and **Start clean (keep app and source)**. **Parent changes**
selects an independent copy or explicitly delivered later changes; following
requires current data and disables the clean choice. The browser handoff has
the same retry rule: pending choices are displayed and locked. **Retry this
copy** preserves the request ID and original choices, including after reload.
A fresh request rejected before transfer for unsupported encrypted attachments
or hidden private following offers **Choose a different copy**. That explicit
action keeps the already allocated page and unlocks a new request; it never
deletes a page. An uncertain or restored request remains retry-only. After an
uncertain host reply, resume the
received package and exact saved genesis with the original target signer. A
different hosted genesis is a conflict to resolve before replacing local state,
even when the host already reports the destination as initialized.

Private state remains encrypted outside public genesis. Each destination
envelope group gets fresh key material. On modern private pages, selected
application bindings and seals stay in encrypted per-group registries;
public `$reducers` remains control-only. A clean fork retains these bindings
while resetting application data. Hidden private topics currently refuse open
following (`FORK_PRIVATE_FOLLOW_REQUIRES_TARGET_POLICY`), because their names
cannot be exposed in a public admission allowlist.

Readable current private UI releases travel inside the recipient-encrypted
package and are re-encrypted for the destination. Retained operation identities
and retention keys make a lost publication reply safe to retry. Explicit topic
subsets omit UI releases unless `copyPrivatePublications: true` is requested.
Bound source repositories transfer verified Git objects and refs, rebuild their
SQL source index as child operations and preserve Git SHAs. Future source updates
use the fork's Git remotes; source-index operations are excluded from the parent
follow allowlist. After `initializeForkKeys`, custom Tendriller transports call
`initializePageForkSource` and `initializePageForkPublications` before exporting
facts for host initialization. Handoffs have explicit size and object-count
bounds; larger source repositories use a separate Git export/import.

A sealed field or private-group row
retains its original cryptographic source scope; copying it does not grant its
key to every new reader. Inherited encrypted attachments likewise retain their
original application scope and recipient keys. Their reference IDs are manifest
CAS roots, so their ciphertext closure transfers without local cache metadata.
The same workspace identity retains its existing access. A fresh recipient's
declared encrypted resource graph or private content reference nested in selected
JSON state fails with `PAGE_FORK_RESOURCE_REKEY_REQUIRED`;
offer a clean fork or an explicit application migration that re-encrypts selected
objects and rewrites their references. Do not hand over source epoch keys to make
an otherwise unreadable attachment appear to work. The bounded resource scan
counts selected SQLite graph bytes toward its 8 MiB / 8192-object limit; references
inside opaque cells still require `forkResources`.

For a custom peer application, `session.fork()` returns genesis, CAS nodes and
private `groupEpochKeys`; its recipient plan is committed in the genesis's
ordinary `$keys.groups[group].members` policy. Open the child session and call
`initializeForkKeys`; the checkpoint is already its starting state. The default
group serves child readers, while other groups retain their source recipients
who remain child readers, plus a creator admitted by the child's origin. A
different-owner origin adds no implicit grant to the source signer. Use explicit
`groupRecipients` to choose a new private-group audience. `followOperations` transfers additional
original signatures when the child admits them. Keep keys and decrypted original
operations out of public page metadata. Creating the branch starts no automatic
subscription to the parent.

A destination origin can supply different admission, permissions and reducers,
while selected source topics provide the initial data:

```ts
const fork = await source.fork({
  origin: destination.genesisBytes,
  topics: ['notes'],
  casNodes: destination.casNodes,
  mode: 'closed',
})
```

Here `destination` is a prepared genesis/template. Its rules govern copied state
and every later operation. Source provenance still commits the exact checkpoint;
choosing a subset of topics does not pretend that the source had a different
history. Omit `mode` to preserve the template's own target policy or use a custom
admission module. Explicit open/closed presets require standard admission. Without
an explicit `topics` list, a fresh default origin copies source application topics;
a supplied origin copies only source topics it also binds.

Reducers use explicit state and the incoming operation. Their outcome and revision
guards read committed execution-state maps, not a hidden source history stream.
The default `execution: 'project'` keeps guard receipts only when all their touched
topics were copied unchanged; `execution: 'reset'` starts fresh guard context.
Both retain applicable source-prefix and applied-effect coverage. Row revisions,
audit rows and conflict records inside a selected database remain ordinary state.
A feed that must survive a fork belongs in that state too: the Session and Call
starters use the shared SQL-backed retained feed instead of rebuilding current
messages from event replay. Source audit provenance remains a separate exact
history commitment.

Provisioning includes selected state and its reachable code and data dependencies.
It does not transfer the source checkpoint's private audit graph, which can include
omitted or previously deleted data. Reproducing that source computation requires
access to its original private history. An explicitly public destination publishes
the selected data and dependencies; retained attachment ciphertext still requires
its original recipient key.

This boundary also holds when parent and child share one device profile. Private
CAS access is granted to the child's verified log identity only for the actual
canonical bytes imported into it. A source provenance hash, application alias,
retention root or link to an omitted node does not let the child's reducer or
peer export read that node. Transferring a parent pointer does not implicitly
grant its descendants. These local grants are separate from admission roles and
the cryptographic keys required to decrypt copied ciphertext.

For resources stored inside opaque data, pass explicit `resourceRoots` as canonical
`cas:sha256-…` references. A reference serialized into an SQL text cell is not a
link in the database page graph: query the selected current rows and declare the
attachment manifest roots they use. The fork then copies those exact CAS closures
without searching unrelated history. Active reducer imports are transferred;
an unused module on the origin's `unmetered` permission list stays permission
metadata and does not by itself cause its private code to be exported.

Source and destination logs may share the device's CAS namespace. Their durable
input ownership is independent of mutable caches, and a captured read view keeps
its exact topic and execution graphs alive across a live-kernel rewind. Release
views you create only after the read or copy is complete. Shared ownership does
not discover an attachment hidden in an SQL text cell: keep declaring the
selected `resourceRoots`. It also grants no reader permission and does not turn
local retention metadata into branch provenance. Use the
[shared-store collection and publication rules](../boot-and-reconnect-private-pages/COOKBOOK.md#keep-cas-safe-across-logs-and-tabs)
for custom graph producers so another page's maintenance cannot remove a graph
while its destination reference is being committed.

## Notify, select, include or close

`--announce` registers a notice in an enabled parent `$branches` registry.
A member may announce; the notice alone allows no import. Parent administrators
review the child's genesis and choose selected operation hashes or whole-branch
application inclusion. Control topics need explicitly named source permissions.

```sh
tendril --page TARGET forks enable --operation enable-branches
tendril --page TARGET forks select CHILD-LOG-HASH --operations HASH,HASH --operation approve-proposal
tendril page merge SOURCE TARGET --dry-run
tendril page merge SOURCE TARGET --operations HASH,HASH --operation merge-proposal
```

The dry run reviews the original signed application operations and simulates the
atomic inclusion against destination rules. Inspect schema and destination
assumptions too; original signatures prove authorship, not that the source and
destination reducers mean the same thing. Keep selected hashes and the reviewed
destination revision with the person's decision.

`forks include` allows application operations from that branch;
`forks close` stops subsequent registry grants. Status is evaluated at the
operation's canonical position. A raw source operation authored before approval
still sees the earlier policy. A reviewed destination import has a new destination
author/time while retaining the original signed bytes as provenance.

## Choose among three merge modes (including Dolt-style 3-way SQL state merge)

Destination rules pick how approved fork work returns to the parent:

1. **Provenance import (`cherryPick` / `mergeFork` / `includeHistory`):** The destination re-signs selected operations under a new destination author/time while retaining the original signed bytes as verifiable provenance. Authors are never impersonated.
2. **Union merge (`lineage` or `family` command targets):** Opt-in command facts may sign a wider target (`lineage` or `family`) instead of a single `log` (authority assertions remain strictly `log`-targeted to prevent cross-fork replay of grants, revocations, seals, or contracts). Merging admits the original signed command facts directly, preserving authors and author times under deterministic fold order whenever destination import rules and capabilities accept them.
3. **Dolt-style 3-way SQL state merge over prolly-indexed views:** For state-centric merges between fork and parent against their common ancestor cut, rows are diffed in $O(\Delta)$ over exported **prolly-indexed lookup tables/views** (`@chronolog/prolly`), applying non-conflicting row changes and surfacing primary-key or column conflicts explicitly to the application for review.

## Merge one exact history atomically

`cherryPick` imports one original operation. `mergeFork` and
`includeHistory({ historyRef, opIds })` import a selected history as one destination
operation in one partition. Every selected source passes target and importer
permission checks against the pre-inclusion state. Reducers, seals and semantic
checks then execute sequentially, with an aggregate accepted/rejected outcome.
A failed member rolls back the whole inclusion; every per-source receipt has the
same destination operation ID and outcome. Use a stable explicit operation ID
when a reply is uncertain.

A policy update inside the inclusion cannot authorize a previously disallowed
source in that same inclusion. Removing the importer inside an admitted control
change does not retroactively revoke its enclosing operation. The resulting
policy governs later operations. Split independent groups explicitly when a
proposal spans different private partitions.

`exportForkHistory({ opIds })` produces `{ historyRef, opIds, casNodes }` for an
exact selection and its resources, ready to transfer before `includeHistory`.
`previewForkMerge({ operations, opIds })` simulates the same atomic transaction
without committing it. Nested signed history containers also expand atomically;
every container and leaf still needs its own source permission.

`session.checkpoint()` compiles a verifiable replay derivation (`chronolog-drv/v2`)
over the exact signed history (`chronolog-history/v3`), sharing unchanged history
buckets across checkpoints and linking payload resources such as attachment and
nested-history roots so the closure is transferable and garbage-collectable.
Ordinary wire snapshots (`exportMaterializedSnapshot()` and `exportControlSnapshot()`)
stay O(state) and ship only state and execution descriptors (`derivation: null`,
no replay, no history); pass `{ includeDerivation: true }` or call
`session.checkpoint()` / `session.admission.createCheckpoint()` when you need
composable provenance or finality evidence. A checkpoint is a computation claim;
computed-state correctness still requires independent replay. Admission policy selects eligible operations.

Within a process, a client can create its next checkpoint or fork from a verified base and the
new signed suffix without downloading old signed operation bodies. The base
preserves complete application and execution state as well as the raw public policy
state needed to continue history admission, and extends the history root identically
to a full replay. Late operations or a policy change that alters the covered prefix
require full replay; missing earlier signatures produce an explicit rewind error
rather than silently changing provenance. When a session verifies only a remote
snapshot's application state, it rebuilds local provenance from signed facts before
using the computation as a new verified base.

A signature from an administrator never establishes a computed base. Checkpoints
and forks require independently verified ancestry, state and execution context.
Snapshot candidates may supply immediate non-paranoid UI data, with
`basis.state: 'provisional'`, while original facts verify in the background. They
never supply permissions, code selection, outgoing effects or new verified
checkpoints. Replay corrects the UI without deleting drafts or retained signed
edits. Paranoid mode stays on verified reads. See the [boot guide](../boot-and-reconnect-private-pages/COOKBOOK.md#verify-snapshots-against-original-operations).

## Keep history closure a separate choice

Open/closed **branch presets** choose initial source-admission rules.
`$admission.schedule` describes whether an author-time range can close. A branch
can use ordinary open history admission independently of its branch mode.
A replay checkpoint can exist without closing author time. Explain exclusion of
late delivered intent when scheduling a policy that does close history; on private
logs the shared admission checkpoint closes public control history only. See
[history admission](../make-results-final/COOKBOOK.md).

For a Notes fork that includes photo evidence, edit a caption and verify that the note still opens the original content reference. Deleting and undoing the note should restore both the reference and the revision at capture.
A fork has a new log identity. Connect it separately from an authorized Home browser using “Connect Home access”, and explicitly approve its device for the new target. Verify the target's receive bridge and native device authorization independently. The CLI `tendril home link <fork-slug>` requires an attachment holding Home's private access group; ordinary workspace agents are excluded. Copying a source page's bridge descriptor does not authorize the fork.


## Verify the intended boundary

1. Export a populated blueprint and inspect its absence of private rows, keys and
   operation history; instantiate it with distinct identity and key material.
2. Fork a private page closed, change the parent afterward, and confirm the child's
   initial derived state remains fixed until an explicit reviewed import.
3. Fork open with different destination rules. Deliver an earlier parent operation
   late and a later parent operation afterward; verify both use child rules and
   neither reconstructs or rewrites the fixed checkpoint origin.
4. Register a notice and confirm it grants no permission. Approve one source hash,
   then verify another hash remains denied until separately selected or included.
5. Include two changes where the second reducer rejects. Confirm neither takes
   effect and both source receipts name the same rejected destination operation.
6. Copy recipient-sealed and private-group rows into a fork. Confirm original
   recipients can still decrypt with source scope and unrelated new readers cannot.
7. Lose the page-creation or merge reply, retry the retained intent and operation
   ID, and confirm no duplicate page origin or duplicate imported effect.
8. Offer a forged administrator-signed snapshot without original history.
   Confirm no fork, checkpoint, verified read or exported state adopts its candidate
   computation. Non-paranoid UI data may render provisionally; confirm correction
   after original replay preserves drafts and signed edits.

These are verification scenarios for the adaptation, not claims of a browser run.

## Verified cross-log sharing

A foreign observation needs independently verified ancestry to genesis; an administrator-signed snapshot or branch rewrite does not prove its source state. Sharing-dependent snapshots carry verified evidence but currently require signed history before frontier adoption, so cold peers must complete ordinary history sync. Fact packing remains safe; original signed history remains recoverable for independent replay. See [share verified information](../share-verified-information/COOKBOOK.md).

A sequence-proved records snapshot is derived from original operations under a pinned empty genesis. It is not a native execution checkpoint and cannot replace branch ancestry or initialize a resumed kernel without its required execution state. See [programmable sequence proofs](../share-verified-information/COOKBOOK.md#programmable-sequence-proofs).

Private attachments stored on hosted pages have independent signed retention references. Keep the attachment ID with the content reference so that deleting a snapshot can release the correct mirror lease.
