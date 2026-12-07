---
id: "make-results-final"
title: "Make bookings, checkouts and payouts final while editing stays offline"
summary: "Settle contested bookings, checkouts and payouts with height-stratified settlement contracts, governed/timed takeover with monotonic recovery fences, committee finality protection, exact committed dependency links, multi-log joint facts and sagas, and offline allowances."
group: "Coordinate state"
tags: ["admission", "history", "checkpoints", "crdt", "ledger", "allowances", "agents", "consensus", "settlement", "settledReadView", "effects", "on-log", "raft", "bft"]
choices: ["Open history vs scheduled checkpoints vs on-log source settlement consensus", "Which checkpoint evidence closes author time (signed-frontier, threshold-quorum, member-quorum, optimistic-challenge, merkle-anchor, pinned-checkpoint)", "Offline Escrow CRDT allowances via chronolog/ledger instead of consensus per spend", "Genesis consensus vs monotonic post-genesis activateConsensus()"]
capabilities: []
evidence: "explained"
related: ["guard-crdt-assumptions", "choose-page-governance", "work-offline-and-reconnect", "seal-rules-and-enforce-invariants", "remix-and-snapshot-apps"]
sources: ["tendriller:docs/tutorial/shared/helpers/finality-ux.mjs", "tendriller:docs/tutorial/shared/helpers/allowances.mjs", "chronolog:packages/materializer/src/std/programs/admission.mjs", "chronolog:docs/CRDT_CONTRACT.md", "chronolog:docs/SHARING.md", "chronolog:protocols/README.md", "chronolog:packages/peer-session/src/session.ts", "chronolog:packages/peer-session/src/consensus-driver.ts", "chronolog:packages/peer-session/src/consensus-config.ts", "chronolog:packages/authority/src/settlement.ts", "chronolog:packages/peer-session/src/settled-view.ts", "chronolog:packages/peer-session/src/effect-release.ts", "chronolog:packages/peer-session/src/effect-delivery.ts", "tendriller:docs/design/REDESIGN.md", "chronolog:packages/kernel/src/consensus-state.ts", "chronolog:packages/kernel/src/joint-and-saga.ts"]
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

## Height-stratified settlement contracts, exact `links`, and takeover safety

Every clock—whether the default single sequencer, a Raft/Tendermint committee, or an external notary—is an on-log **settlement contract** verified by ordinary Datalog authority rules (`@chronolog/kernel` `consensus-state.ts`):

- **Height-stratified verification:** Because contracts, committees, thresholds, and rule-set bindings live in the authority domain, statement `h + 1` is always verified against the authority state settled strictly at height `h` (under the rule set pinned at `h`) before ingesting its prolly-tree `delta` into state `h + 1`. There is no circular fixpoint, and prolly-tree deltas remove fixed input-count/payload ceilings while keeping statements compact.
- **Exact committed dependency `links`:** Every settlement statement commits `links` naming the exact dependency cut for its batch—the authority statement plus any activated local-domain view cuts and imported cross-log positions—subject to deterministic `maxLinkLagMs` freshness checks over signed clock times. Within a batch, facts apply in deterministic delta order; on replay, historical settled commands always run against the exact dependency cut committed at their height (staying pending if evidence is missing rather than substituting a different cut). Domains choose either **linked** authority (default for sequenced domains) or **co-settled** authority (default for committee domains, where the committee settles authority statements in its own deltas and refuses an equivocating authority clock, plus an opt-in censorship-resistant co-settled mode).
- **Governed and timed takeover with monotonic recovery fences:** Every contract carries a `takeover` clause so a dead sequencer cannot permanently wedge a log:
  - *Governed takeover:* M-of-N named administrators sign a successor epoch at their verified height.
  - *Timed takeover (opt-in):* After a locally observed quiet period `T` (a signer policy, hours by default), a named standby may sign a successor epoch.
  - *Monotonic recovery fences:* Revoking a recovery principal (standby or administrator) advances a monotonic **recovery fence** in the authority domain. Any verifier that has observed a statement advancing the fence or revoking signer `S` rejects takeovers signed by `S` anchored at earlier heights, preventing revoked recovery keys from self-resurrecting.
  - *Competing-takeover halt:* Two valid conflicting takeover statements anchored from the same pre-takeover epoch halt advancement as an explicit **takeover conflict** (never silently resolved by arrival order), requiring a higher-threshold governed recovery or out-of-band pin.
- **Committee finality protection:** Committee contracts (Raft or Tendermint) that release irreversible effects prohibit any weaker recovery path from superseding a certified prefix (`protectCertifiedPrefix`); governed recovery is allowed only if the committee is permanently dead and strictly at or above the highest certified height.
- **Supersession vs. same-epoch equivocation:** Two conflicting statements signed by the **same epoch's committee** at the same height stop advancement as cryptographic **equivocation evidence** (which rules can auto-revoke). By contrast, when a valid takeover bumps the epoch, old-epoch statements above the takeover height are marked **superseded** and a returning partitioned primary must join the new epoch rather than being falsely framed and slashed for equivocation. Every `prefix` capture explicitly names its contract's fault model (BFT/Raft committee finality vs. single-sequencer finality conditional on sequencer honesty and non-takeover).

## Coordinate multi-log joint facts and sagas

Within one log, a fact's command parts write one domain only (`cross_domain_write`). When an invariant spans two logs, choose the coordination primitive that matches their clocks and key sharing (`@chronolog/kernel` `joint-and-saga.ts`):

- **Shared clock — multi-log joint facts:** When domains in two logs share one settlement contract (same sequencer or committee, governed jointly by both logs' rules), a joint fact settles at one position in both under three explicit modes:
  1. **Admission-atomic:** Acceptance depends only on each log's authority at that position; both logs accept or both reject together at settlement.
  2. **Coupled fold execution:** Participants holding both domains' keys and state (hosted together via `ApplicationSpace` sessions sharing a clock) run a coupled multi-domain transaction coordinator for single-step atomic fold execution.
  3. **Deterministic two-phase commit (mutually blind folds):** When acceptance depends on fold outcomes across logs that do not share keys or state (for example, balance checks in two private ledgers), a unique transaction ID triggers a **prepare** step in each log where emitting `ready` acquires a durable **reservation/lock** preventing concurrent local spends. An authority rule commits irrevocably once both logs' `ready` lookup views are settled and verified before shared-clock deadline `K`; otherwise it aborts irrevocably at `K` and releases reservations. Progress holds whenever the shared clock advances.
- **Different clocks — on-log sagas:** When logs run on independent clocks, use the standard on-log **saga** library (prepare, commit, and compensate effects imported across logs under each log's own rules). Sagas guarantee eventual completion or explicit compensation without falsely claiming cross-clock atomicity.

## Use the application's pinned settlement contract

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
settled capture via `createSessionEffects()` + `createEffectDispatcher()`
(`@tendriller/core/collaboration/effects` or `@chronolog/peer-session/effects`).
On Tendriller private pages (`privateLog: true, privateReducers: true`),
`createPageGenesis` keeps the sealed effect release binding and its reducer seal
in public genesis automatically while keeping your domain reducers private:

```js
import {
  effectReleaseProgram,
  createSessionEffects,
  createEffectDispatcher,
  effectPayloadDigest,
} from '@tendriller/core/collaboration/effects';

const fx = effectReleaseProgram({
  format: 'chronolog-effect-program/v1',
  source: { topic: 'orders', query: 'intention' },
  capability: 'administrator',
  destinations: ['provider'],
});
// Spread ...fx.imports / ...fx.topics / seals: fx.seals with executionEnvironment: 'on-log' and consensus.
const effects = createSessionEffects(session);
const checked = await effects.release(effectId);
if (checked.kind === 'released') {
  await dispatcher.execute({ release: checked.release });
}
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

On a page log the sequencer settles every write, and `tendril admission schedule` answers
`session_command_replaced`: read an operation's `finalized` state with `tendril operation <id>`.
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
it with the same `$admission.admit()`. On a page log, `tendril admission close|notarize|submit`
answer `session_command_replaced`: the log's sequencer settles each write, and
`tendril operation <id>` shows when it is final. A new device can start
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
