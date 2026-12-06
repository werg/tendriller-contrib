---
id: teams-and-cross-log-delegation
title: First-class Teams, directory URLs, and pinned authority
summary: Keep Team directory ownership separate from native controller governance, invite teammates via consent-based links, pin a Team Home root for 1-hop device grants or 2-hop Personal Home delegation with multi-capability role mapping, and use maintained observations and receive bridges for revocable access.
group: Coordinate participants
tags: ["teams", "authority", "delegation", "directory-urls", "cross-log", "paranoid", "multisig"]
choices: ["Team-owned pages or single-account personal ownership", "Broad audiences or explicit target roots for direct device grants", "Host hints for discovery or direct checks without host watches"]
capabilities: ["Chronolog application session", "Pinned authority and maintained observations"]
evidence: exercised
related: ["upstream-templates-and-cross-log-updates", "coordinate-participants", "boot-and-reconnect-private-pages"]
sources: ["tendriller:server/src/db.ts", "chronolog:specs/tla/OwnershipFences.tla", "tendriller:docs/SECURITY_VERIFICATION.md", "tendriller:server/src/access.ts", "tendriller:docs/design/TEAMS_AND_AUTHORITY_DELEGATION.md", "tendriller:docs/INFORMATION_SHARING.md", "tendriller:server/src/teams.ts", "tendriller:server/src/page-session-revocation.ts", "tendriller:server/migrations/0021_page_session_revocations.sql", "tendriller:server/test/team-session-revocation.public.test.ts", "tendriller:docs/tutorial/shared/helpers/team-access.mjs", "tendriller:session/home-sharing.mjs", "tendriller:scripts/test/team-native-authority.test.mjs", "chronolog:packages/peer-session/src/authority.ts", "chronolog:packages/verify/src/authority-sequence.test.ts", "chronolog:packages/verify/src/team-delegation.test.ts"]
---

# First-class Teams and pinned authority

## When to use this pattern

Use a Team for shared directory ownership and governance independent of one person's email. The host manages directory, billing, and routing metadata. The owner browser creates the Team Home genesis and explicitly selects its native controller keys and threshold. Host account roles cannot manufacture controller authority.

Interactive visits to `/@<team>`, `/@<team>/<path>`, and `/templates/<name>` redirect to each Tendril's isolated origin. This keeps IndexedDB, Service Workers, and decrypted data separate. Public release metadata and immutable assets can be proxied for `openRead` pages; private Team Homes do not expose public membership through that endpoint.

## Create a Team and directory routes

The Home UI offers **Teams → Create a team** without requiring a GitHub Organization or Google Workspace domain, and the CLI provides `tendril team list|show|create|invite|mount|unmount|transfer`. The corresponding authenticated APIs use consent-based single-use invite links (zero email enumeration):

```text
POST /api/teams
  { "slug": "acme-studio", "name": "Acme Studio" }
POST /api/teams/acme-studio/invites
  { "role": "admin", "email": "bob@acme.test", "label": "Bob" }
  -> returns /team/invite/acme-studio/<token> (recipient explicitly accepts)
POST /api/teams/acme-studio/transfer
  { "pageId": "<12-char-id>", "path": "roadmap" }
```

The Team Home is initially a reserved setup shell. Its owner browser signs the chosen genesis and page-bound initialization envelope before the host publishes its root. Directory memberships and optional `expires_at` do not independently grant cryptographic device access.

## Admit a device using pinned authority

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

For **2-hop Personal Home ↔ Team Home delegation** and **multi-capability role mapping** on one target, trust the Team Home with a `capabilities` map (`team:admin`, `team:writer`, `team:reader`), endorse `action: 'delegate'` on Team Home naming the teammate's Personal Home `delegateLogId`, and let any device authorized on their Personal Home call `authority.join({ source, generation, capability, packet, delegate: { source: homeLogId, generation: deviceGen, packet: homePacket } })`. Adding a new phone on Personal Home requires zero Team Home admin signatures, while revoking the teammate's delegation once on Team Home retracts all of their devices as each trusting target receives the evidence.

Private targets also require key delivery. Use the existing Home receive bridge, with explicit target administrator approval of the source root and group. Exact-recipient capsules and authenticated exposure notices bind delivery to authorized devices and preserve rotation obligations after revocation. A controller key alone does not grant custody keys; the Home access group excludes agents by default.

## Revocation and discovery

A native quorum-approved `revoke` retracts dependent target rights once its evidence arrives. An old packet cannot override retained revocation evidence. Source epoch changes also require bridge renewal and key rotation where needed. Revocation cannot erase previously learned plaintext, and explicitly independent target grants remain independent.

Host hints and `createCrossLogWatcher` only schedule checks; HTTP publication metadata and numeric revisions do not establish authority. Paranoid mode avoids host watch registration. Disconnected peers may temporarily lack a revocation; no transport can promise instantaneous delivery.

## Verification boundary and further extensions

Bounded N-hop delegation (up to 4 delegation links, e.g. `Org Home -> Team Home -> Personal Home -> Device`) must maintain every independently verified history along the chain, with exact source roots, generations, capabilities, audiences, `maxDepth` monotonic attenuation (omitted `maxDepth` means `0` = leaf delegate for devices only; each ancestor caps remaining downstream links via `minMaxDepth`, and targets can tighten `maxDelegationDepth`), distinct authority log IDs, and device keys. Missing dependencies remain pending, and revocation at any authority log in the chain retracts target access. A detached chain with caller-supplied controllers or revocation arrays cannot implement this safely. Each source is verified through the same complete pinned replay as other application queries. The former authority-only proof profile is removed. A future private execution proof needs its own qualified program, verifier and fresh receipts; replay qualification does not supply that evidence.

Team-specific query conditions need exact replay-backed query dependencies. Native time-based expiry needs a convergent time/evidence policy; local `Date.now()` is insufficient. Neither feature is supplied by the removed detached Team authority helpers.

Exercise an authority history that spans several pages. Start a verifier with an empty CAS, supply each requested page, and check that all original operations are covered. Deliver an earlier revocation after that first verification and confirm the dependent grant retracts when the verifier receives the updated evidence.

## Team invitation and access experience

Accepting a directory invitation consumes the link and writes membership in one
transaction. The same recipient can reopen an accepted link while still a member;
a removed member cannot use it to regain membership. Concurrent acceptance gives
one recipient the link. A failed membership write leaves the link usable.

Directory membership alone does not approve devices for private pages. Device
requests appear in Home’s Devices & access review list; manual public-key grants
are an advanced tool. Team-page access forms keep selections across background
refreshes, review the intended role before writing, and retain an uncertain
request for retry. A policy changed by another manager requires a fresh review.

## Browser device grouping

Home can group separate page keys under one Home browser signing key. The
manager approval includes the association in the exact native grant (`device`);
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
associated. Changed Rust proof images require new receipts before ZK qualification.

## Role ceilings and recovery

The page access chooser preserves source roles up to the chosen ceiling: team readers stay readers; team members never gain administration merely because the ceiling allows it. Changing that target policy updates already-admitted conditional members. Explicit capability maps have no default capability fallback. A member invitation cannot revive an expired administrator role.

Personal Home recovery can replace a manager in a single-approval Home. It does not supply missing Team endorsements. The linked device grant still names the target log, signing key, and wrap key.

Team removal commits host-session withdrawal with membership changes. Fast delivery clears page sessions immediately; if the page object is unreachable, its next authenticated request applies the durable withdrawal before serving private data. A monotonic receipt prevents delayed or duplicate delivery from revoking a later admission. Host-session withdrawal is separate from signed native device authorization.


Team session withdrawal commits approval deletion, session deletion, ownership
handoff and its durable receipt in one local transaction. An acknowledgment
failure does not undo that commit, and replaying the old withdrawal cannot erase
a later admission. Ownership checks fence actual metadata transitions across I/O, so
A→B→A changes still invalidate an older read. The maintained tests inject SQL
failures inside each boundary and delay real directory reads; end-state checks
alone do not establish these guarantees.

Read-cache maintenance and eviction are authorization-neutral. A suspended read
with unchanged ownership still succeeds, and admission notifications continue
while control-cache persistence runs. The ownership model checks this property
alongside rejection of A→B→A changes.
