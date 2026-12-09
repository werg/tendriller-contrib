---
id: "encrypt-rows-and-scale-group-keys"
title: "Encrypt topics and rows with key groups, and scale group rotation"
summary: "Give confidential topics their own envelope key group, seal individual SQL rows to private groups enforced by chronolog/rls, require ML-KEM-768 key distribution and choose padding for metadata privacy, and keep rotations of large groups small with CAS lockbox sets."
group: "Access and identity"
tags: ["encryption", "key-groups", "rls", "treekem", "post-quantum", "privacy"]
choices: ["Separate private log vs envelope key group vs private group row boxes vs sealFor()", "Flat lockboxes (inline or CAS lockbox sets) vs Key-Tagged TreeKEM (distribution: 'tree')", "Mandatory ML-KEM-768 with optional padded anonymous envelopes"]
capabilities: []
evidence: "explained"
related: ["choose-page-governance", "manage-sensitive-data", "collect-private-responses", "setup-social-recovery", "seal-rules-and-enforce-invariants"]
sources: ["tendriller:docs/MEMBERSHIP.md", "tendriller:session/groups.mjs", "tendriller:session/log-groups.mjs", "tendriller:docs/tutorial/shared/helpers/visibility.mjs", "chronolog:packages/peer-session/src/group-policy.ts", "chronolog:packages/peer-session/src/topic-names.ts", "chronolog:docs/CRDT_CONTRACT.md", "chronolog:docs/POST_QUANTUM_CRYPTOGRAPHY.md", "chronolog:docs/SUBLINEAR_GROUP_ROTATION.md", "chronolog:packages/materializer/src/std/programs/groups.mjs", "chronolog:packages/peer-session/src/key-groups.test.ts", "chronolog:packages/peer-session/src/lockbox-set.ts", "chronolog:packages/peer-session/src/large-groups.test.ts", "chronolog:docs/PERFORMANCE.md", "chronolog:docs/SHARING.md"]
---

# Encrypt topics and rows with key groups, and scale group rotation

A private page (`privateLog: true`) keeps the host out of its data. Many
workspaces also need boundaries inside one page: HR notes only two people may
read, a confidential deal room, facilitator-only survey answers, or a large team
whose key rotations should stay small. Chronolog uses one model for all of
these: the **key group**. Every distributed key belongs to a group, and the
standard module `chronolog/groups` validates every rotation, grant and lockbox.

## Use the application cryptography contract

Every application identity signs with ML-DSA-65. Every recipient has one
mandatory pure ML-KEM-768 `wrapKey`. Native wrapping contains no curve or RSA
component, including when a group's `minSuite` is omitted. External standards
adapters retain their separately documented classical trust boundaries.

| Value | Bytes | Hex characters |
| --- | ---: | ---: |
| ML-DSA-65 participant public key | 1,952 | 3,904 |
| ML-DSA-65 signature, including `mailboxTag` | 3,309 | 6,618 |
| ML-KEM-768 public `wrapKey` | 1,184 | 2,368 |
| ML-KEM-768 encapsulated key | 1,088 | 2,176 |
| Log/content hash or symmetric key | 32 | 64 |

Use the SDK's public validators and constants for wire data. Participant
identities remain complete public keys in rosters, operation authors, SQL
`actor()`, authorization and map keys. A short display label or hash must not
replace the authenticated identity. Signing uses fresh randomness; retain the
original signed operation and retry those exact bytes after an uncertain reply.
Keep private signing handles and ML-KEM-768 secrets in the owning device store.

This changes application cryptography only. OAuth, external JOSE, WebAuthn,
Web Push and TLS/DTLS retain their own authentication and transport rules.
Choose admission policy with those trust anchors in mind. The current
Chronolog [cryptographic inventory](https://github.com/werg/chronolog/blob/codex/post-quantum-cutover/docs/POST_QUANTUM_CRYPTOGRAPHY.md)
describes the scope and independent qualification required before deployment.

## Pick the boundary

| Need | Mechanism | Who can read | What the host sees |
| --- | --- | --- | --- |
| Separate audience and metadata | Another `privateLog: true` page | That page's `$admission` readers | A separate log and control plane |
| Whole topics for a subset, such as `payroll` | Declared key group (`tendril.json` `"groups"`, members by person and role); on a page log it is a domain of the log's genesis | Members its `group_policy` admits | On a page log: the group's label, topics and policy (as every page log's topic names); never its contents |
| Individual rows or projects, such as `deal:acme` | Private group in an encrypted registry topic (`chronolog/groups` `privateGroups`) | The private group's members | Nothing: membership, admins and rotations stay inside the encrypted partition |
| A one-off field for named people | `session.sealFor(recipients, payload)` / `session.unseal(box)` | The listed public keys | Nothing beyond the ordinary encrypted op |

`default` is the log key. Every other envelope group id is an opaque 64-hex id;
readable labels are rejected publicly. A group's label and member policy live
encrypted inside the group (`g.<id>.chronolog.members`), and its topics are
bound inside its own partition as `g.<id>.<name>`; applications keep using the
plain name, which only holders can resolve. A topic's group never changes, so
create a topic with its group rather than planning to move it later.

## Declare groups by person and role

In a Tendriller page, declare the group beside the domain. Groups are fixed
when the page log is created (`tendril page init`, or the first browser of a
browser-first page, whose Worker passes `groups` to `servePageWorker`):

```json
"groups": {
  "journal": { "members": ["owner"], "agents": false, "topics": ["journal"] },
  "stats":   { "members": ["owner", "account:acct_bob"], "topics": ["stats"] }
}
```

Members are `owner`, `account:<id>`, `role:admin|writer|reader`, `agents`,
`pk:<fingerprint>` or `home-recovery`. A `pk:` selector names one device by its
key's fingerprint, the SHA-256 of the key's bytes in 64 lowercase hex
(`keyFingerprint` from `@tendriller/core/log-groups`, or Chronolog's
`keyFingerprint(publicKeyHex)`; a bare 64-hex fingerprint works too). A whole
ML-DSA-65 key is 3,904 hex and fits no policy entry, so it is refused
(`group_member_whole_key`), and a policy entry that is not a fingerprint is
malformed. Use it to key a group to one device of an account, such as a phone and
not the laptop. Each group becomes a domain `g-<label>` of the
log under its own key group, and its members become the log's `group_policy`
for it. Members deliver the group's keys only to members the policy admits, and
only such a member may start the group's next epoch, so `"agents": false` keeps
the agent from ever holding the key: an agent that creates the page leaves the
group unkeyed and the owner's first device keys it. Removing, demoting or
narrowing a member out of a group rotates it. A member outside a group reads
everything else, never waits for that group's keys, and cannot write to it
(`GROUP_NOT_HELD`). An administrator changes who holds a group with `tendril
--page <slug> groups add-member|remove-member <label> <member>` or `tendril
page groups <slug> [--apply]`. `session.groups.visibility('journal')` and the
kit's `mountVisibilityLabel` say who can read it, without telling non-holders
anything.

Initialization and template sync put reducer modules and their dependencies in
the groups whose topics use them. A module required by default topics remains
readable to the default group. Earlier releases of reducer code remain in the
immutable history of the group that received them.

For `history: 'from-join'`, an administrator rotates the group to an unlinked epoch
when admitting a newcomer. The encrypted metadata update carries the group's current reducer
bindings and private package DAGs, so newcomers can replay post-join writes from the blind mailbox
with their new epoch key.

The kernel enforces the boundary. An encrypted op of group `g` may write only
topics bound to `g` (`group:mismatch`) and sees only `$*` topics plus its own
group's state. A replica without the key keeps the topic as `null` and cannot
author to it. Assumptions cannot reach into another group
(`group:foreign_assumption`).

## Give a topic its own envelope group

```js
// Alice creates a group with Bob and binds a new topic to it in one operation.
const { groupId, operation } = await session.groups.create({
  members: [bobPublicKey],
  topics: { payroll: { module: 'chronolog/crdt', export: 'lwwMap' } },
});
await operation.materialized();

session.resolveTopic('payroll');        // `g.${groupId}.payroll` on holders
session.groups.groupOf('payroll');      // groupId
session.groups.hasKey(groupId);         // true on Alice and Bob, false elsewhere
await (await session.command('payroll:set', { key: 'alice', value: 100 })).materialized();

// O(1) grant of every held epoch, then a forward-secret removal.
await (await session.groups.addMember(groupId, carolPublicKey)).materialized();
const { epoch } = await session.groups.removeMember(groupId, carolPublicKey);
```

`removeMember` rotates the group: the new epoch is sealed only to the remaining
members. Removing someone from the page itself (`session.removeMember(pk)`)
always rotates every group whose latest epoch they hold. `$admission` rejects a
reader removal that skips that rotation (`rotation_required`).

## Seal rows to private groups and enforce it in SQL

Bind a private registry topic beside your SQL topic. Because the registry is an
ordinary encrypted topic, the host learns no group ids, members or project
structure.

```js
const topics = {
  db: { module: 'chronolog/sql' },
  groups: { module: 'chronolog/groups', export: 'privateGroups' },
};
```

In a custom SQL reducer, reject plaintext or misaddressed writes before they
commit with `groupBoxPolicy(column, groupIdColumn, groupsTopic)` from
`chronolog/rls`. `sealRecipientsPolicy` does the same for `sealFor()` boxes.

```js
import { applyRls, groupBoxPolicy, sealRecipientsPolicy } from 'chronolog/rls';

applyRls(db, {
  deal_docs: {
    insert: groupBoxPolicy('payload', 'group_id', 'groups'),
    update: groupBoxPolicy('payload', 'group_id', 'groups'),
  },
  direct_notes: {
    insert: sealRecipientsPolicy('secret_box', 'SELECT public_key FROM allowed_viewers WHERE note_id = NEW.id'),
  },
});
```

On an admitted peer, pass the registry topic name as `registry`:

```js
const { groupId } = await session.groups.create({ registry: 'groups', members: [alicePublicKey] });
const box = await session.groups.seal(groupId, { price: 2_000_000, terms: 'Net 30' }, { registry: 'groups' });
await (await session.command('putDealDoc', { id: 'd1', groupId, payload: JSON.stringify(box) })).materialized();

// Cells this device can open become plaintext; others become null; plain columns are untouched.
const rows = await session.groups.unsealRows(
  await session.query('db:sql', { sql: 'SELECT id, group_id, payload FROM deal_docs', format: 'objects' }),
);

await (await session.groups.addMember(groupId, bobPublicKey, { registry: 'groups' })).materialized();
await session.groups.removeMember(groupId, bobPublicKey, { registry: 'groups' });
```

A `chronolog-group-box/v1` box binds the log, registry, group, epoch and
encoding into its associated data, so it cannot be replayed into another row
context. After a removal, the former member can still open boxes from epochs
they held. Plaintext that was already read cannot be revoked.

Private groups are flat. Their keys follow the default group's `minSuite`.

## Preserve cryptographic scope when forking or importing

Each epoch records mandatory `scopeLogId`, the original signed log under which
its lockboxes were created. Sealed recipient and private group boxes carry their
source `logId`; group boxes also carry the exact key commitment. Copying a row
must retain these fields. Changing the scope fails authenticated decryption.

A fork starts fresh envelope epochs and retains source recipient lockboxes in
immutable branch metadata, separately from those new keys. A copied private-group
row still requires its original key or explicitly imported group registry/grants;
new destination readers do not automatically acquire it. New local rotations use
the destination log identity. Test both an authorized original recipient and a
new reader who should remain unable to decrypt.

## Harden envelopes per group

Each envelope group has its own policy. Set it at genesis (`keysPolicy` applies
to `default`), in `groups.create({ policy })`, or later with
`session.setKeysPolicy(policy, { group })`:

```js
await (await session.setKeysPolicy({
  minSuite: 'hpke-mlkem768-aes256gcm', // only supported flat suite; mandatory if omitted
  hideEnvelopeAuthor: true,         // outer author zeroed, mailboxTag proves membership
  paddingBucketBytes: 1024,         // ciphertext lengths fall into fixed buckets
  rotateOnRemove: true,
  maxOpsPerEpoch: 10_000,           // kernel rejects more ops in one epoch until rotation
}, { group: groupId })).materialized();
```

- **ML-KEM-768 lockboxes.** Every device and agent carries an ML-DSA-65 identity
  and one ML-KEM-768 `wrapKey`. Lockboxes use an RFC 9180 HPKE key schedule and
  always name their suite. Flat boxes require `hpke-mlkem768-aes256gcm`; tree
  boxes require `hpke-tree-mlkem768-aes256gcm`. The group rejects an unsupported
  suite instead of accepting an unauthenticated algorithm choice.
- **One AEAD suite.** Envelopes use `hkdf-aes-256-gcm`: a per-operation
  HKDF-SHA256 subkey with a 24-byte nonce. The envelope carries its group id,
  bound into the AAD (`chronolog/envelope-aad/v2`), and no author timestamp.
- **Anonymous padded envelopes.** With `hideEnvelopeAuthor`, the host verifies
  each upload's `mailboxTag` against the epoch's `mailboxVerifyKey` without
  learning which member wrote it. Padding hides the exact payload length. The
  host still sees the uploading account or agent, timing, group id, epoch and
  bucket size. The signed inner operation still names its author for members.
- **Epoch budget.** An encrypted operation signs `encryptionContext: { group, epoch }`.
  With `maxOpsPerEpoch`, extra ops in that signed epoch fail with
  `epoch_op_budget_exhausted`. Rewrapping the same signed bytes for a newer transport
  epoch cannot reset their original budget. `session.keysNeedsRotation()` reports
  `staleGroups`, `staleMembers` and per-group counts so an online administrator
  rotates.

`session.wipeSecrets()` zeroes every held key on a device you are retiring.

## Rotate large groups

Flat epochs seal one ML-KEM-768 lockbox per member. Each recipient is also named
by its full ML-DSA public key, and the operation itself carries an ML-DSA
signature. Measure the complete serialized operation and state, including
those repeated identities. Every control op must stay within 256 KiB
(`MAX_CONTROL_OP_BYTES`; a session refuses to author a larger one with
`CONTROL_OP_TOO_LARGE`). Sessions move large lockbox maps to public CAS:

Pre-cutover timing and thousand-member byte counts do not qualify this format.
Run the current large-group suite and record the actual archive, member count,
rotation bytes, state bytes and CPU cost. Keep protocol limits explicit.

- **CAS lockbox sets.** A rotation whose boxes exceed 32 KiB stores them as a `chronolog-lockbox-set/v1` root with one
  `chronolog-lockboxes/v1` bucket per first public-key byte, and the op names
  the root by hash (`boxesRef`). `chronolog/groups` validates every box exactly
  as inline ones and records the recipients as the epoch's `activeMembers`, so
  confidentiality and `rotateOnRemove` are unchanged. The operation carries
  a constant-size root reference, while recipient boxes occupy O(N) CAS bytes.
  Membership validation still processes the complete recipient set.
- **CAS grant nodes.** Once a group's latest epoch has 64 holders, admitting a
  member writes its boxes to a `chronolog-lockbox-grant/v1` node and `$keys`
  keeps `{ ref }` for it. Full recipient identities still consume O(N) state;
  CAS references do not make the membership roster constant-size.
- **Reading a box yourself.** A box may be inline, `{ ref }` into a grant node,
  or in the epoch's lockbox set. Use `resolveGrantedBox(value, epoch, get)` or
  `readLockboxFromSet(boxesRef, publicKey, get)` from `@chronolog/peer-session`
  (`get` returns a public CAS node's bytes), never `epoch.boxes[pk]` alone. A
  missing node suspends the op until it syncs, and blind hosts keep the nodes as
  control-referenced CAS. Qualify the actual Tendriller per-page quota against
  the intended group size and retained rotation history.

Key-Tagged TreeKEM (`distribution: 'tree'`, `session.rotateTreeEpoch({ group })`
or `session.groups.rotate(groupId, { mode: 'tree' })`, `chronolog-keytree/v1`)
writes structural-sharing CAS nodes and `targetPubKeyHash`-tagged copath boxes:

- A rotation updates O(log N) structural-sharing CAS nodes and writes
  `targetPubKeyHash`-tagged copath boxes plus a self-box for the updater. Large
  ML-KEM-768 copath sets automatically split into chunked `chronolog-keytree-boxes/v1`
  CAS chunks so individual nodes stay well under transport and DO limits.
- Opening a tree epoch loads only the member's O(log N) leaf-to-root path from CAS
  (`openTreeEpochFromCas`) rather than scanning the full tree.
- Set `policy.autoTreeThreshold` (for example `32` or `64`) to promote a group
  from `flat` to `tree` automatically as membership grows, and set
  `policy.historyBackfill: 'current-only' | 'none'` (or pass `minEpoch` to
  `admitMember` / `groups.addMember`) to control backfill. `current-only` shares the existing latest epoch; `none`
  gives the newcomer a fresh epoch when admitted by an administrator.
- It needs no delivery service. Concurrent offline removals do not fork the
  group; `keysNeedsRotation()` deterministically names stale members, and the
  next online administrator heals them with one rotation. Tree epochs accept
  write-once grant boxes for readers admitted later (`box_already_exists` for a
  member that already holds the epoch, unless an administrator replaces it).
- A rotation follows the updater's path, but recipients in a blank subtree
  still need individual boxes. Sparse trees and initial builds may therefore
  write O(N) boxes. Chunking bounds the size of each CAS node. Flat distribution
  with CAS lockbox sets is also available for large groups.
- A cold device pulls missing tree nodes from peers or the CAS mirror before it
  can open its path.

## Check what replicas agree on

State and history digests are per partition: `public` plus one per group.
`session.partitionRoots()` returns a state root and history digest for each
partition this replica holds. Two replicas agree on every partition they share,
whatever other groups either can decrypt. The blind host holds only `public`
and matches every replica there. Compare `partitionRoots()`, not the combined
`revision().stateRoot`, when replicas hold different groups.

## Verify

1. Create an envelope group with a bound topic. A non-member replica reports
   `hasKey(groupId) === false`, sees the topic as `null`, cannot author to it,
   and `$keys` never contains the topic name.
2. Insert a plaintext row into a table guarded by `groupBoxPolicy` and confirm
   SQLite rejects it. Insert a sealed row and confirm `unsealRows()` returns
   plaintext for members and `null` for others.
3. Add a member and confirm they open existing epochs. Remove them and confirm
   they cannot open a box sealed after the removal, while remaining members can.
4. With `hideEnvelopeAuthor` and `paddingBucketBytes`, inspect exported
   envelopes: the outer author is all zeros, a 3,309-byte ML-DSA-65 `mailboxTag` is present,
   ciphertext lengths align to the bucket, and the host rejects a tampered tag.
5. Admit 100 or more ML-KEM-768 members to a flat group and remove one. Check
   that the removal op stays far below 256 KiB, the epoch names `boxesRef`,
   and every remaining member opens the new epoch through `readLockboxFromSet`.
   The upstream regression also exercises 500 members and verifies that a new
   member can still join after rotation. Remove a member offline on two devices
   and confirm `keysNeedsRotation()` reports them until one rotation heals the group.
6. Compare `partitionRoots()` between a member and a non-member: `public` and
   `default` match, and only the member has the group partition.

The [packed peer check](../run-a-peer-application/checks/README.md) exercises the
envelope group, private group removal and partition roots on two native
replicas. Transport tickets establish connectivity. The receiving Chronolog device still needs group membership and the epoch key to read the encrypted rows.

## Verified cross-log sharing

An administrator of an owned private Tendril can start a Home connection in that page. Approve only the groups to share. Wait for the target installation and Home activation before showing the connection as ready.

A maintained cross-log permission can disappear after keys were delivered. Sharing-enabled sessions retain independently authenticated key-exposure facts, derive rotation debt from current authorization, and repair affected groups before ordinary encrypted authoring. Rolling back a membership operation cannot erase an exposed key. Do not retain an unconditional recovery keyring as a hidden route to fresh epochs. See [share verified information](../share-verified-information/COOKBOOK.md).

Sequence proof witnesses hide data from the proof recipient, not from the prover. The initial programmable profiles reject encrypted operation contexts; they do not prove that supplied plaintext opens a source ciphertext. See [programmable sequence proofs](../share-verified-information/COOKBOOK.md#programmable-sequence-proofs).

For private peerless invitations, `prepareInvitation` records the exact native source grant, recipient keys and committed group epochs, then persists exposure before returning ML-KEM capsules. `acceptInvitation` checks those bindings in the owner and self-admits before persisting normal boxes. `revokeInvitation` ends pending receipt permission; independently admitted membership remains source-governed. At most eight visible-history envelope groups are supported; from-join groups are rejected. No bearer-secret single-decryption guarantee is implied.

## Revocation and concurrent key grants

Device removal withdraws admission immediately. The signed removal rotates held groups and suspends the previous epoch for each remaining group. An authorized holder completes that rotation when it next opens the page. A retained release keeps the same ciphertext as its key is wrapped under the new epoch.

Concurrent valid key grants preserve the first stored recipient box; they do not overwrite it or reject a completed admission merely because another authorized holder sealed the same epoch with different randomness. Explicit administrator repair remains the replacement path. Incoming suites and recipient eligibility are still checked, including for repeated grants.

For a browser-created Personal Home, partition the default bindings and the declared access-group bindings before creating genesis. The browser uses its compiled QuickJS module to inspect imports and creates the owner-only group before enrolling recovery. Opening an agent link exercises this path without another peer.

For group rotation costs, use the large-key-group measurements in Chronolog’s
performance guide. Its replay-distance CI study exercises public SQLite inserts;
those measurements cover replay and persistence and exclude key distribution.

Provisional snapshot data never releases keys or changes membership. Private UI
previews require independently verified reader access and the current epoch key;
see [responsive boot](../boot-and-reconnect-private-pages/COOKBOOK.md#verify-snapshots-against-original-operations).
