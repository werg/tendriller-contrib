---
id: "make-results-final"
title: "Make bookings, checkouts and payouts final while editing stays offline"
summary: "Distinguish a page’s timestamp receipt from its settled outcome; choose verified releases, checkpoints, consensus or offline allowances to match the decision."
group: "Coordinate state"
tags: ["admission", "history", "checkpoints", "crdt", "ledger", "allowances", "agents", "consensus", "settlement", "settledReadView", "effects", "on-log", "raft", "bft"]
choices: ["Open history vs scheduled checkpoints vs on-log source settlement consensus", "Which checkpoint evidence closes author time (signed-frontier, threshold-quorum, member-quorum, optimistic-challenge, merkle-anchor, pinned-checkpoint)", "Offline Escrow CRDT allowances via chronolog/ledger instead of consensus per spend", "Genesis consensus vs monotonic post-genesis activateConsensus()"]
capabilities: []
evidence: "explained"
related: ["choose-page-governance", "seal-rules-and-enforce-invariants", "remix-and-snapshot-apps"]
sources: ["tendriller:docs/tutorial/shared/helpers/finality-ux.mjs", "chronolog:packages/materializer/src/std/programs/ledger.mjs", "chronolog:packages/materializer/src/std/programs/admission.mjs", "chronolog:docs/CRDT_CONTRACT.md", "chronolog:docs/SHARING.md", "chronolog:protocols/README.md", "chronolog:packages/peer-session/src/session.ts", "chronolog:packages/peer-session/src/consensus-driver.ts", "chronolog:packages/peer-session/src/consensus-config.ts", "chronolog:packages/authority/src/settlement.ts", "chronolog:packages/peer-session/src/settled-view.ts", "chronolog:packages/peer-session/src/effect-release.ts", "chronolog:packages/peer-session/src/effect-delivery.ts", "chronolog:packages/peer-session/src/effects-program.ts", "tendriller:docs/design/REDESIGN.md", "chronolog:packages/kernel/src/consensus-state.ts", "chronolog:packages/peer-session/src/log-notary-signatures.ts", "chronolog:packages/peer-session/src/log-notary.test.ts"]
---

# Make bookings, checkouts and payouts final while editing stays offline

Shared state normally stays revisable: a device that comes back online with an
older offline edit can still change the outcome. That is right for notes and
lists, and wrong for a room booking, an equipment checkout or a payout, where at
some point the result must be settled. This cookbook keeps local authoring usable and selects explicit evidence for
the property that must be settled. Member signatures are useful only under the
contract they actually verify.

This cookbook uses the standard chronological interpretation and its supplied
history-admission policies. The order `(authorTimestampMs, author, opId)` is that
program's choice. Its checkpoint policy controls eligibility in a closed region;
it does not turn a signature over ordering into proof of application execution.

First name the property that must remain stable: selected inputs, their order,
a command outcome, or permission to release an external effect. Closing selection
alone is insufficient when the outcome still reads a changing retrospective
authority view. A confirmed booking needs closure covering every dependency that
can change its interpretation. A payout additionally needs an accepted release
obligation and an idempotent destination or a reconciliation procedure.

Use a supported profile with verified coverage for the requested property. A
missing verifier, key, state page or freshness condition stays pending or
unsupported; it must not be presented as a business rejection or a confirmed
result. Historical receipts remain valid for the revisions they identify even
when a later interpretation changes present applicability.

## Decide what a page receipt settles

A Tendriller page uses a timestamp notary. The device verifies each `NotaryReceipt`
with the `notaryPublicKeyHex` pinned in genesis. Receipts sort by
`(receivedAtMs, factId)`; the tie-break matters when devices submit in the same millisecond.
That is receipt order, not necessarily execution order: an authored-order domain
still orders its eligible facts by author time and id.

`watermarkOf(domain).throughMs` reports the host’s receipt-time cutoff after a
completed pull. The host subtracts the genesis `watermarkLagMs` from its clock,
so even a verified receipt can be newer than that cutoff. A write is final locally only when the fold applies
it at or before **both** the domain and authority watermarks. Check the folded
outcome, not just receipt or outbox status, before confirming a booking. A receipt
proves neither that the host disclosed every input nor that a payout was delivered.
The application-session consensus and author-time admission policies below are
separate profiles, not switches for the hosted page notary.

## Coordinate across logs

Within one log, a fact's command parts write one domain only (`cross_domain_write`). Chronolog has no cross-log atomic commit: when an invariant spans two logs, have one log import the other's settled, verified view (a foreign import cut) and decide under its own rules, or release an effect from one log's accepted write and record the other log's outcome as a new write there. Each step is final in its own log; nothing claims atomicity across clocks.

## Choose consensus in a separate application session

Choose **`$admission.schedule`** when periodic author-time checkpoints are enough.
Choose **`consensus` + `executionEnvironment: 'on-log'`** when you need continuous
input settlement, fresh `session.settledReadView({ scope })` captures, optional Raft/BFT
drivers, or prefix-stable irreversible external effects.

Consensus can cover `'public'`, whole `'log'`, a **disjoint public topic partition**
(`{ kind: 'topics', topics: ['orders', 'effects'] }` — keeping other topics like `notes`
open and eventually consistent while `TopicKernel` enforces read/write isolation), or an
**encrypted key group** on a private log (`{ kind: 'group', group }`). Multiple disjoint
committees can coexist in one log. Configure them in genesis
(`createLogGenesis` / `createPageGenesis({ consensus, executionEnvironment: 'on-log' })`),
or activate them monotonically after genesis via `$admission` (write-once per scope; cannot
overlap, downgrade, or be removed once active):

```js
// Post-genesis monotonic activation for one topic partition (admin or multisig):
await (await session.admission.activateConsensus({
  scope: { kind: 'topics', topics: ['orders', 'effects'] },
  members: [validatorA, validatorB, validatorC],
  threshold: 2,
})).materialized();

// Capture a coherent settled read view for that scope (always close() when done):
const settled = await session.settledReadView({
  scope: { kind: 'topics', topics: ['orders', 'effects'] },
});
if (settled.kind === 'settled') {
  try {
    const { stability, frontier } = settled.capture;
    const balance = await settled.capture.query('orders', { query: 'summary' });
    // stability === 'prefix' when executionEnvironment === 'on-log', complete certified
    // inputs, and a prefix-stable interpreter:
    // - chronological (default),
    // - mode: 'order-key' with primary: 'authorTimestampMs', or
    // - mode: 'append-only' (built-in settlementOrder or custom orderBatch SMR).
  } finally {
    await settled.capture.close();
  }
}
```

### Choose the interpreter mode to match your ordering semantics

Three algebraic interpreter modes share the same `TopicKernel`:

- **`mode: 'order-key'`** (default for `chronological`): pure per-fact `orderKey(fact, ctx)` returns a canonical sort-key tuple or `null` (omit), cached O(1) per `opId` with incremental insertion, suffix-only rewinds, and checkpoint folding. Set `primary: 'authorTimestampMs'` to qualify for `stability: 'prefix'` and sealed external effects; omit `primary` (e.g., Lamport or priority ordering) for incremental execution with honest `stability: 'membership'`.
- **`mode: 'append-only'`** (built-in `chronolog/interpretation:settlementOrder` or custom per-height `orderBatch(facts, ctx)`): height-monotonic SMR batch execution where each accepted settlement height strictly appends after previous heights with zero settled rewinds, O(1) incremental batching, checkpoint folding, and `stability: 'prefix'`.
- **`mode: 'derive'`**: general full-cut retrospective interpreter (`stability: 'membership'`).

Its code and configuration determine which evidence closes which input
domain, how epochs change, and what claims a certificate actually establishes.
The session's common admission path verifies that evidence before constructing
the final view. Driver messages and host-maintained status do not bypass the
on-log verifier.

Use `session.settledReadView()` when a workflow needs the verified frontier and
its computed view together. A successful capture retains one coherent final
revision, frontier, membership coverage and bound program description. Release
the capture when the workflow finishes. Its `prefix` stability qualification is
conservative: the immutable on-log execution environment, exact chronological
interpretation, complete certified inputs, and closure of the applicable domain.
A `membership` capture proves included inputs; it is insufficient to release an
external effect whose outcome can still change retrospectively.

For prefix-stable application meaning, choose `executionEnvironment: 'on-log'` when creating the log. This immutable genesis contract forbids external observation, key-exposure and mount-query reads throughout execution and excludes host-provided interpretation views. Evidence that happens to be absent today cannot qualify an open dependency environment. Exact chronological interpretation, complete certified inputs and whole-log scope for private state are also required; a capture reports `membership` when only input inclusion is settled.

Attach the protocol driver to the existing owner with `attachConsensusDriver(session, ...)`.
It uses `session.admission.consensus`, `prepareSettlement`, `validateSettlement`
and `submitEvidence`; it does not open a second application executor. The native
and WASI engine factories adapt the same Rust step ABI. They order opaque input
settlement deltas, while the session executes them and serves its retained final
read view. Transport, persistence, catch-up, retry and fencing belong to that
service, while the application's pinned contract remains the acceptance rule.
A deployment still supplies an engine artifact, committee, authenticated
transport, private resource replication and strictly durable storage. An
application session does not automatically provision a validator fleet.

Select qualification evidence for the exact engine and package composition.
Missing private continuation data, an unsupported runtime or a bounded unresolved
height must remain visible as waiting for evidence or capacity. Restart and
checkpoint acceptance must preserve signing fences and delivery obligations.
Finite native, portable-engine and fault tests establish their recorded cases;
they do not prove unbounded liveness under arbitrary network or Byzantine behavior.

For an irreversible delivery, record the release decision in the owning
application using `effectReleaseProgram()` and read it through the qualified
settled capture via `createSessionEffects()` + `createEffectDeliverySupervisor()`
(both from `@chronolog/peer-session/effects`; Tendriller's own
`@tendriller/core/collaboration/effects` module and its `createEffectDispatcher`
are gone).
On a v2 application log, compose the sealed effects program into genesis
and keep your domain reducers private:

```js
import {
  effectReleaseProgram,
  createSessionEffects,
  createEffectDeliverySupervisor,
  effectPayloadDigest,
} from '@chronolog/peer-session/effects';

const fx = effectReleaseProgram({
  format: 'chronolog-effect-program/v1',
  source: { topic: 'orders', query: 'intention' },
  capability: 'administrator',
  destinations: ['provider'],
});
// Spread ...fx.imports / ...fx.topics / seals: fx.seals with executionEnvironment: 'on-log' and consensus.
const effects = createSessionEffects(session);
const delivery = createEffectDeliverySupervisor({ store, owner: effects.owner, sink });
const checked = await effects.release(effectId);
if (checked.kind === 'released') {
  await delivery.execute({ release: checked.release });
}
```

On a page log (`LogApplicationSession`), the same model runs without genesis
composition: the page program names the effect with `ctx.effectId(slot)` and
records its intention, `bindLogEffects(app, config)` binds and seals the effects
program beside it (the config is its binding's `ctx.config`), and releases come
from the log's final prefix:

```js
import { bindLogEffects, createTransactionalEffectSink } from '@chronolog/peer-session/effects';

await bindLogEffects(app, { format: 'chronolog-effect-program/v1',
  source: { topic: 'orders', query: 'intention' }, capability: 'administrator', destinations: ['provider'] });
await app.effects().request({ effectId, payloadDigest, destination: 'provider' });
// After the release is final: one bounded, resumable pass with durable delivery records
await app.deliverEffects({ sink });
```

The receiving system still needs stable effect identity and atomic deduplication
or an explicit reconciliation mechanism (`createTransactionalEffectSink` when the
destination shares a transactional store). A correct query witness can supply
independently checked execution evidence, but it does not replace settlement or
authorize an external action by itself.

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

A Tendriller page uses receipt-time watermarks instead; the CLI has no `admission schedule` command:
read an operation's `finalized` state with `tendril operation <id>`.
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

On a page log the host signs timestamp receipts, not `signed-frontier` admission
checkpoints. The following applies to application sessions with an admission policy.
Whoever signs an admission checkpoint must replay the original admitted history first; previous inclusion evidence does not endorse computation. Every checkpoint
signs a public CAS reference (`coverageRef`) to the exact
covered operation IDs in the shared coverage format; there is no inline
inclusion list. Original signed operation bodies remain available for independent replay;
packing them into durable archives preserves that requirement. The checkpoint payload is described in Chronolog's [authority package](https://github.com/werg/chronolog/blob/HEAD/packages/authority/README.md).

The checkpoint names the log, scope, closed time, the coverage of its included op ids, state root,
history digest and a required replay derivation; its state root includes explicit
receipt, revision, deduplication and epoch-counter maps. The derivation is
`{ drvRef, outputRef, runtime }`. The shared computation attestation has
`kind: 'checkpoint'` and binds that exact context; a build-purpose signature does
not authorize a checkpoint. The exact signed history is a shared map keyed by
operation hash, so successive manifests reuse unchanged subtrees. Every replica, and the blind host, evaluates
it with the same `$admission.admit()`. On a page log, the CLI has no `admission close|notarize|submit`
commands: `tendril operation <id>` reports the page operation’s final status. On the
application-session admission path, a new device can start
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

On a Chronolog application session, `session.admission.opStatus(opId)` returns
one of five values. Map them to UI copy in the page's own code:

| Status | Meaning | Suggested label |
| --- | --- | --- |
| `local` | Authored and stored on this device only. | Saved locally |
| `synced` | Retained by another peer; not yet behind a closed frontier. | Pending confirmation |
| `finalized` | Included by verified checkpoint evidence. | Confirmed |
| `excluded` | Authored before a closed frontier but not included in it. | Needs attention |
| `equivocated` | A signer produced conflicting checkpoints; `session.admission.equivocations()` holds the self-evidencing proof. | Witness conflict detected |

`session.admission.status()` returns `closedThroughMs`, the schedule, included
and excluded ids, equivocations and any locally pinned frontier. Render a
plain-language status from it, and keep any schedule change behind explicit
consent. Pair `excluded` with the SQL conflicts table so a person or agent can
offer an alternative (`listUnresolvedConflicts`, `resolveConflictEntry` from
`@tendriller/kit/helpers/finality-ux`).

A Tendriller page log has no history-admission schedule. Its log service
settles every write, and `op.finalized()` resolves with the settled outcome
(`accepted`, or `rejected` with a `rejectionCode`). Show "Saved locally" until
then; a pending write is not a rejection.

`session.admission.pinFrontier(frontier)` pins a non-rewinding frontier on one
replica only, for surgical local descent; `pinCheckpoint` writes a
`pinned-checkpoint` into the schedule for everyone.

## Give agents offline allowances instead of consensus

When several agents or kiosks draw from one budget or stock pool, bind a topic
to Chronolog's `chronolog/ledger` program and reserve an allowance for each
holder. A holder spends offline without a checkpoint per spend and cannot
overspend its reservation. Tendriller ships no helper for this; call the
program's commands directly:

```js
const ledger = (session, command, args) =>
  session.write('ledger', command, { command, arguments: args });

const allowanceId = crypto.randomUUID();
const grant = await ledger(adminSession, 'grantAllowance', {
  allowanceId, fromAccount: 'treasury', grantee: agentPublicKey, amount: 2000,
});
if ((await grant.materialized()).outcome !== 'accepted') throw Error('Allowance not granted');

const spend = await ledger(agentSession, 'spendFromAllowance', {
  allowanceId, toAccount: 'api-vendor', amount: 450, memo: 'Search batch',
});
const { outcome, rejectionCode } = await spend.materialized();
```

List a holder's allowances with the `allowances` query (`{ grantee }`) and
reclaim an unused remainder with `reclaimAllowance`. An external payment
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

Cross-log observations remain provisional over authenticated finite coverage. History admission or a checkpoint signature cannot substitute for replay or proof verification, and discovering additional source history can invalidate an observation even after target-local checkpointing. Use explicit settlement semantics before irreversible external effects. See share verified information.

A sequence proof establishes a computation over explicit covered operations, not globally complete history or finality. New evidence still requires union reconciliation and can invalidate an older proved result. See programmable sequence proofs.

An exact-recipient invitation capsule does not finalize authorization or retract secrets already disclosed. Pending key-receipt permission is separate from target membership; native source revocation and newly learned evidence can invalidate either. Treat successful offline self-admission as provisional and preserve exposure evidence until fresh key rotation removes the risk.

A group with an outstanding removal rotation rejects new writes under the suspended epoch. A holder can complete the rotation independently of the history-admission schedule.
