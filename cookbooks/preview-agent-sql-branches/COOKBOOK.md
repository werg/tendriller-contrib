---
id: "preview-agent-sql-branches"
title: "Preview AI agent edits with zero-copy SQL branches"
summary: "Let agents fork a Merkle-paged chronolog-db in O(1), compute exact row diffs, and submit guarded proposals humans can approve with one click."
group: "Coordinate state"
tags: ["sql", "branching", "agents", "workflow", "diff"]
choices: ["Direct agent writes vs human-reviewed Data PRs", "Automatic based_on_row guards on proposed updates", "Time-travel inspection with queryAsOf and audit logs"]
capabilities: []
evidence: "explained"
related: ["guard-crdt-assumptions", "choose-data-model", "evolve-live-schema-and-reducers"]
sources: ["tendriller:docs/tutorial/shared/helpers/proposals.mjs", "tendriller:docs/tutorial/shared/helpers/programs/sql-proposals.mjs", "tendriller:docs/tutorial/shared/ui/proposal-card.mjs", "tendriller-contrib:templates/inventory/domain.mjs"]
---

# Preview AI agent edits with zero-copy SQL branches

Users want AI agents to reconcile invoices, tidy inventory, or reorganize schedules — without risking silent corruption of live tables. Because `chronolog-db` stores SQLite as a Merkle tree of immutable 4 KiB pages, an agent can branch the entire database in O(1) memory, run mutations locally, compute an exact row-level diff, and hand the human a 1-click review card.

## Bind the reviewed SQL protocol into the application

Use `sqlProposals({ sqlTopic: 'db', workflowTopic: 'proposals' })` from
`@tendriller/kit/helpers/proposals` when assembling the log's imports and topics.
It wraps the SQL program with a pinned `applyProposal` command and a retained
`proposalOutcome` query. For a custom SQL domain, select its `programModule`;
the inventory template shows that composition. Keep the workflow and SQL
components inside the same application owner and permitted visibility partition.
The workflow policy controls who can approve and how many approvals are needed.

## 1. Agent proposes edits in an isolated branch

Use `proposeSqlBranch` from `shared/helpers/proposals.mjs`:

```js
import { proposeSqlBranch } from '@tendriller/kit/helpers/proposals';

await proposeSqlBranch(session, {
  sqlTopic: 'db',
  workflowTopic: 'proposals',
  title: 'Reconcile Q4 warehouse counts',
  mutate(branch) {
    branch.exec('UPDATE items SET qty = ? WHERE id = ?', [40, 'sku-1']);
    branch.exec('INSERT INTO items (id, name, qty) VALUES (?, ?, ?)', ['sku-2', 'Tea', 15]);
  },
});
```

The live database stays completely untouched. `branch.toProposal({ withRowGuards: true })` walks only the changed 4 KiB Merkle pages, computes exact `inserted` / `updated` / `deleted` row diffs, and attaches `based_on_row` preconditions automatically.

## 2. Human previews and approves in one click

Render pending proposals with `renderProposalCard` from `shared/ui/proposal-card.mjs`:
- Shows a calm summary (*"2 changes (+1 / ~1 / -0)"*) with an expandable diff preview.
- Clicking **Approve & apply** captures a verified review view and submits the workflow transition and `applyProposal` together in one signed operation. The pinned coordinator checks the exact reviewed payload and the resulting approval state. A partial quorum records the vote while leaving application rows unchanged; the final required vote applies the guarded SQL atomically.
- If a human edited one of the same rows while reviewing, the `based_on_row` guard records an explicit conflict alternative in `_chronolog_conflicts`. The retained `proposalOutcome` distinguishes applied changes, pending approvals and recorded conflicts, so the card reports what actually committed.

## 3. Combine with time-travel and cryptographic audit blame

Enable `auditTables: ['items']` during `migrate` to record `actor()`, `op_id()`, `op_time()`, and before/after JSON snapshots in `_chronolog_audit`, and inspect any historical revision with `session.queryAsOf('db', { query: 'sql', arguments: { sql } }, { opId | atTimestampMs })`.
