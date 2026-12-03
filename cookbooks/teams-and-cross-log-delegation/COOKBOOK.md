---
id: teams-and-cross-log-delegation
title: First-class Teams, directory URLs, and native authority
summary: Keep Team directory ownership separate from native controller governance, pin a Team Home root for direct device grants, and use maintained observations and receive bridges for revocable access. Two-hop Personal Home delegation remains planned.
group: Coordinate participants
tags: ["teams", "authority", "delegation", "directory-urls", "cross-log", "paranoid", "multisig"]
choices: ["Team-owned pages or single-account personal ownership", "Broad audiences or explicit target roots for direct device grants", "Host hints for discovery or direct checks without host watches"]
capabilities: ["Chronolog application session", "Native authority and maintained observations"]
evidence: exercised
related: ["upstream-templates-and-cross-log-updates", "coordinate-participants", "boot-and-reconnect-private-pages"]
sources: ["tendriller:docs/design/TEAMS_AND_AUTHORITY_DELEGATION.md", "tendriller:docs/INFORMATION_SHARING.md", "tendriller:server/src/teams.ts", "tendriller:session/home-sharing.mjs", "tendriller:scripts/test/team-native-authority.test.mjs", "chronolog:packages/peer-session/src/native-authority.ts", "chronolog:packages/verify/src/authority-sequence.test.ts"]
---

# First-class Teams and native authority

## When to use this pattern

Use a Team for shared directory ownership and governance independent of one person's email. The host manages directory, billing, and routing metadata. The owner browser creates the Team Home genesis and explicitly selects its native controller keys and threshold. Host account roles cannot manufacture controller authority.

Interactive visits to `/@<team>`, `/@<team>/<path>`, and `/templates/<name>` redirect to each Tendril's isolated origin. This keeps IndexedDB, Service Workers, and decrypted data separate. Public release metadata and immutable assets can be proxied for `openRead` pages; private Team Homes do not expose public membership through that endpoint.

## Create a Team and directory routes

The Home UI offers **Teams → Create a team** without requiring a GitHub Organization or Google Workspace domain. The corresponding authenticated APIs are:

```text
POST /api/teams
  { "slug": "acme-studio", "name": "Acme Studio" }
POST /api/teams/acme-studio/members
  { "email": "bob@acme.test", "role": "admin" }
POST /api/teams/acme-studio/transfer
  { "pageId": "<12-char-id>", "path": "roadmap" }
```

The Team Home is initially a reserved setup shell. Its owner browser signs the chosen genesis and page-bound initialization envelope before the host publishes its root. Directory memberships and optional `expires_at` do not independently grant cryptographic device access.

## Admit a device using native authority

A Team controller issues an exact native command through `team.authority.endorse({operationId, command})`. Other controllers endorse that same command until its genesis-rooted threshold is satisfied. Retain the command and operation ID across uncertain replies.

A device grant includes its full signing and ML-KEM wrap keys, capabilities, audiences, and a fresh nonce. A target administrator separately approves the source and local role ceiling:

```js
await (await target.authority.trust({
  source: team.logId,
  capability: 'team:member',
  writer: true,
})).materialized();

const packet = await team.authority.export({
  kind: 'authorized',
  generation,
  publicKey: candidate.identity.publicKey,
  wrapKey: candidate.device.wrapKey.publicKey,
  target: target.logId,
  capability: 'team:member',
});
await (await candidate.authority.join({
  operationId: retainedJoinId,
  source: team.logId,
  generation,
  packet,
})).materialized();
```

Here `candidate` is the candidate device's session on the target log. It receives the target's signed control policy before joining. The packet supplies original source evidence, not a publisher's answer; every target independently verifies the same source genesis and governance history. Routine operation needs no ZK prover.

Private targets also require key delivery. Use the existing Home receive bridge, with explicit target administrator approval of the source root and group. Exact-recipient capsules and authenticated exposure notices bind delivery to authorized devices and preserve rotation obligations after revocation. A controller key alone does not grant custody keys; the Home access group excludes agents by default.

## Revocation and discovery

A native quorum-approved `revoke` retracts dependent target rights once its evidence arrives. An old packet cannot override retained revocation evidence. Source epoch changes also require bridge renewal and key rotation where needed. Revocation cannot erase previously learned plaintext, and explicitly independent target grants remain independent.

Host hints and `createCrossLogWatcher` only schedule checks; HTTP publication metadata and numeric revisions do not establish authority. Paranoid mode avoids host watch registration. Disconnected peers may temporarily lack a revocation; no transport can promise instantaneous delivery.

## Planned extensions, not current guarantees

Two-hop **Team Home → Personal Home → device** delegation remains a design goal. It needs a native log-delegation grant and a maintained conjunction of both independently verified histories, with exact source roots, generations, capabilities, audiences, and device keys. Missing dependencies must remain pending, and revocation at either source must retract target access. A detached chain with caller-supplied controllers or revocation arrays cannot implement this safely.

Team-specific query conditions need exact replay-backed query dependencies. Native time-based expiry needs a convergent time/evidence policy; local `Date.now()` is insufficient. Neither feature is supplied by the removed detached Team authority helpers.
