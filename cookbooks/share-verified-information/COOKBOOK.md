---
id: "share-verified-information"
title: "Share verified information between logs"
summary: "Connect independent logs using post-quantum signed replayable exports, with explicit disclosure, coverage and revocation semantics."
group: "Keep work dependable"
tags: ["sharing", "privacy", "admission", "peers", "proofs", "witness", "createWitness", "verifyExecutionWitness"]
choices: ["Disclose a replay witness or wait for a qualified private proof profile", "Display a result or maintain a revocable permission", "Deliver evidence directly or through a retrying bridge"]
capabilities: []
evidence: "explained"
related: ["run-a-peer-application", "choose-page-governance", "encrypt-rows-and-scale-group-keys", "boot-and-reconnect-private-pages"]
sources: ["chronolog:docs/WITNESSES.md", "chronolog:packages/verify/src/live-session-witness.test.ts", "chronolog:packages/peer-session/src/proofs.ts", "tendriller:docs/SECURITY_VERIFICATION.md", "tendriller:server/src/control/mirror.ts", "tendriller:server/migrations/0022_control_mirror_revision.sql", "tendriller:server/test/control-mirror.public.test.ts", "tendriller:server/test/control-mirror-chaos.public.test.ts", "chronolog:specs/tla/ControlMirrorDelivery.tla", "chronolog:specs/tla/SequenceProofComposition.tla", "chronolog:docs/SEQUENCE_PROOFS.md", "chronolog:proofs/sequence/README.md", "chronolog:docs/SHARING.md", "chronolog:docs/VERIFICATION.md", "chronolog:docs/POST_QUANTUM_CRYPTOGRAPHY.md", "chronolog:tools/verify-crypto.mjs", "chronolog:packages/verify/src/observation-coverage.test.ts", "chronolog:packages/verify/src/proof-authority-qualification.test.ts", "chronolog:packages/materializer/src/observations.ts", "chronolog:packages/materializer/src/std/programs/outbox.mjs", "chronolog:packages/materializer/src/observation-outbox-verifier.ts", "chronolog:packages/verify/src/outbox-observation.test.ts", "chronolog:packages/verify/src/observation-interpretation.test.ts", "chronolog:packages/peer-session/src/observation-errors.ts", "tendriller:server/src/control/engine.ts", "tendriller:server/src/sync-store.ts", "tendriller:server/test/control-replay.public.test.ts", "chronolog:packages/verify/src/observation-reconciliation-work.test.ts", "chronolog:specs/tla/PrivateProjectionCoverage.tla", "chronolog:packages/peer-session/src/observations.ts", "chronolog:packages/peer-session/src/sharing.ts", "tendriller:docs/design/VERIFIABLE_INFORMATION_SHARING.md", "tendriller:scripts/examples/verified-sharing.mjs", "chronolog:docs/VERIFIED_SHARING.md", "chronolog:packages/peer-session/src/key-groups.ts", "chronolog:packages/peer-session/src/authority.ts", "chronolog:packages/verify/src/home-recovery.test.ts", "chronolog:packages/verify/src/peerless-removal.test.ts", "chronolog:packages/protocol/src/receive-bridge.ts", "tendriller:session/home-sharing.mjs", "tendriller:docs/INFORMATION_SHARING.md"]
---

# Share verified information between logs

Use observations when one Chronolog needs a limited result from another and every receiver must check its legitimacy independently. A publisher, host or signer cannot vouch for the computation. Source governance decides what facts and exports exist; target governance decides what they permit locally.

## Connect a replay export

```js
const projection = { kind: 'query', topic: '$directory', input: { query: 'summary', arguments: {} } };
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

For continued delivery, use `followObservation({source, target, exportName: 'summary', onError})` from `@chronolog/peer-session`. Await `ready`, observe errors, and await `close()` when the bridge ends. It uses recipient-bound `prepareExport` packets and incremental CAS hydration, releasing transport holds on completion, cancellation or failure. Imported evidence then synchronizes among target participants normally. Neither endpoint has to trust the bridge to compute correctly.

## Consume a maintained condition

A reducer may query the configured `$observations` relationship or call `ctx.observe(sourceId, projection)`. Require verified status and the expected value; relationship queries also enforce target enablement and source disclosure. A newer source history can retract permissions and dependent target writes. Display pending or reconciling status instead of keeping a stale result as current authority.

Coverage joins across all observed projections of a source. Incomparable input sets require union replay or a new proof over their union. An older valid proof cannot overwrite knowledge of newer history. Identical authenticated evidence and held target history produce identical results, independent of delivery order; permanently withheld evidence cannot be discovered by this protocol.

The session automatically reconciles retained projections when newer evidence
changes their source coverage. For an explicit completion barrier, await
`target.observations.reconcile()` before reading synchronous membership or making
an authority-sensitive decision. The
call waits for pending target materialization even when another reconciliation
has already supplied sufficient verified evidence. Check its `pending` count and
the resulting permission: settling known evidence can restore a still-valid
grant or remove a revoked one. Completion does not discover withheld source
updates or grant authority while a projection remains unresolved.

## Share an exact reviewed query

When the goal is to check a particular application result rather than maintain a cross-log permission, use the actual owner session's `createWitness({ queries })`. Each question has a fixed topic and canonical `{ query, arguments }` input. The source retains one verified live view, captures its exact signed originals, executes the queries and packages the bounded content closure; it does not replay its own history for each export.

The runnable [query witness snippet](../run-a-peer-application/snippets/peer-query-witness.mjs) uses this method and the optional `@chronolog/peer-session/proofs` verifier. Its packed peer consumer independently captures the second peer's expected cut, verifies the complete SQL task-board result, and checks that omitting rows fails. The next qualification run must use archives containing this API; earlier retained reports do not qualify the added scenario.

A receiver selects the expected genesis, revision and exact query list. It authenticates and replays the originals through the same interpreter, reducers and query programs in a closed content store. This establishes the complete result for that cut, including ranges, absence and aggregates. It does not establish freshness or settlement. Use the common on-log settlement frontier separately before treating a result as stable; arbitrary retrospective interpretation may change an old outcome.

A query witness can contain decrypted private originals and private content beyond the displayed result. Export it only to an authorized recipient. Worker attachments need both replication access and unrestricted query access. This profile is replay evidence, not a succinct or zero-knowledge application proof. Ordinary query and materialization paths do no witness collection.

## Private proof qualification

Authority, outbox and application queries use the same pinned execution and complete disclosed replay. An authority witness includes every public fact that can bind a logical request, including rejected ordinary commands; endorsement-only history cannot establish current authorization. An outbox opening binds an ordinary verified sender query and the selected ciphertext's inclusion path. It adds no independent acceptance rule or private-proof claim. The witness can include other ciphertexts and public resources required by that replay.

Use the unified `risc0-sequence/v1` proof profile only for its qualified `signed-updates` and bounded `records` claims. The former authority-only Rust proof profile is removed. Historical authority receipts are negative-test fixtures, not current authorization evidence. General QuickJS/SQLite execution needs a separately qualified private proof profile. Consult the sequence implementation report and Tendriller implementation ledger for exact image identities and measured verification costs. Unsupported evidence never grants permission, and an unavailable private profile does not justify disclosing a sensitive replay witness.

## Verify the whole lifecycle

Tendriller's `node scripts/examples/verified-sharing.mjs` runs a three-log public-package example: a controller-endorsed device grant and a project replay export feed a Home view. Producers stop before verification, a cold peer reconstructs the result, and later verified revocation evidence retracts a dependent note without disturbing the independent project observation.

- Deliver the same valid packets in different orders, including incomparable frontiers; reconcile and compare target revisions.
- Remove or revoke a source grant, deliver the evidence after a target write, and check that effective permissions and dependent state retract.
- Redeliver an old valid proof and confirm that it cannot resurrect permission.
- Cold-boot a target from retained facts and CAS; check blind-host and participant agreement.
- Verify rotation debt after key exposure. A retired group receive bridge cannot supply new target epochs; renewal requires the target administrator's explicit permission for the current source epoch.
- Stop the bridge, work offline, then reconnect and deliver every retained update. Label availability limits honestly.

All replay observations share canonical CAS pages, bounded authentication and execution work, and the same complete-cut interpretation. The transport container permits one million operations; one interpretation cut currently permits 262,144 facts. Execution follows the pinned program's selected order, which can differ from transport order or omit facts while retaining them as authenticated input coverage. Cold verification remains linear; warm reuse requires the identical complete cut and observation context. Composed observations share a verification graph and budgets, and actual verified dependencies determine whether a result remains usable after upstream knowledge changes. Sharing-dependent snapshots retain evidence but require signed history before adoption.

Home uses the general `prepareReceiveBridge` / `exportReceiveBridge` /
`openReceiveBridge` / `acceptReceiveBridge` flow. Its private directory stores
bridge identifiers, never per-page bearer secrets or a shared signing identity.
The target grants specified group-key access to a source epoch; an independently
authorized device signs its own admission and durable key receipts. An unknown
device requires explicit Home controller approval, and replacing an existing
standalone administrator grant retires that grant before conditional admission.
Revocation must not restore the retired independent grant. Routine authorization
and encrypted outboxes work without a ZK prover. Peerless and desktop/phone Home
lifecycle checks exercise these paths; qualification applies only to the exact
source and artifact composition named by a fresh report.

A receive bridge grants key access without adding a shared signing principal to
target membership. Personal Home's access group excludes agents and belongs to
the owner; an organization uses its administrator group with agents excluded.
Controller endorsements govern device authorization separately: any holder of
the access-group key can decrypt the bridged history, even when controller
changes require a quorum. Select both audiences deliberately.

Bridge keys include the actual authenticated backward key chain. Before releasing
ciphertext, record exposure for every reachable ancestor, both for the source
group recipient and for each exact device receiving a rewrapped capsule. The
target verifies the complete exposure closure before installing keys; stripping
ancestor notices must fail. A chain break grants no earlier keys. These bridges
currently require visible-history target groups and reject from-join history.
Source epoch retirement leaves the target's bridge descriptor for audit but
disables delivery and creates rotation debt for exposed keys. It does not erase
previously disclosed plaintext or independently revoke device membership.

Replay exports may omit independent key-exposure facts only when neither replay
nor the projected query reads them. The verifier rejects exposure-dependent
execution, including nested or caught reads, rather than asserting an empty
exposure set. Rotation-debt checks still use the locally retained exposure facts.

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

## Programmable sequence proofs

Use `verifyEvidence` to authenticate source/program evidence before joining its
coverage into persistent source knowledge. A valid but incomparable proof still
contributes evidence; use its result only after its coverage includes the union.
The convenience `verify` method additionally checks an explicit coverage requirement.

The standalone `createSequenceProofVerifier` API verifies a query receipt together
with every matching operation-authentication receipt. The source of truth is the
original signed operation sequence; intermediate state is a proved derivative.
The receiver independently selects the source, program and required coverage.
Authentication proofs are reusable across narrow predicates, aggregates and
records-topic snapshots. A final predicate can hide the underlying aggregate.

`signed-updates` establishes authored content, not source acceptance. Accepted
records use a fixed governance profile. Authority observations execute the
production pinned programs through complete ordinary replay. The records snapshot
profile reconstructs the complete bounded records topic from empty genesis; it
does not certify arbitrary QuickJS/SQLite or full execution-state checkpoints.
Encrypted-operation histories and branch ancestry are outside this profile.

The standalone verifier grants no membership. The observation dispatcher checks
the pinned sequence profile and joins its independently verified coverage; the
target's admission policy decides whether the particular projection grants rights.
Consult Chronolog's sequence proof implementation report for actual receipt,
browser and performance qualification. No coverage root proves that a peer has
seen every operation, and no ZK receipt erases already disclosed information.

The pinned authority program governs device enrollment. `session.authority.endorse`, `trust`, `export` and `join` preserve friendly workflows while endorsement commands share the ordinary request ledger and history admission. Authority policies and their interpretation are sealed by content identity; 64-hex generation commitments identify exact issuance commands. Pinned outboxes name an authority origin (or `self`) and channels. Each delivered message uses the canonical application effect identity derived from its scoped request and message slot, so a fresh transport nonce cannot duplicate it. Exact-recipient private invitation capsules add pending receive permission without member powers, record key exposure before ciphertext publication and permit owner-side self-admission with other participants offline. The sharing specification listed in this cookbook's sources documents current limits.

For histories exceeding one packet, use `authority.prepare(query)`,
`observations.prepare(projection)`, or `outbox.prepare(operation, index)` and
bounded `readNodes(hashes)` transfers. Carry the returned `verification` handle
between `observations.verifyStep(packet, {verification})` calls; keep it through
dependent consumption, then `cancelVerification` in `finally`. `receiveStep`
additionally persists completed evidence and releases its temporary hold. Verify
reciprocal bridge evidence without importing it as a maintained observation, so
transport does not accidentally create a dependency cycle. An empty missing list
means bounded local verification work remains: yield and continue. A
`requires-inputs` result instead identifies the source and missing original fact
IDs. Ask the producer for a replacement certificate with an expanded input cut;
do not fetch those IDs as CAS hashes or keep retrying the same immutable evidence.
`ObservationInputsRequiredError` carries this information through the convenience
APIs in both browser and native packages. Source packets
carry independent `transfer` leases; release each exact lease after acknowledgment
or cancellation. `preparedTransfers()` discovers crash-surviving acquisitions for
explicit cleanup. `export` remains a complete-packet convenience limited to 64 MiB.

Canonical pages support bounded transfer for Home group, receive-bridge and
application queries. Locally verified prefix folds bind the source, program,
complete input cut, observation context and executed prefix; changed inputs or
newly learned revocations invalidate affected reuse. Profile capacity, memory and
work budgets remain explicit. Do not promise unlimited storage or constant cold
verification cost.

## Presenting access requests

Keep ordinary access decisions independent of proof-profile terminology. Home
shows exact signed-history requests as scope-and-permission reviews, with raw
commands in technical details. Progress distinguishes waiting for a manager,
checking evidence, and confirmed access. Closing the requesting window never
pretends to cancel endorsements already recorded. Grant removal can be
requested alongside Home membership removal, but pending quorum votes and
propagation delay remain visible; neither is an atomic cross-log removal.

## Browser device grouping

Home can group separate page keys under one Home browser signing key. The
manager approval includes the association in the exact authority grant (`device`);
names and account membership never merge identities. During page approval, keep
Group this page with this Home browser selected for the local browser; remote
approvals can leave an entry separate. Separate profiles and storage resets are
separate devices; this is not physical hardware attestation.

Remove browser group uses quorum-approved `retireDevice`. Retirement disables
all grouped grants, including future issues to the retired identity and grants
carried through manager rotation. Reconnection needs a new Home browser identity.
Pending manager approvals and disconnected targets remain visible. Independent
page grants and already-downloaded content cannot be removed by this action.
The Home member-list action also removes Home membership; the connected-page
list can retire page access directly. Earlier ungrouped entries are not silently
associated. Any future private execution proof must qualify the exact current
program and verifier with fresh receipts.

## Proof fixture qualification

Actual-receipt tests pin a coherent fixture bundle and its compiled verifier by
hash. Receipts qualified against that verifier do not qualify subsequently
changed guest source. Rebuilding supported proof programs requires new image pins
and fresh receipts; never mix independently regenerated witness metadata with
older linked receipts. Historical authority receipts remain rejection fixtures
after retirement of that proof profile.

## Maintained source policies

Target source policies are maintained decisions: changing a role ceiling remaps existing conditional memberships, and withdrawing a source or capability removes them. Explicit capability maps are closed and do not inherit an implicit `member` fallback. Public Home enrollment uses a connection request ID so uncertain retries reuse one operation while a later connection can enroll again.

When linking to a Home with recovery enrolled, verify the recovery recipient derived from the source's pinned `$authority` recovery enrollment. Its enrollment stays stable when an ordinary Home device is removed. Receiving target group keys also requires a live grant to the exact device and page.

## Same-log authorization

Local authority consumers query the pinned `$authority` component under the captured interpretation context. Local inbox delivery likewise queries its sender program directly. Neither imports a certificate of its own history, so Home recovery, local admission and self-delivery avoid circular exports. Foreign logs require independently verified full replay evidence. Private self-admission establishes membership before retaining recipient lockboxes, with stable handles for both operations so one user intent survives a lost reply.

A sync batch contains independent facts. Unverified evidence is refused individually while unrelated valid signed operations can commit. A storage failure after evaluation restores the uncommitted replica before the next push.


## Verify delivery failures as well as replay

Host control metadata uses one durable, revisioned intent for public-read,
private-log and Paranoid flags. A remote write cannot replace a newer revision,
and an acknowledgment can retire only its own intent. The intent commits with
the signed facts; an actual SQL failure must roll both back. Lost replies leave
retryable work across restart. This derived host mirror grants no application rights.

Use the bounded model and its deliberately weakened variants together with the
real D1/DO seeded schedules. Check reversed completions, duplicate requests,
lost acknowledgments, aborted transactions, memory loss and eventual convergence
after network healing. The finite model assumes eventual delivery and does not
promise revocation during a permanent partition or retract cached plaintext.
See [verification boundaries](https://tendriller.dev/docs/SECURITY_VERIFICATION.md).

A provisional snapshot view is a UI convenience, never sharing evidence.
Observations, outbox messages, proof inputs and derived exports continue to use
independently verified computation. See [responsive boot](../boot-and-reconnect-private-pages/COOKBOOK.md#verify-snapshots-against-original-operations).
