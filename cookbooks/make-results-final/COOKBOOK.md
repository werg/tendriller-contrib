---
id: "make-results-final"
title: "Make bookings, checkouts and payouts final while editing stays offline"
summary: "Distinguish a write that shows locally from one the log's anchors made final; release irreversible effects from the final prefix or give agents offline allowances to match the decision."
group: "Data and state"
tags: ["settlement", "finality", "anchors", "crdt", "ledger", "allowances", "agents", "effects"]
choices: ["Show the local outcome or wait for a final one", "Release an external effect only from the log's final prefix", "Offline Escrow CRDT allowances via chronolog/accounts instead of a final check per spend"]
capabilities: []
evidence: "explained"
related: ["choose-page-governance", "safeguard-invariants-and-preview-edits", "fork-workspaces-and-processes"]
sources: ["tendriller:docs/TIME_AND_FINALITY.md", "tendriller:docs/tutorial/shared/ui/finality.mjs", "chronolog:packages/materializer/src/std/programs/accounts.mjs", "chronolog:docs/CRDT_CONTRACT.md", "chronolog:packages/peer-session/src/effect-release.ts", "chronolog:packages/peer-session/src/effect-delivery.ts", "chronolog:docs/FINALITY.md", "chronolog:packages/peer-session/src/log-anchors.ts"]
---

# Make bookings, checkouts and payouts final while editing stays offline

Shared state normally stays revisable: a device that comes back online with an
older offline edit can still change the outcome. That is right for notes and
lists, and wrong for a room booking, an equipment checkout or a payout, where at
some point the result must be settled. This cookbook keeps local authoring usable and selects explicit evidence for
the property that must be settled.

First name the property that must remain stable: selected inputs, their order,
a command outcome, or permission to release an external effect. A final prefix
alone is insufficient when the outcome still reads a changing retrospective
authority view. A confirmed booking needs finality covering every dependency that
can change its interpretation. A payout additionally needs an accepted release
obligation and an idempotent destination or a reconciliation procedure.

Use a supported profile with verified coverage for the requested property. A
missing signer, key, state page or freshness condition stays pending or
unsupported; it must not be presented as a business rejection or a confirmed
result.

## Decide what the log's anchors settle

Every fact sorts by `(authorTime, factId)`: the author signs its own time, and no
service sets the order. A write shows at once from the local fold
(`op.materialized()`), and a normal page flow never waits for finality.

Finality is evidence from the signers the log names in its genesis. A signer
publishes votes listing the entries it holds. An entry is final once its
signers move `quietMs` past its author time with the entry listed; an offline
write that missed that window is automatically rewritten with a fresh author
time unless it carried an explicit `authorTimeMs` or would undo newer work, in
which case it ends as `late` and can be re-submitted via `operations.retry(operationId)`.
By default a Tendriller page's host signs on its own clock, so finality does not
stall while the owner is offline; a page set to `owners` before its log exists is
anchored by its owner and admin devices instead
(see [Time and finality](https://github.com/werg/tendriller/blob/HEAD/docs/TIME_AND_FINALITY.md)).
The host can stall finality or refuse a fact by not listing it in time. It cannot
reorder, alter or forge facts.

Check the final outcome (`op.finalized()`, `app.whenFinal(domain)`), not just
local materialization or outbox status, before confirming a booking. Final
settles the fold's accepted prefix; it proves neither that the signers disclosed
every input nor that a payout was delivered.

## Coordinate across logs

Within one log, a fact's command parts write one domain only (`cross_domain_write`). Chronolog has no cross-log atomic commit: when an invariant spans two logs, have one log import the other's settled, verified view (a foreign import cut) and decide under its own rules, or release an effect from one log's accepted write and record the other log's outcome as a new write there. Each step is final in its own log; nothing claims atomicity across clocks.

## Release an irreversible effect

For an irreversible delivery, record the release decision in the owning
application and read it from the log's final prefix. The page program names the
effect with `ctx.effectId(slot)` and records its intention, `bindLogEffects(app, config)` binds and seals the
effects program beside it (the config is its binding's `ctx.config`), and
releases come from the final prefix (`@chronolog/peer-session/effects`; Tendriller's own
`@tendriller/core/collaboration/effects` module and its `createEffectDispatcher`
are gone):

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
destination shares a transactional store).

## Show each operation's status calmly

Label an operation's status with the one finality vocabulary the page chat also
uses: the starter's `FINALITY`, `finalityOf(status, inspection)` and
`mountFinality(container, state)` (`@tendriller/kit/ui/finality`) cover a write
from saving to settled.

| State | Meaning | Label |
| --- | --- | --- |
| `local` | Authored and stored on this device only. | Saved here |
| `synced` | The page accepted it; an earlier offline change can still be ordered before it. | Synced |
| `settled` | Final: the log's anchors closed its author time with it listed. | Settled |
| `superseded` | An earlier change took precedence, so this one did not apply. | Superseded |
| `rejected` | The page refused it, or a pinned/conflicting write arrived `late` (no signer listed it within `quietMs`). | Not applied |

Show "Saved here" until the write is settled; a pending write is not a
rejection. A `late` fact must be written again with a fresh author time, so keep
the person's draft until then.

## Give agents offline allowances instead of a final check per spend

When several agents or kiosks draw from one budget or stock pool, bind a topic
to Chronolog's `chronolog/accounts` program and reserve an allowance for each
holder. A holder spends offline without waiting for finality per spend and cannot
overspend its reservation. Tendriller ships no helper for this; call the
program's commands directly:

```js
const accounts = (session, command, args) =>
  session.write('accounts', command, { command, arguments: args });

const allowanceId = crypto.randomUUID();
const agentPrincipalId = agentSession.id; // 64-hex (32-byte) principal ID, not the raw 3,904-hex public key
const grant = await accounts(adminSession, 'grantAllowance', {
  allowanceId, fromAccount: 'treasury', grantee: agentPrincipalId, amount: 2000,
});
if ((await grant.materialized()).outcome !== 'accepted') throw Error('Allowance not granted');

const spend = await accounts(agentSession, 'spendFromAllowance', {
  allowanceId, toAccount: 'api-vendor', amount: 450, memo: 'Search batch',
});
const { outcome, rejectionCode } = await spend.materialized();
```

List a holder's allowances with the `allowances` query (`{ grantee }`) and
reclaim an unused remainder with `reclaimAllowance`. An external payment
still needs a confirmed (`finalized`) prerequisite and an idempotent effect
protocol; an allowance bounds the amount, not the delivery.

## Verify

1. Author on two disconnected devices and confirm both operations are folded
   after they merge, in authored order.
2. Hold a write with an explicit `authorTimeMs` back from every signer past `quietMs` and confirm it reports
   `late` rather than accepted, and that the original draft is still available via `operations.retry(operationId)`.
3. Confirm an external effect is released only after its intention is final, and
   that retrying delivery with the same effect ID does not deliver twice.
4. Spend an allowance to zero offline and confirm the next spend is rejected
   locally before any reconnect.

## Verified cross-log sharing

Cross-log observations remain provisional over authenticated finite coverage. An anchor statement or a checkpoint signature cannot substitute for replay or proof verification, and discovering additional source history can invalidate an observation even after target-local checkpointing. Use explicit settlement semantics before irreversible external effects. See [share verified information](https://github.com/werg/tendriller/blob/HEAD/docs/INFORMATION_SHARING.md).

A `posix/v1` [WASI process proof](https://github.com/werg/chronolog/blob/HEAD/docs/WASI_PROCESS_PROOFS.md) establishes a single command run's computation over its explicit inputs, not globally complete log history or finality. New evidence still requires union reconciliation and can invalidate a provisional state.

An exact-recipient invitation capsule does not finalize authorization or retract secrets already disclosed. Pending key-receipt permission is separate from target membership; native source revocation and newly learned evidence can invalidate either. Treat successful offline self-admission as provisional and preserve exposure evidence until fresh key rotation removes the risk.

A group with an outstanding removal rotation rejects new writes under the suspended epoch. A holder can complete the rotation independently of the log's anchor statements.
