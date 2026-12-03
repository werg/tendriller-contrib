---
id: "share-verified-information"
title: "Share verified information between logs"
summary: "Connect independent logs using ML-DSA signed replay or pinned device-authorization proofs, with explicit disclosure, coverage and revocation semantics."
group: "Keep work dependable"
tags: ["sharing", "privacy", "admission", "peers", "proofs"]
choices: ["Disclose a replay witness or use the fixed private device proof", "Display a result or maintain a revocable permission", "Deliver evidence directly or through a retrying bridge"]
capabilities: []
evidence: "explained"
related: ["run-a-peer-application", "choose-page-governance", "encrypt-rows-and-scale-group-keys", "boot-and-reconnect-private-pages"]
sources: ["chronolog:docs/SHARING.md", "chronolog:docs/VERIFICATION.md", "chronolog:docs/POST_QUANTUM_CRYPTOGRAPHY.md", "chronolog:tools/verify-crypto.mjs", "chronolog:packages/verify/src/observation-coverage.test.ts", "chronolog:packages/verify/src/observation-reconciliation-work.test.ts", "chronolog:packages/verify/src/observation-maintenance.test.ts", "chronolog:packages/verify/src/observation-publication-retention.test.ts", "chronolog:specs/tla/PrivateProjectionCoverage.tla", "chronolog:packages/peer-session/src/observations.ts", "chronolog:packages/peer-session/src/sharing.ts", "chronolog:proofs/device-registry/README.md", "chronolog:proofs/device-registry/qualification.json", "tendriller:docs/design/VERIFIABLE_INFORMATION_SHARING.md", "tendriller:scripts/examples/verified-sharing.mjs", "tendriller:server/src/cloud-participants.ts", "tendriller:server/test/observations.public.test.ts"]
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

Background maintenance remembers newer verified evidence received during an
active reconciliation and follows it with another pass when the inputs change.
A settled context prevents an obsolete follow-up pass, and closing the session stops
further scheduling. An unavailable witness or failed replay is not retried in an
immediate loop without changed evidence. Keep showing unresolved permissions as
pending until the accumulated coverage has been verified and materialized.

Session-managed observation operations retain the required CAS graph until the
exported/shared packet is fully copied or received evidence is durably
materialized. Verification retains its inputs through the verdict; failed or
transient work releases its temporary hold. Concurrent collection therefore
cannot remove half-published evidence during these operations. Custom CAS
publishers must manage their own publication lifetime using the
[shared-store collection rules](../boot-and-reconnect-private-pages/COOKBOOK.md#keep-cas-safe-across-logs-and-tabs).
Retention protects availability; it grants neither read access nor authority.

A short-lived hosted participant needs the retained observation evidence as well
as the public operations and CAS nodes. Tendriller passes its verified fact
records into each cloud participant session, where Chronolog checks them again
while materializing authority. Copying CAS bytes alone does not establish an
observed grant. Newly learned evidence returns through the host's ordinary
verified sync store even when the session authored no operation. The real Worker
regression checks that both the blind host and the hosted participant recognize
a valid grant, that a session can retain revocation evidence which removes its
own authority, and that revocation survives restart and prevents reopening.

## Private device-authorization proofs

Use `risc0-device-registry/v2` for the fixed `device-authorized` predicate when its source history must remain private. The guest verifies ML-DSA-65 signed registry operations and binds the source, exact target, complete ML-DSA and X-Wing public keys, sorted operation coverage and Boolean result. A false result still teaches the receiver its source coverage. Other JSON-path and query projections use strict replay; arbitrary SQL, QuickJS and recursive private proofs require separate qualified profiles.

The fixed registry has one immutable administrator and at most 64 ever-issued scoped entries, including permanent tombstones. An add fixes the target/device/wrap key; removal cannot be undone by redelivering an old grant.

The receiver pins the program, verifier and proof-system roots locally. It accepts a fully resolved succinct STARK, with no Groth16 wrapper, fake receipt or publisher-selected verifier. The checked-in proof fixtures are independently verified natively and in Node, Chromium and workerd. Verification has a two-million-unit fuel ceiling, a 16 MiB WASM memory maximum, a 1 MiB receipt cap and a 32 KiB journal cap. Public certificate and disclosure metadata is separately capped at 65,536 encoded JSON bytes before parsing. Workers use the matching statically imported metered verifier through trusted host configuration; receiving a module or hash from a peer never establishes that trust.

Proof generation is CPU-intensive and produces private execution checkpoints; transmit only the public receipt, journal and required verification material. The 128-operation parser bound is not a promise of practical generation latency. The STARK's security assumptions are independent of ML-DSA-65: the proof does not inherit the signature scheme's category-3 strength. See the pinned profile's [source and qualification record](../../SOURCES.md) for the actual parameters, artifact identities, runtime measurements and upstream qualifications.

The witness is omitted, but source and target identities, both public keys, operation IDs/count and the result remain public. A proof does not hide previously disclosed history or make an openly retrievable log private. Target governance must still enforce the source's disclosure grant, local admission policy and all accumulated coverage. An older valid receipt cannot restore a permission after a newer signed revocation is learned.

The [installed-package proof check](checks/README.md) verifies both genuine
projection/admission fixtures through public dynamic and static APIs, publishes
certificates into public CAS and verifies them again from a cold public closure.
Its report binds the exact clean archive, source tree, consumer and fixture
hashes. The pinned-siblings CI job checks those source identities again.

## Verify the whole lifecycle

Tendriller's `node scripts/examples/verified-sharing.mjs` runs a three-log public-package example: separate device authority and project exports feed a Home view, producers stop before verification, a cold peer reconstructs the result, and later evidence retracts a dependent note without disturbing the independent project observation.

- Deliver the same valid packets in different orders, including incomparable frontiers; reconcile and compare target revisions.
- Remove or revoke a source grant, deliver the evidence after a target write, and check that effective permissions and dependent state retract.
- Redeliver an old valid proof and confirm that it cannot resurrect permission.
- Cold-boot a target from retained facts and CAS; check blind-host and participant agreement.
- Verify rotation debt after key exposure. Reusing an old shared custody secret cannot safely restore access to fresh epochs.
- Stop the bridge, work offline, then reconnect and deliver every retained update. Label availability limits honestly.

The initial replay profile is bounded to root logs with open source replay context, at most 1,024 signed operations and 16 MiB history, metered execution, and a single source hop. Sharing-dependent snapshots retain evidence but require signed history before adoption. General recursive composition and arbitrary private proof programs need additional qualified profiles.

The maintained verification suite checks that duplicated or reordered evidence cannot
restore a permission after source-wide revocation knowledge, and that contradictory
results over equal coverage are rejected. A controlled concurrent-reconciliation
regression checks that completion waits for the target to materialize verified
evidence before synchronous authority reads. Another holds an active pass while
genuine signed history advances, then checks automatic recovery of a still-valid
grant while a removed device remains denied; companion cases check close
cancellation and unchanged-input retry suppression. The bounded private-projection model learns
coverage even when a verified predicate is false; a mutation check requires forgetting
that knowledge to produce a counterexample. These checks cover admission logic, not
cryptographic soundness by themselves. Run the separate proof-verifier, cross-host
determinism, Lean and symbolic crypto checks. Use `pnpm verify:crypto --require-tools`
for qualification: every native model must succeed; missing tools, counterexamples and
inconclusive results fail. The symbolic models remain abstractions of protocol behavior.
