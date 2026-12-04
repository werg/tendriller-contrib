---
id: "make-results-final"
title: "Make bookings, checkouts and payouts final while editing stays offline"
summary: "Keep editing instant and offline, but let a booking, checkout or payout become final so a late offline edit can't undo it: close history for that state with signed checkpoints, show each change as pending, final or too late, and give agents hard spending limits that work offline."
group: "Coordinate state"
tags: ["admission", "history", "checkpoints", "crdt", "ledger", "allowances", "agents"]
choices: ["Open history vs a scheduled history admission policy", "Which checkpoint evidence closes author time (signed-frontier, threshold-quorum, member-quorum, optimistic-challenge, merkle-anchor, pinned-checkpoint)", "Offline Escrow CRDT allowances via chronolog/ledger instead of consensus per spend"]
capabilities: []
evidence: "explained"
related: ["guard-crdt-assumptions", "choose-page-governance", "work-offline-and-reconnect", "seal-rules-and-enforce-invariants", "remix-and-snapshot-apps"]
sources: ["tendriller:docs/tutorial/shared/helpers/finality-ux.mjs", "tendriller:docs/tutorial/shared/helpers/allowances.mjs", "chronolog:packages/materializer/src/std/admission.ts", "chronolog:docs/CRDT_CONTRACT.md", "chronolog:docs/SHARING.md"]
---

# Make bookings, checkouts and payouts final while editing stays offline

Shared state normally stays revisable: a device that comes back online with an
older offline edit can still change the outcome. That is right for notes and
lists, and wrong for a room booking, an equipment checkout or a payout, where at
some point the result must be settled. This cookbook keeps editing instant and
offline everywhere, and makes only the contested state final once members sign
a checkpoint.

Chronolog orders every operation by `(authorTimestampMs, author, opId)` and
nothing else. History admission never changes that order. It decides only
whether an operation authored before some time is still eligible once that
time is closed. So you can keep offline authoring instant and still settle a
room booking, an equipment checkout or a payout.

## Leave ordinary history open

`$admission.schedule` defaults to `{ kind: 'open' }`. Every valid operation can
merge however late it arrives, and outcomes stay revisable. Notes, comments,
drafts and most shared lists should stay open.

## Schedule a policy for contentious state

Schedule a history policy that takes effect after an author time. The schedule
is append-only and each later entry starts only once the previous scope has
been closed through its start.

```js
await (await session.admission.schedulePolicy({
  effectiveAfterMs: BigInt(Date.now() + 5_000),
  policy: { kind: 'member-quorum', threshold: 2 },
})).materialized();
```

| Kind | Evidence that closes a range |
| --- | --- |
| `signed-frontier` | One named signer's checkpoint signature (`signer`). |
| `threshold-quorum` | Weighted `validators` signatures reaching `threshold`. |
| `member-quorum` | `threshold` signatures from administrators, or from members holding `scope`. By convention the scope is `admission:attest`. |
| `optimistic-challenge` | A `proposers` signature that survives `challengeWindowMs` without a valid challenge from `challengers`. |
| `merkle-anchor` | A Merkle inclusion proof under a root signed by `anchorSigners` or listed in `trustedRoots`. |
| `pinned-checkpoint` | A fixed `{ closedThroughMs, stateRoot, historyDigest, includedOpIds }` written into the schedule. |

The CLI covers the common cases: `tendril admission schedule --kind member-quorum --threshold 2`.
Seal `$admission.schedule` as `append-only` with `$seals` when nobody should be
able to rewrite past policy (see [Seal rules](../seal-rules-and-enforce-invariants/COOKBOOK.md)).

## Close author time with checkpoints

An eligible signer closes a range with a checkpoint over every admitted
operation it holds up to `throughMs`:

```js
import { signAdmissionCheckpoint } from '@chronolog/authority';

// One eligible signer (signed-frontier, or member-quorum with threshold 1):
await session.admission.createCheckpoint({ throughMs: closedThrough });

// Quorum kinds: put every co-signer's signature over the same payload in `data`.
const { evidence } = await session.admission.createCheckpoint({
  throughMs: closedThrough,
  data: async payload => ({ signatures: [
    await signAdmissionCheckpoint(payload, session.identity),
    ...(await collectCoSignatures(payload)), // your out-of-band or peer request
  ] }),
});

// Evidence received from elsewhere goes through the same admit() check:
await session.admission.submitEvidence([evidence]);
```

When a page schedules its host's attestation key as the `signed-frontier`
signer, the owner can use hosted notarization. The host independently replays the original admitted history before signing
the next checkpoint. Previous inclusion evidence does not endorse computation. Every checkpoint, hosted
or member-signed, signs a public CAS reference (`coverageRef`) to the exact
covered operation IDs in the shared coverage format; there is no inline
inclusion list. Original signed operation bodies remain available for independent replay;
packing them into durable archives preserves that requirement. See the [host authority guide](https://github.com/werg/tendriller/blob/HEAD/docs/AUTHORITY_AND_PUBLICATIONS.md#hosted-notarization).

The checkpoint names the log, scope, closed time, the coverage of its included op ids, state root,
history digest and a required replay derivation; its state root includes explicit
receipt, revision, deduplication and epoch-counter maps. The derivation is
`{ drvRef, outputRef, runtime }`. The shared computation attestation has
`kind: 'checkpoint'` and binds that exact context; a build-purpose signature does
not authorize a checkpoint. The exact signed history is a shared map keyed by
operation hash, so successive manifests reuse unchanged subtrees. Every replica, and the blind host, evaluates
it with the same `$admission.admit()`. `tendril admission close --through MS`,
`admission notarize` (a host-signed frontier when the schedule names the host)
and `admission submit <record>` do the same from the CLI. A new device can start
from a matching derivation-backed checkpoint with
`session.admission.bootstrapFromCheckpoint(evidence, snapshot)` and replay only
the suffix. This restores the actual committed output cache, including its
execution-state roots. Branch origins are committed in
genesis and are not operation facts.

Closing time has a real cost. An operation authored offline before the closed
time but first delivered afterward is **excluded**, even though it was genuine.
Ask for explicit consent before scheduling or closing, keep the excluded intent
inspectable, and let the person author a new intent if they still want it.
Never retimestamp it.

On a private log, admission evidence shared with blind hosts closes the public
control operation set. It does not close or expose encrypted application history.
A full private-state replay checkpoint remains private or encrypted, and its
existence alone does not finalize a private booking or payment. Apply this closure
workflow to the policy's actual scope; a private application needs an explicit
application finality rule for the confidential records it intends to settle.
`session.checkpoint()` can produce a reproducible state derivation without closing
any author-time range. A public control proof cannot bootstrap full private state
(`CHECKPOINT_CONTROL_SCOPE_ONLY`); use an encrypted materialized state snapshot
and independent replay for verified state transfer. Non-paranoid UI presentation may precede that check, but never supplies finality evidence.

For long-lived logs with thousands of membership or key-rotation operations, rely on
control snapshots and the host's history archive rather than deleting history: a stored
control snapshot moves the control ops it covers into immutable archive segments, cold
replicas boot from the snapshot plus the uncovered tail, and the covered ops stay
fetchable (`GET _tendril/history/head`, `history/segment/<hash>`) for audits and for
late earlier ops. The host never pins a frontier of its own; only a closed history
admission frontier the page agreed on (`$admission.schedule`) lets archived bytes go.

## Show each operation's status calmly

`session.admission.opStatus(opId)` returns one of five values. The starter's
`describeOpSettlement(session, opId)` (`shared/helpers/finality-ux.mjs`) maps them to UI copy:

| Status | Meaning | Suggested label |
| --- | --- | --- |
| `local` | Authored and stored on this device only. | Saved locally |
| `synced` | Retained by another peer; not yet behind a closed frontier. | Pending confirmation |
| `finalized` | Included by verified checkpoint evidence. | Confirmed |
| `excluded` | Authored before a closed frontier but not included in it. | Needs attention |
| `equivocated` | A signer produced conflicting checkpoints; `session.admission.equivocations()` holds the self-evidencing proof. | Witness conflict detected |

`session.admission.status()` returns `closedThroughMs`, the schedule, included
and excluded ids, equivocations and any locally pinned frontier. The starter's
`mountHistoryAdmission({ root, session })` (`shared/helpers/admission-view.mjs`)
renders a plain-language status, a consent-gated schedule control and a checkpoint form that picks the time with presets or a date (the exact milliseconds stay in a collapsed field, `[data-finality=through]`). Pair
`excluded` with the SQL conflicts table so a person or agent can offer an
alternative (`listUnresolvedConflicts`, `resolveConflictEntry`).

`session.admission.pinFrontier(frontier)` pins a non-rewinding frontier on one
replica only, for surgical local descent; `pinCheckpoint` writes a
`pinned-checkpoint` into the schedule for everyone.

## Give agents offline allowances instead of consensus

When several agents or kiosks draw from one budget or stock pool, reserve an
allowance with `chronolog/ledger` through `shared/helpers/allowances.mjs`. Each
holder spends offline without a checkpoint per spend and cannot overspend its
reservation.

```js
import { grantAgentAllowance, spendAgentAllowance } from '@tendriller/kit/helpers/allowances';

const { allowanceId } = await grantAgentAllowance(adminSession, {
  fromAccount: 'treasury', grantee: agentPublicKey, amount: 2000,
});

await spendAgentAllowance(agentSession, {
  allowanceId, toAccount: 'api-vendor', amount: 450, memo: 'Search batch',
});
```

Reclaim an unused remainder with `reclaimAgentAllowance`. An external payment
still needs a confirmed (`finalized`) prerequisite and an idempotent effect
protocol; an allowance bounds the amount, not the delivery.

## Verify

1. With open history, author on two disconnected devices and confirm both
   operations remain eligible after merge.
2. Schedule `member-quorum` with `threshold: 2`. One administrator's checkpoint
   leaves `closedThroughMs` unchanged; a second signature over the same payload
   closes it, and an earlier op reports `finalized`.
3. Author an op offline with a time before the closed frontier, reconnect, and
   confirm it reports `excluded` on every replica while its signed intent stays
   inspectable.
4. Replay public control facts and the evidence on a blind host and confirm it
   reaches the same `closedThroughMs`.
5. Submit two conflicting checkpoints from one signer and confirm
   `equivocations()` is non-empty and statuses read `equivocated`.
6. Spend an allowance to zero offline and confirm the next spend is rejected
   locally before any reconnect.

The [packed peer check](../run-a-peer-application/checks/README.md) runs steps
2 to 4 with a one-administrator `member-quorum`.

## Verified cross-log sharing

Cross-log observations remain provisional over authenticated finite coverage. History admission or a checkpoint signature cannot substitute for replay or proof verification, and discovering additional source history can invalidate an observation even after target-local checkpointing. Use explicit settlement semantics before irreversible external effects. See [share verified information](../share-verified-information/COOKBOOK.md).

A sequence proof establishes a computation over explicit covered operations, not globally complete history or finality. New evidence still requires union reconciliation and can invalidate an older proved result. See [programmable sequence proofs](../share-verified-information/COOKBOOK.md#programmable-sequence-proofs).

An exact-recipient invitation capsule does not finalize authorization or retract secrets already disclosed. Pending key-receipt permission is separate from target membership; native source revocation and newly learned evidence can invalidate either. Treat successful offline self-admission as provisional and preserve exposure evidence until fresh key rotation removes the risk.

A group with an outstanding removal rotation rejects new writes under the suspended epoch. A holder can complete the rotation independently of the history-admission schedule.
