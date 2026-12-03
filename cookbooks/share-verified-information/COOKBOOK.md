---
id: "share-verified-information"
title: "Share verified information between logs"
summary: "Connect independent logs using post-quantum signed replayable exports, with explicit disclosure, coverage and revocation semantics."
group: "Keep work dependable"
tags: ["sharing", "privacy", "admission", "peers", "proofs"]
choices: ["Disclose a replay witness or wait for a qualified private proof profile", "Display a result or maintain a revocable permission", "Deliver evidence directly or through a retrying bridge"]
capabilities: []
evidence: "explained"
related: ["run-a-peer-application", "choose-page-governance", "encrypt-rows-and-scale-group-keys", "boot-and-reconnect-private-pages"]
sources: ["chronolog:docs/SHARING.md", "chronolog:docs/VERIFICATION.md", "chronolog:docs/POST_QUANTUM_CRYPTOGRAPHY.md", "chronolog:tools/verify-crypto.mjs", "chronolog:packages/verify/src/observation-coverage.test.ts", "chronolog:packages/verify/src/observation-reconciliation-work.test.ts", "chronolog:specs/tla/PrivateProjectionCoverage.tla", "chronolog:packages/peer-session/src/observations.ts", "chronolog:packages/peer-session/src/sharing.ts", "chronolog:proofs/device-registry/README.md", "tendriller:docs/design/VERIFIABLE_INFORMATION_SHARING.md", "tendriller:scripts/examples/verified-sharing.mjs", "chronolog:docs/STORAGE_UPGRADES.md", "chronolog:packages/peer-session/src/observations-options.test.ts", "tendriller:session/native.mjs"]
---

# Share verified information between logs

Use observations when one Chronolog needs a limited result from another and every receiver must check its legitimacy independently. A publisher, host or signer cannot vouch for the computation. Source governance decides what facts and exports exist; target governance decides what they permit locally.

## Connect a replay export

```js
const projection = { kind: 'query', topic: '$directory', input: { kind: 'summary' } };
await source.observations.defineExport({
  name: 'summary', projection, recipients: [target.logId], disclosure: 'full-replay',
});
await target.observations.connect({
  name: 'directory', source: source.logId, projection, exportName: 'summary',
});
await target.observations.receive(await source.observations.share('summary', target.logId));
const result = await target.observations.get('directory');
```

A small projection does **not** make its replay witness private. This profile reveals the complete public verification closure, including control history, code and relevant CAS data. Private logs may export their public control partition. Do not export sensitive application history through this path.

For continued delivery, use `followObservation({source, target, exportName: 'summary', onError})` from `@chronolog/peer-session`. Await `ready`, observe errors, and call `close()` when the bridge ends. Imported evidence then synchronizes among target participants normally. Neither endpoint has to trust the bridge to compute correctly.

The methods returning an application operation (`trustDevices`, `revokeDevice`,
`admitDevice`, `connect`, `disconnect`, `defineExport` and `withdrawExport`) accept
`{ operationId, authorTimestampMs }` as an optional second argument. Keep the
operation ID across an uncertain reply, then inspect or retry that same operation.
By default, native owner attachments scope these IDs to the caller's binding, including
automatically generated IDs. `authorizeDevice` returns a proof packet rather than
an operation handle and has a different result contract.

## Consume a maintained condition

A reducer may query the configured `$observations` relationship or call `ctx.observe(sourceId, projection)`. Require verified status and the expected value; relationship queries also enforce target enablement and source disclosure. A newer source history can retract permissions and dependent target writes. Display pending or reconciling status instead of keeping a stale result as current authority.

Coverage joins across all observed projections of a source. Incomparable input sets require union replay or a new proof over their union. An older valid proof cannot overwrite knowledge of newer history. Identical authenticated evidence and held target history produce identical results, independent of delivery order; permanently withheld evidence cannot be discovered by this protocol.

After receiving newer evidence, await `target.observations.reconcile()` before
reading synchronous membership or making an authority-sensitive decision. The
call waits for pending target materialization even when another reconciliation
has already supplied sufficient verified evidence. Check its `pending` count and
the resulting permission: settling known evidence can restore a still-valid
grant or remove a revoked one. Completion does not discover withheld source
updates or grant authority while a projection remains unresolved.

## Private proof qualification

Use strict replay for current observations. The optional device-registry proof backend is disabled pending post-quantum qualification. The previous `risc0-device-registry/v1` guest and receipts certify classical signing and wrapping semantics; the current runtime rejects those proofs. Relabeling an artifact cannot establish ML-DSA-65 or X-Wing predicates.

The experimental v2 guest source verifies ML-DSA-65 with the fixed FIPS context, full-sized keys and bounded execution. Native reference and guest replay checks are useful implementation evidence, but they do not qualify a private proof. Enabling the backend requires complete new receipts, pinned program/verifier binaries, proof-system parameter review, bounded verification fuel and memory measurements, and independent browser/Worker qualification. Unsupported proof evidence never grants permission. Until that work is complete, avoid exporting a replay witness whose public verification closure contains sensitive information.

## Verify the whole lifecycle

Tendriller's `node scripts/examples/verified-sharing.mjs` runs a three-log public-package example: separate device authority and project exports feed a Home view, producers stop before verification, a cold peer reconstructs the result, and later evidence retracts a dependent note without disturbing the independent project observation.

- Deliver the same valid packets in different orders, including incomparable frontiers; reconcile and compare target revisions.
- Remove or revoke a source grant, deliver the evidence after a target write, and check that effective permissions and dependent state retract.
- Redeliver an old valid proof and confirm that it cannot resurrect permission.
- Cold-boot a target from retained facts and CAS; check blind-host and participant agreement.
- Upgrade real pre-ownership device stores within the current ML-DSA/X-Wing
  suite. Complete authenticated caches retain their observation and execution
  graphs; missing or stale caches must preserve bytes and report recovery instead
  of silently dropping evidence. Classical profiles remain unsupported and must
  also retain their original bytes after rejection.
- Verify rotation debt after key exposure. Reusing an old shared custody secret cannot safely restore access to fresh epochs.
- Stop the bridge, work offline, then reconnect and deliver every retained update. Label availability limits honestly.

The initial replay profile is bounded to root logs with open source replay context, at most 1,024 signed operations and 16 MiB history, metered execution, and a single source hop. Sharing-dependent snapshots retain evidence but require signed history before adoption. General recursive composition and arbitrary private proof programs need additional qualified profiles.

The maintained verification suite checks that duplicated or reordered evidence cannot
restore a permission after source-wide revocation knowledge, and that contradictory
results over equal coverage are rejected. A controlled concurrent-reconciliation
regression checks that completion waits for the target to materialize verified
evidence before synchronous authority reads. The bounded private-projection model learns
coverage even when a verified predicate is false; a mutation check requires forgetting
that knowledge to produce a counterexample. These checks cover admission logic, not
cryptographic soundness by themselves. Run the separate proof-verifier, cross-host
determinism, Lean and symbolic crypto checks. Use `pnpm verify:crypto --require-tools`
for qualification: every native model must succeed; missing tools, counterexamples and
inconclusive results fail. The symbolic models remain abstractions of protocol behavior.
