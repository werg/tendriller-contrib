---
id: "choose-data-model"
title: "Choose the right home for application data"
summary: "Match authority, ordering, lifetime, and privacy to each kind of information instead of putting everything in shared state."
group: "Keep work dependable"
tags: ["data-model", "authority", "retention", "space", "multi-owner", "defineApplicationSpace"]
choices: ["Current value versus ordered history", "Authority, privacy, and record lifetime", "View checkpoints versus handled-agent-work checkpoints", "One log with reducer topics versus a multi-owner ApplicationSpace"]
capabilities: []
evidence: "explained"
related: ["recover-outdated-work", "collect-private-responses", "reconcile-concurrent-edits", "export-and-restore-work", "run-a-peer-application", "guard-crdt-assumptions", "encrypt-rows-and-scale-group-keys"]
sources: ["chronolog:docs/CRDT_CONTRACT.md", "tendriller:docs/BROWSER_API.md", "tendriller:docs/PROTOCOL.md", "chronolog:docs/SHARING.md", "chronolog:docs/ARCHITECTURE.md", "chronolog:examples/seat-log.mjs", "chronolog:packages/peer-session/src/space-definition.ts", "chronolog:packages/peer-session/src/space.ts"]
---

# Choose the right home for application data

Start with authority, lifetime, ordering, privacy and recovery. A draft, a live cursor, an accepted task claim, immutable evidence and signed page code have different meanings even when all can be represented as JSON. Use the same application/session contract for durable meaning and choose explicit facets and capabilities for the different exchanges.

## Work backward from the person's journey

For an inspection, distinguish the editable local note, the exact submitted snapshot, a retained photograph, the applied observation, an agent's interpretation and a reviewed decision. A global “Saved” badge hides which of those facts actually exists. Ask who can read each item, which version a decision reviewed, what must survive interruption, and whether explicit recovery may abandon it.

Keep display choices such as filters and expanded panels separate from shared domain state. A shared selection should be intentional; another person's chart zoom should not rewrite a task decision. Give records stable IDs independent of labels, row position and current filters.

## Match the facet to the guarantee

| Information | Mechanism | Boundary |
| --- | --- | --- |
| Unsubmitted draft | Page-owned state with an explicit local persistence policy. | Storage failure and shared-device privacy remain visible. |
| Typing, cursor or replaceable live reading | Session live signals with bounded expiry. | No durable replay, history or completion guarantee. |
| Commands, conversation and retained events | One application definition and owned session journal. | Applied outcomes belong to selected recoverable history. |
| Relational guards, FTS5 and vector search | `chronolog-db` (`chronolog/sql` Merkle-paged SQLite-CAS + `chronolog/rls` write triggers) pinned in `$reducers`. | Deterministic, fuel-metered replay across browser, Node 22.15+ and hosted MCP. |
| Immutable application bytes | Unified lazy `session.content` (`put`/`get` with `public` or encrypted `private` visibility and optional dedup). | A reference in JSON/SQL does not itself retain another usable copy; peers pull chunks on demand. |
| Membership, governance, seals, and keys | Public `$*` control topics (`$admission`, `$seals`, `$keys`, `$reducers`, `$publications`, `$mounts`, `$builders`, `$branches`) replayed by the blind host. | Choose `attestedAdmission`, `openAdmission`, `multisigAdmission`, or custom `createAdmission` a-la-carte; lock rules irreversibly with `$seals`. |
| Confidential topics, rows or subgroups | Key groups: an envelope group bound to topics (`session.groups.create({ topics })`), private group row boxes (`chronolog/groups` `privateGroups`), or `session.sealFor()`. | The kernel scopes each group's topics to its key holders; private groups stay inside the encrypted partition. Enforce row boxes at write time with `chronolog/rls` (`groupBoxPolicy`, `sealRecipientsPolicy`). |
| Authored page code | Signed `$publications` control-topic release with exact SHA-256 file hashes. | Independent from application data; pruned host R2 cache versions remain P2P-recoverable by hash. |
| Irreversible external action | An explicit protected checkpoint or durable action capability. | Ordinary applied/shared outcomes cannot authorize irreversible replay. |
| Partition-scoped consensus inside one log | `consensus: { scope: { kind: 'topics', topics: [...] } }` (public log) or `{ scope: { kind: 'group', group } }` (private log), at genesis or post-genesis via `session.admission.activateConsensus()`. | Keep collaborative topics (`notes`, `chat`) open and eventually consistent while one or more disjoint committees settle sensitive partitions (`ledger`, `effects`) with kernel-enforced read/write isolation. |
| Multiple independent owners over shared storage | `defineApplicationSpace` / `ApplicationSpace` (`@chronolog/peer-session/space`) with a sovereign on-log directory (`SPACE_DIRECTORY_SOURCE`). | Each owner keeps its own log, authority, keys, private CAS grants, requests and execution over shared storage. |

Event-only applications avoid an unnecessary SQL engine. SQL adds transactional guards and relational projections without adding another command API, retry queue or backend selection. Browser and native transports own different storage and networking resources; they expose the same commands, queries, events and operation inspection. The host is a participant with narrower rules, not a second hosted data implementation.

Structured CAS objects encode their bytes canonically and declare child hashes
in `CasNode.links`; links are explicit dependencies, not references inferred from
arbitrary JSON strings. Execution state (`chronolog-exec/v4`) and exact replay
history (`chronolog-history/v4`) use deterministic 256-bucket maps and share
unchanged buckets. Guards load the requested execution bucket lazily, while
`chronolog-db` remains the choice for indexed relational queries. Storage sharing
does not grant read or write authority.

Keep a page fork distinct from an application blueprint. Every fork derives
state from one exact source history and commits an unrestricted origin rewrite.
Its destination target policy selects which foreign operations can enter;
incoming operations always use branch rules, independently of importer roles.
An origin template can select new reducers and controls while copying only named
source topics. See
[Remix or fork](../remix-and-snapshot-apps/COOKBOOK.md).

## Declare the transaction in the definition

Use a coherent `session.query` or captured read view for review. Retain its application revision and any domain versions or values that influenced the decision. Submit a stable operation ID that assumes the last write of each topic the decision read (on a page log, `assumes: [{ topic, lastOpId }]` with `lastOpId` from the view's `topicLastOpId(topic)`; the write is refused whole with `ASSUMPTION_FAILED:<topic>` once that topic moved) or carries SQL `preconditions` (`based_on_row`, `row_matches`) for the application ordering prerequisite. To draft SQL changes for review, open a branch (`session.forkSql(topic)`): its `toProposal()` gives the statements, the row diff and the row guards, and `merge()` applies exactly the branch's state while the topic has not moved. The definition must still check the authenticated author, domain predicates and allowed transition inside actual execution.

Under the standard chronological interpretation, this is guarded optimistic concurrency. A write names the row state it was based on. If a late earlier operation changed that row, replay rejects the write, or self-heals it when the precondition still holds, at its signed position. Nothing is locked while the person reviews. A successful conflict handler commits an accepted alternative with `conflictRecorded: true` and a row in the `chronolog/sql` conflicts table; present that alternative for explicit review.

SQL write predicates and preconditions can read the operation context deterministically on every replica:

| Function or table | Returns |
| --- | --- |
| `actor()`, `op_id()`, `op_time()` | The signing key, stable `opId` and signed author time of the executing operation |
| `chronolog_can('writer')`, `chronolog_can('scope:review')` | Whether the actor holds that `$admission` capability in the interpreted authorization context. A page log answers only `reader`, `member`, `writer`, `publisher`, `administrator` and `agent`; `guardian` and `scope:<name>` fail as `capability:unknown` |
| `chronolog_topic(name)`, `chronolog_topic_last_op(name)`, `chronolog_topic_query(name, input)` | Another visible component's state, last committed operation ID or pure query result |
| `chronolog_op(opId)`, `chronolog_author_last_op(author)` | A committed outcome receipt or author-head register from explicit execution state |
| `chronolog_tx`, `chronolog_topics` (read-only), `chronolog_history` (local top-level queries only) | The executing operation, the topic list, and separate history diagnostics |

These reads see only `$*` topics and the executing operation's own key group. They never depend on arrival order. `random()` is disabled and `datetime('now')` is pinned to `op_time()`.

Receipt and revision lookups fetch only the selected path in their shared-CAS
state. They do not fetch signed history or let nested queries inspect an event
stream. Missing state suspends execution instead of becoming an absent receipt.
Keep any feed, audit trail or revision record needed by the application in its
domain state so selected topics remain useful after a fork.

A field-value guard permits unrelated edits and may permit change-and-change-back. A record version can reject every relevant intervening mutation if the definition advances it consistently. Choose the domain policy deliberately. The [editing guide](../reconcile-concurrent-edits/COOKBOOK.md) and [guarded SQL definition](../run-a-peer-application/snippets/peer-task-board.mjs) show that common boundary.

A command can assert prerequisites, change SQL and emit its domain event atomically. An event-only definition can make its chosen deterministic transition through the same command contract. Independent commands, membership changes, content retention and external effects are not automatically one transaction. Model an explicit intermediate state and recovery when a decision crosses those boundaries.

## Make saving and recovery legible

Distinguish a local draft, a stored signed intent, a revisable materialized accepted/rejected result, peer retention and a separately completed effect. Inspect original operations after reopening. Exact retry preserves the signed attempt; a new decision needs new reviewed input. Do not build another mutation outbox merely to display pending work.

Merge authenticated operation sets and derive one coherent snapshot. Late earlier operations can change current results, events and schema. Keep signed `opId` identities and original intent inspectable while rederiving views. Stored, materialized and retained do not imply finality; history admission that closes author time is a separate explicit `$admission.schedule` policy with visible original intent. Preview a consequential write with `session.simulate()`, which runs the same authorization, reducer, RLS, `$seals` and `verify()` pipeline without signing or storing anything.

New typing remains a different draft. A delayed result updates its original submitted snapshot and cannot clear newer work. A view replacement should preserve useful focus, selection and explanatory context while removing claims that no longer hold at the current materialized revision.

## Keep privacy in the reader boundary

All readers of a topic in the default key group can obtain its replicated plaintext. Query filters and hidden panels are not private collections. Choose a real cryptographic boundary:
1. **A separate private log (`privateLog: true`):** Independent membership and keys when audience and metadata isolation must be complete.
2. **An envelope key group:** Bind sensitive topics to their own group when you create them (`session.groups.create({ members, topics })`). The kernel scopes writes and reads to that group, and `$keys` names only an opaque group id.
3. **Row or field encryption inside one log:** Seal values to a private group (`session.groups.seal(groupId, value, { registry })`) or to named recipients (`session.sealFor()`), and enforce the shape at write time with `chronolog/rls` (`groupBoxPolicy`, `sealRecipientsPolicy`). See [Encrypt topics and rows with key groups](../encrypt-rows-and-scale-group-keys/COOKBOOK.md) and [private responses](../collect-private-responses/COOKBOOK.md).

Verified authorship, permission to submit, history-admission signing, publication authority, page ownership and external-tool credentials are separate roles. A payload field called `owner` cannot grant authority. Preserve verified requester provenance through agent work and recheck required rights at the actual action boundary. Revocation limits future authorized access; it cannot erase plaintext already obtained.

## Preserve content and cursor identity

An annotation or proposal should name the immutable bytes it reviewed. A mutable domain document reference can advance only through its guarded command. Page code has its own signed publication head. Neither a display URL nor a copied content ID supplies permanent retention or new read authority.

An event cursor, a materialized view checkpoint, an agent's handled position and retained replication coverage answer different questions. Keep them with their actual owner and generation. Persist a derived view with its matching cursor and coverage, or rebuild it; restoring a cursor without its model silently skips data. A live signal has no replay position.

Bound records, retained bytes, pending work and diagnostic payloads. Show missing history or unavailable content honestly. Export only the authorized domain data and provenance the task needs; credentials and private device journals are not a portable application format.

## Verify through user outcomes

Race independent sessions on the same guarded record. Lose a reply and reopen the original operation. Reopen an older retained checkpoint and inspect consistent SQL, events and uncertain attempts. Interrupt content transfer and verify actual retained bytes. Remove reader authority and test direct access, not only rendering. Publish signed code without changing application state. Exercise optional capabilities independently and name their actual runtime and storage evidence.

## Verified cross-log sharing

For a limited result from another log, use a verified JSON-path or deterministic query projection rather than copying foreign rows as authoritative local state. Replay exports disclose their complete verification history. Authority and outbox queries execute through the same pinned programs and full replay as other application queries; message openings add a ciphertext inclusion check. The unified sequence ZK profile covers only its qualified authored-update and bounded-record programs. Consult the current sequence implementation report for qualified receipts and verifier environments. It is not an arbitrary SQL or QuickJS prover. See [share verified information](../share-verified-information/COOKBOOK.md).

The first programmable ZK snapshot profile uses bounded flat scalar records with puts/removes and exact sequence replay. It does not prove arbitrary SQLite or QuickJS execution; choose the source data model according to the proof profile you actually need. See [programmable sequence proofs](../share-verified-information/COOKBOOK.md#programmable-sequence-proofs).

State/SQL views can render provisional snapshot data while original history
verifies in the background. Covered historical events still need their originals.
Keep this data presentation separate from drafts, operation receipts and verified
permissions; [responsive boot](../boot-and-reconnect-private-pages/COOKBOOK.md#verify-snapshots-against-original-operations) describes the boundary.
