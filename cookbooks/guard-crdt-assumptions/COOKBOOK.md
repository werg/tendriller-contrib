---
id: "guard-crdt-assumptions"
title: "Guard CRDT edits with causal and row assumptions"
summary: "Attach signed causal dependencies (afterOps, requiresRejected) and ergonomic SQL row guards (based_on_row, row_matches) so offline edits self-heal or surface cleanly in a conflict inbox."
group: "Coordinate state"
tags: ["crdt", "assumptions", "preconditions", "sql", "conflicts"]
choices: ["Causal afterOps dependencies vs row-level based_on_row guards", "Automatic fallback actions with requiresRejected", "Silent reject vs first-class _chronolog_conflicts inbox"]
capabilities: []
evidence: "explained"
related: ["choose-data-model", "reconcile-concurrent-edits", "preview-agent-sql-branches"]
sources: ["chronolog:packages/peer-session/src/assumptions.test.ts", "chronolog:packages/peer-session/src/read-view-gc.test.ts", "chronolog:docs/CRDT_CONTRACT.md", "chronolog:docs/BRANCHING.md", "chronolog:docs/SHARING.md"]
---

# Guard CRDT edits with causal and row assumptions

In an offline-first CRDT log, a transaction authored on one device can arrive after an earlier edit made elsewhere. Rather than blindly applying an approval or update on top of stale context, declare the exact assumptions the transaction relies on right inside the signed operation.

Guards read explicit committed state. Operation outcomes, topic revisions and
author heads live in partitioned shared-CAS maps and travel with a checkpoint;
there is no hidden history callback inside a reducer. Named JavaScript and SQL
helpers remain convenient state lookups. `chronolog_history` is only a local
top-level diagnostic query table and is empty during reducers, assumption queries
and nested queries. Use domain values or retained row revisions for application
decisions rather than making a client replay events to reconstruct a guard.

A state fork projects guard receipts to the unchanged topics it copied. It can
explicitly reset guard context without resetting applicable effect coverage.
Do not assume a partial topic copy proves that an atomic source operation spanning
several topics was wholly retained; review a new domain command when that matters.

Client-side execution-state lookups are asynchronous, including `opOutcome`,
`topicLastOpId`, `authorLastOpId` and operation inspection. A captured read view
keeps its own immutable application and execution roots as later operations
arrive. The view pins their CAS dependencies through late-operation rewinds and
garbage collection, so its SQL queries, outcomes and topic heads refer to the
same captured revision. Release it in `finally` after awaited reads finish;
`view.release()` permits obsolete data to be collected and ends further use of
that view. With `createGuardedTx`, await `requireTopicUnchanged` and `requireOwnHistory` before
adding more predicates or submitting. The corresponding reducer `ctx` helpers
remain synchronous; the host loads a missing state page and resumes execution.

## 1. Causal operation dependencies (`afterOps` and `requiresRejected`)

- **`afterOps: [opId]`**: The operation only applies if every listed preceding operation was accepted in canonical timestamp order. `session.command` automatically clamps `authorTimestampMs` past referenced operations so clock skew never orders a child before its parent.
  - If the parent has not arrived yet, the child evaluates deterministically to `assumption:missing_op` without stalling unrelated work — and automatically heals to `accepted` the instant the parent arrives.
  - If a late earlier edit invalidates the parent, every dependent child cascades cleanly to `assumption:dependency_rejected`.
- **`requiresRejected: [opId]`**: Pair an optimistic claim with a deterministic fallback (for example, automatically booking a 2:30 PM slot if your offline 2:00 PM claim loses a race).

## 2. Ergonomic SQL row guards (`stampTables`, `based_on_row`, `row_matches`)

Opt tables into automatic `_last_op_id` stamping during `migrate`:

```js
await session.command('db:migrate', {
  statements: ['CREATE TABLE invoices (id TEXT PRIMARY KEY, total INTEGER, status TEXT, _last_op_id TEXT)'],
  stampTables: ['invoices'],
});
```

Then guard updates with one line:

```js
await session.command('db:exec', {
  preconditions: [
    { kind: 'based_on_row', table: 'invoices', where: { id: 'inv-1' }, lastOpId: row._last_op_id },
  ],
  sql: 'UPDATE invoices SET status = ? WHERE id = ?',
  params: ['approved', 'inv-1'],
  onPreconditionFailed: 'record_conflict',
});
```

## 3. Capture unmet offline intent in `_chronolog_conflicts`

Pass `onAssumptionFailed: 'record_conflict'` (or `onPreconditionFailed: 'record_conflict'` in `chronolog/sql`) so lost races are preserved in `_chronolog_conflicts` instead of vanishing. Query unresolved items with `session.query('db', { kind: 'conflicts' })` (or `listUnresolvedConflicts` from `shared/helpers/finality-ux.mjs`) so the UI or an AI agent can offer a 1-click alternative.

When a failed signed assumption invokes `onConflict`, the operation remains
rejected, but the committed conflict record advances that topic's revision. A
later `requireTopicUnchanged` guard must therefore capture the new revision.
Only the primary update runs through `onConflict`; unexecuted secondary updates
create no applied-effect coverage when that state is forked.

## Verified cross-log sharing

Maintained external conditions use the kernel-verified observation context. Require verified status, sufficient source-wide coverage and the expected value; incomparable coverage remains reconciling. Keep evidence independent of the target operation it may invalidate. Neither a producer signature nor an observed read trace proves complete source computation. See [share verified information](../share-verified-information/COOKBOOK.md).

Programmable sequence proofs retain rejected operations in coverage and consume first idempotency handles even when the update is rejected. An authored-update predicate proves authorship only; use an accepted-record or authorization profile for claims about valid effects. See [programmable sequence proofs](../share-verified-information/COOKBOOK.md#programmable-sequence-proofs).

A provisional UI snapshot does not establish that a guard passed. Signed edits can
be saved immediately and projected locally, while the verified reducer outcome may
change after original history arrives. Preserve drafts and exact operation IDs;
see [responsive boot](../boot-and-reconnect-private-pages/COOKBOOK.md#verify-snapshots-against-original-operations).
