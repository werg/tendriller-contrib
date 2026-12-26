---
id: "encrypt-rows-and-scale-group-keys"
title: "Encrypt topics with declared key groups"
summary: "Give confidential topics their own declared key group by person and role, require ML-KEM-768 key distribution, test the boundary with an excluded device, and know what a page log does not do: row-level private groups, envelope padding and tree rotation."
group: "Access, privacy and governance"
tags: ["encryption", "key-groups", "post-quantum", "privacy"]
choices: ["Separate private log vs declared key group", "Which people and roles hold the group, and whether agents do", "Mandatory ML-KEM-768 lockboxes, the only suite"]
capabilities: []
evidence: "explained"
related: ["choose-page-governance", "safeguard-invariants-and-preview-edits"]
sources: ["tendriller:docs/MEMBERSHIP.md", "tendriller:session/log-groups.mjs", "tendriller:docs/tutorial/shared/helpers/visibility.mjs", "chronolog:docs/POST_QUANTUM_CRYPTOGRAPHY.md", "chronolog:docs/SHOWN.md", "chronolog:packages/peer-session/src/wrap-keys.ts"]
---

# Encrypt topics with declared key groups

A private page encrypts data for its members. Check who can recover the keys.
With central access enabled, the service holds a keyring secret. Hosted MCP
also requires trust in the host. An access label alone cannot establish
that the host is blind. Check the chosen service's admission, backup and
connector settings before putting confidential data on a page.

For a Tendriller page use a declared key group for a whole topic, or a
separate private log for an independent audience. A page log has no row-level
private groups, no `sealFor()` boxes and no per-group envelope policy; see
[what a page log does not do](#what-a-page-log-does-not-do).

## Use the application cryptography contract

Every application identity signs with ML-DSA-65. Every recipient has one
mandatory pure ML-KEM-768 `wrapKey`. Native wrapping contains no curve or RSA
component. External standards
adapters retain their separately documented classical trust boundaries.

| Value | Bytes | Hex characters |
| --- | ---: | ---: |
| Participant principal ID (`tx.author`, SQL `actor()`, `session.id`) | 32 | 64 |
| ML-DSA-65 participant public key (`publicKey`) | 1,952 | 3,904 |
| ML-DSA-65 signature, including `mailboxTag` | 3,309 | 6,618 |
| ML-KEM-768 public `wrapKey` | 1,184 | 2,368 |
| ML-KEM-768 encapsulated key | 1,088 | 2,176 |
| Log/content hash or symmetric key | 32 | 64 |

Use the SDK's public validators and constants for wire data. Programs, storage,
authority, rosters, SQL `actor()` and `tx.author` name every participant by its
64-hex (32-byte) principal ID derived from its key, while the log retains each
full 3,904-hex (1,952-byte) ML-DSA-65 public key once and checks every signature
against that complete key. A short display label must never replace the
authenticated principal ID or full public key. Signing uses fresh randomness;
retain the original signed operation and retry those exact bytes after an
uncertain reply. Keep private signing handles and ML-KEM-768 secrets in the
owning device store.

This changes application cryptography only. OAuth, external JOSE, WebAuthn,
Web Push and TLS/DTLS retain their own authentication and transport rules.
Choose how devices join with those trust anchors in mind. The current
Chronolog [cryptographic inventory](https://github.com/werg/chronolog/blob/HEAD/docs/POST_QUANTUM_CRYPTOGRAPHY.md)
describes the scope and independent qualification required before deployment.

## Pick the boundary

| Need | Mechanism | Who can read | What the host sees |
| --- | --- | --- | --- |
| Separate audience and metadata | Another `privateLog: true` page | That page log's readers | A separate log and control plane |
| Whole topics for a subset, such as `payroll` | Declared key group (`tendril.json` `"groups"`, members by person and role); on a page log it is a domain `g-<label>` of the log's genesis | Members the group's grants admit | The group's label, topics and policy (as every page log's topic names); never its contents |

A group's label, topics and policy are public on the log; its contents are
encrypted. A topic's group never changes, so create a topic with its group
rather than planning to move it later.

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
log under its own key group, and its members become the grants on that key
group (`keys:<group>`). Members deliver the group's keys only to members those
grants admit, and only such a member may start the group's next epoch, so `"agents": false` keeps
the agent from ever holding the key: an agent that creates the page leaves the
group unkeyed and the owner's first device keys it. Removing, demoting or
narrowing a member out of a group rotates it. A member outside a group reads
everything else, never waits for that group's keys, and cannot write to it
(`GROUP_NOT_HELD`). A group takes no `policy` key in `tendril.json`: a
declaration that carries one is refused (`group_declaration_invalid`). An administrator changes who holds a group with `tendril
--page <slug> groups add-member|remove-member <label> <member>` or `tendril
page groups <slug> [--apply]`. `session.groups.visibility('journal')` and the
kit's `mountVisibilityLabel` say who can read it, without telling non-holders
anything.

Initialization and template sync put reducer modules and their dependencies in
the groups whose topics use them. A module required by default topics remains
readable to the default group. Earlier releases of reducer code remain in the
immutable history of the group that received them.

## Verify the page boundary

Test the declared group with an admitted member and a device outside
the group. Write a distinctive value, close the member's session and
reopen it. Verify the member reads the value. The other device should
still open its own topics and must be unable to read the value or write
to the restricted topic. Check the group policy before treating a missing
value as an empty collection.

On an existing page, inspect the declared groups and current membership.
Use the page's group administration commands for membership changes.
Creating a new domain requires a new log. Changing who can receive
future keys cannot erase plaintext already read by a former member.

## What a page log does not do

Chronolog's page logs keep one flat key-group model, so these are not available
and are not worth designing around:

- **Row-level private groups and `sealFor()` boxes.** No page-log client
  offers `session.groups.seal` or `sealFor()`. Give each audience its own declared group and topic, or its
  own private log.
- **Per-group envelope policy** (padding buckets, hidden envelope authors, an
  epoch operation budget, a minimum suite). Every lockbox is ML-KEM-768, and a
  `tendril.json` group `policy` is refused.
- **Tree-based or group-key-agreement distribution.** Flat ML-KEM-768 lockboxes
  (`hpke-mlkem768-aes256gcm`) are the sole suite: each epoch seals one lockbox
  per member on the authority domain, and admitters seal every epoch they hold,
  so a device admitted after a rotation reads from the first fact. Budget
  rotation cost by member count, and qualify the actual per-page quota against
  the intended group size.
- **Taking back what a former member already read.** Removing a member rotates
  the group, so later facts are sealed to a new epoch, but plaintext already
  read cannot be revoked.

`session.wipeSecrets()` zeroes every held key on a device you are retiring.

## Verify

1. Declare a group with a bound topic. A device outside the group reads every
   other topic, never waits for the group's keys, and a write to the topic is
   refused at once (`GROUP_NOT_HELD`).
2. Add a member and confirm they open the group's existing epochs. Remove them
   and confirm they cannot open a box sealed after the removal, while remaining
   members can.
3. Declare `agents: false` and confirm an agent that creates the page leaves the
   group unkeyed until the owner's first device keys it.
4. Declare a group with a `policy` and confirm it is refused.

The [packed peer check](../run-a-peer-application/checks/README.md) exercises
group epochs, grants on `keys:<group>` and group removal on two native replicas.
Transport tickets establish connectivity. The receiving Chronolog device still
needs group membership and the epoch key to read the encrypted rows.

## Verified cross-log sharing

An administrator of an owned private Tendril can start a Home connection in that page. Approve only the groups to share. Wait for the target installation and Home activation before showing the connection as ready.

A maintained cross-log permission can disappear after keys were delivered. Sharing-enabled sessions retain independently authenticated key-exposure facts, derive rotation debt from current authorization, and repair affected groups before ordinary encrypted authoring. Rolling back a membership operation cannot erase an exposed key. Do not retain an unconditional recovery keyring as a hidden route to fresh epochs. See [share verified information](https://github.com/werg/tendriller/blob/HEAD/docs/INFORMATION_SHARING.md).

A `posix/v1` [WASI process proof](https://github.com/werg/chronolog/blob/HEAD/docs/WASI_PROCESS_PROOFS.md) proves one deterministic WASI command run against its declared inputs; it does not prove that supplied plaintext opens a source ciphertext. Cross-log row disclosure uses `app.show(...)` and `tx.shown` against the source's signed state root; see [showing state across logs](https://github.com/werg/chronolog/blob/HEAD/docs/SHOWN.md).

## Revocation and concurrent key grants

Device removal withdraws admission immediately. The signed removal rotates held groups and suspends the previous epoch for each remaining group. An authorized holder completes that rotation when it next opens the page. A retained release keeps the same ciphertext as its key is wrapped under the new epoch.

Concurrent valid key grants preserve the first stored recipient box; they do not overwrite it or reject a completed admission merely because another authorized holder sealed the same epoch with different randomness. Explicit administrator repair remains the replacement path. Incoming suites and recipient eligibility are still checked, including for repeated grants.

For a browser-created Personal Home, partition the default bindings and the declared access-group bindings before creating genesis. The browser uses its compiled QuickJS module to inspect imports and creates the owner-only group before enrolling recovery. Opening an agent link exercises this path without another peer.

Provisional snapshot data never releases keys or changes membership. Private UI
previews require independently verified reader access and the current epoch key;
see [responsive boot](../boot-and-reconnect-private-pages/COOKBOOK.md#verification-stays-on-the-device).
