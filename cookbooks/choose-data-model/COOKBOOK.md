---
id: "choose-data-model"
title: "Choose the right home for application data"
summary: "Match authority, ordering, lifetime, and privacy to each kind of information instead of putting everything in shared state."
group: "Data and state"
tags: ["data-model", "authority", "retention", "multi-owner"]
choices: ["Current value versus ordered history", "Authority, privacy, and record lifetime", "View checkpoints versus handled-agent-work checkpoints", "One log with reducer topics versus separate logs for independent owners"]
capabilities: []
evidence: "explained"
related: ["export-and-restore-work", "run-a-peer-application", "encrypt-rows-and-scale-group-keys"]
sources: ["chronolog:docs/CRDT_CONTRACT.md", "tendriller:docs/BROWSER_API.md", "tendriller:docs/PROTOCOL.md", "chronolog:docs/ARCHITECTURE.md", "chronolog:examples/seat-log.ts", "chronolog:docs/SHOWN.md", "chronolog:docs/CROSS_DOMAIN.md"]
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
| Commands, conversation and retained events | Signed updates to the page log. | Keep an explicit application record when the event must survive history pruning. |
| Relational guards, FTS5 and vector search | A bound `chronolog/sql` topic or a reducer using `chronolog:sqlite`. | Check preconditions and policies in the same transaction as the change. |
| Immutable application bytes | Content addressed by hash with a deliberate visibility and retention policy. | A hash in JSON alone does not ensure the bytes remain available. |
| Membership, governance, seals and keys | Page authority facts, domain policies and device keys. | Check the device's rights on this log before a change. |
| Confidential topics, rows or subgroups | Declare a page key group for a whole topic at initialization. | Use a separate private log for independent membership. Check client support before relying on row encryption. |
| Authored page code | The page's release and referenced files. | A Git merge or a workspace upgrade alone does not publish the page. |
| Irreversible external action | A final accepted decision and a durable effect identity. | A local materialized result can change. Deduplicate retries at the external service. |
| Independent owners | Separate logs with explicit sharing. | A new topic alone does not create independent governance. |

Event-only applications avoid an unnecessary SQL engine. SQL adds transactional guards and relational projections without adding another command API, retry queue or backend selection. Browser and native transports own different storage and networking resources; they expose the same commands, queries, events and operation inspection. The host is a participant with narrower rules, not a second hosted data implementation.

Declare child hashes in `CasNode.links` when storing a content graph.
A replica follows explicit links. It cannot infer dependencies from
arbitrary strings. Sharing storage does not grant access to a log.

A Git preview can still share live data. For an isolated change, verify the
destination log ID, copied topics, membership and keys before writing.
See [Remix or fork](../fork-workspaces-and-processes/COOKBOOK.md#remix-an-app-copy-readable-data-or-follow-and-merge).

## Declare the transaction in the definition

Use a coherent `session.query` or captured read view for review. Retain its application revision and any domain versions or values that influenced the decision. Submit a stable operation ID that expects the last write of each topic the decision read (on a page log, `expects: [{ topic, entry }]` with `entry` from the view's `topicLastOpId(topic)`; the write is refused whole with `ASSUMPTION_FAILED:<topic>` once that topic moved) or carries SQL `preconditions` (`based_on_row`, `row_matches`) for the application ordering prerequisite. To draft SQL changes for review, use `const branch = await session.forkSql(topic)` on a compatible session and a topic importing `chronolog/sql`. Await `branch.toProposal()` to inspect statements, row changes and guards. An authorized `branch.merge({ operationId })` submits a guarded write. Check the returned operation’s materialized outcome and close the branch in `finally`. The definition must still check the authenticated author, domain predicates and allowed transition inside actual execution.

Under the standard chronological interpretation, this is guarded optimistic concurrency. A write names the row state it was based on. If a late earlier operation changed that row, replay rejects the write, or self-heals it when the precondition still holds, at its signed position. Nothing is locked while the person reviews. A successful conflict handler commits an accepted alternative with `conflictRecorded: true` and a row in the `chronolog/sql` conflicts table; present that alternative for explicit review.

SQL write predicates and preconditions can read the operation context deterministically on every replica:

| Function or table | Returns |
| --- | --- |
| `actor()`, `op_id()`, `op_time()` | The 64-hex (32-byte) principal ID of the signer (derived from its full 3,904-hex ML-DSA-65 public key), stable `opId` and signed author time of the executing operation |
| `chronolog_can('write')` | Whether the actor holds that grant word at the running topic; `chronolog_can('bind', NULL, '/')` asks for the whole page. A word the log doesn't know throws `capability:unknown`. |
| `chronolog_topic(name)`, `chronolog_topic_last_op(name)`, `chronolog_topic_query(name, input)` | Another visible component's state, last committed operation ID or pure query result |
| `chronolog_op(opId)`, `chronolog_author_last_op(author)` | A committed outcome receipt or author-head register from explicit execution state |
| `chronolog_tx`, `chronolog_topics` (read-only), `chronolog_history` (local top-level queries only) | The executing operation, the topic list, and separate history diagnostics |

Check which context functions the bound program supports. A page log limits reads to the executing domain. `random()` is disabled and `datetime('now')` is pinned to the operation time.

Receipt and revision lookups fetch only the selected path in their shared-CAS
state. They do not fetch signed history or let nested queries inspect an event
stream. Missing state suspends execution instead of becoming an absent receipt.
Keep any feed, audit trail or revision record needed by the application in its
domain state so selected topics remain useful after a fork.

A field-value guard permits unrelated edits and may permit change-and-change-back. A record version can reject every relevant intervening mutation if the definition advances it consistently. Choose the domain policy deliberately. The editing guide and [guarded SQL definition](../run-a-peer-application/snippets/peer-task-board.ts) show that common boundary.

A command can assert prerequisites, change SQL and emit its domain event atomically. An event-only definition can make its chosen deterministic transition through the same command contract. Independent commands, membership changes, content retention and external effects are not automatically one transaction. Model an explicit intermediate state and recovery when a decision crosses those boundaries.

## Make saving and recovery legible

Distinguish a local draft, a stored signed intent, a revisable materialized accepted/rejected result and a separately completed effect. Inspect original operations after reopening. Exact retry preserves the signed attempt; a new decision needs new reviewed input. Do not build another mutation outbox merely to display pending work.

Merge authenticated operation sets and derive one coherent snapshot. Late earlier operations can change current results, events and schema. Keep signed `opId` identities and original intent inspectable while rederiving views. Stored, materialized and retained do not imply finality; finality is a separate opt-in: the log's anchor statements make a fact final, and a fact no signer listed in time is refused as `late` with its original intent visible. Preview a consequential write with `session.simulate()`, which runs the same authorization, reducer and RLS pipeline without signing or storing anything.

New typing remains a different draft. A delayed result updates its original submitted snapshot and cannot clear newer work. A view replacement should preserve useful focus, selection and explanatory context while removing claims that no longer hold at the current materialized revision.

## Keep privacy in the reader boundary

All readers of a topic in the default key group can obtain its replicated plaintext. Query filters and hidden panels are not private collections. Choose a real cryptographic boundary:
1. **A separate private log** gives each audience independent membership and keys. Check the service's key recovery settings.
2. **A declared group** limits a topic to its intended readers. Configure `groups` before initializing the page. Verify a member can reopen the topic and an excluded device cannot read it. See [page key groups](../encrypt-rows-and-scale-group-keys/COOKBOOK.md#declare-groups-by-person-and-role).
3. **Row or field encryption inside one log.** Check the selected client's supported encryption APIs before designing the schema. For ordinary page logs use a separate encrypted topic or private log when the content has a different audience. SQL write rules and hidden views do not provide confidentiality. See [key groups](../encrypt-rows-and-scale-group-keys/COOKBOOK.md).

Verified authorship, permission to submit, anchor signing, publication authority, page ownership and external-tool credentials are separate roles. A payload field called `owner` cannot grant authority. Preserve verified requester provenance through agent work and recheck required rights at the actual action boundary. Revocation limits future authorized access; it cannot erase plaintext already obtained.

## Preserve content and cursor identity

An annotation or proposal should name the immutable bytes it reviewed. A mutable domain document reference can advance only through its guarded command. Page code has its own signed publication head. Neither a display URL nor a copied content ID supplies permanent retention or new read authority.

An event cursor, a materialized view checkpoint, an agent's handled position and retained replication coverage answer different questions. Keep them with their actual owner and generation. Persist a derived view with its matching cursor and coverage, or rebuild it; restoring a cursor without its model silently skips data. A live signal has no replay position.

Bound records, retained bytes, pending work and diagnostic payloads. Show missing history or unavailable content honestly. Export only the authorized domain data and provenance the task needs; credentials and private device journals are not a portable application format.

## Verify through user outcomes

Race independent sessions on the same guarded record. Lose a reply and reopen the original operation. Reopen an older retained checkpoint and inspect consistent SQL, events and uncertain attempts. Interrupt content transfer and verify actual retained bytes. Remove reader authority and test direct access, not only rendering. Publish signed code without changing application state. Exercise optional capabilities independently and name their actual runtime and storage evidence.

## Verified cross-domain and cross-log sharing

Keep multiple domains in one shared-genesis log when topics share authority and instant revocation but need distinct finality lanes or private sub-circles; use separate logs for independent owners or when a public log must hide a private membership roster. Across sibling domains of one log:
- **Read-only queries & SQL joins:** use `ctx.domain(name).query(...)` inside `query()` (enforced by `flowRulePermitsRead`; never exposed in `reduce()`), or `app.sqlJoin(sources, sql, params)` / `view.sqlJoin(...)` for cached read-only SQLite joins across committed domains.
- **Verified sibling writes:** pass `refs: [{ domain, path, fields: '*', once }]` on `app.write()` or `app.submit()`, declare `config.exports` (`by`, `groupBy`, `order`/`last`, `query`, `fields`, `layout: 'record64' | 'balance16'`) to project bounded rows from SQLite or private maps into the state tree, and read verified rows in reducers via `ctx.shownRow(...)`.
- **Asynchronous outbox:** emit `outbox` messages from a reducer, declare `takesOutboxFrom` on the receiving topic, and handle `tx.intent === 'applyOutbox'` (whose `tx.payload.items` are bound to each row's 64-byte `head` digest and delivered automatically by the session's `outboxCourier`, with `app.status.outbox`).
- **Zero-knowledge proofs (`zk-shown`):** use `app.proveBalanceRef(...)` (`Shape::Balance`) or `app.proveOutboxRef(...)` (`Shape::MapMessage`, sharing one dual-blind `once` nullifier with open `applyOutbox`) and read verified statements via `ctx.shownZk(...)`.

For a limited result from **another** log, prove rows from the source log under its signed state root (`app.show` or `refs: [{ log, domain, ... }]`) and attach them as `shown` on a target write whose domain names the source via `setSource`; target programs read verified rows from `tx.shown` rather than copying foreign rows as authoritative local state. See [cross-domain & cross-log communication](https://github.com/werg/chronolog/blob/HEAD/docs/CROSS_DOMAIN.md), [showing state across logs](https://github.com/werg/chronolog/blob/HEAD/docs/SHOWN.md), and [share verified information](https://github.com/werg/tendriller/blob/HEAD/docs/INFORMATION_SHARING.md).

For verifiable compute over pinned inputs, Chronolog's `posix/v1` process proofs cover individual deterministic WASI command runs (verified automatically via `receipt-verifier-metered.wasm`). They do not prove arbitrary SQLite or QuickJS reducer execution; choose the data model and verification boundary that match your requirement. See [WASI process proofs](https://github.com/werg/chronolog/blob/HEAD/docs/WASI_PROCESS_PROOFS.md).

State/SQL views can render provisional snapshot data while original history
verifies in the background. Covered historical events still need their originals.
Keep this data presentation separate from drafts, operation receipts and verified
permissions; [responsive boot](../boot-and-reconnect-private-pages/COOKBOOK.md#verification-stays-on-the-device) describes the boundary.
