---
id: "choose-page-governance"
title: "Choose page governance and public access honestly"
summary: "Select between default private OAuth E2EE, on-log org-group rules, zero-OAuth public read/write, M-of-N multisig, or custom $admission reducers—and surface clear security UX whenever a page is not private."
group: "Keep work dependable"
tags: ["authority", "governance", "public", "multisig", "privacy", "admission"]
choices: ["Private E2EE (attestedAdmission) vs unencrypted public (openAdmission)", "Public read-only vs open-contribution write rules (chronolog/rls)", "Single-owner attestation vs M-of-N multisigAdmission or custom createAdmission({ authorize, verify, admit })"]
capabilities: []
evidence: "explained"
related: ["choose-data-model", "collect-private-responses", "manage-sensitive-data", "run-a-peer-application", "seal-rules-and-enforce-invariants", "encrypt-rows-and-scale-group-keys"]
sources: ["tendriller:docs/MEMBERSHIP.md", "tendriller:session/admission.mjs", "chronolog:packages/materializer/src/std/admission.ts", "chronolog:packages/peer-session/src/session-types.ts", "chronolog:docs/SHARING.md", "tendriller:server/src/home-account-api.ts", "tendriller:server/src/page-lifecycle.ts", "tendriller:server/src/steward.ts", "tendriller:server/src/router.ts", "tendriller:server/src/tendril.ts", "tendriller:docs/tutorial/templates/home/domain.mjs", "tendriller:docs/tutorial/templates/home/page.mjs"]
---

# Choose page governance and public access honestly

Most people assume a Tendriller page is private, sign-in protected, and end-to-end encrypted—because that is the default (`attestedAdmission` in `chronolog/admission` with `privateLog: true`). Chronolog puts configurable signed-log target admission (`authorizeLogTarget`), per-operation authorization (`authorize`), cross-topic post-conditions (`verify(before, after, tx, ctx)`), live signal rules, org-group rules (`admission.groupPolicy`), membership queries (`query`, which backs `ctx.can`) and optional history admission (`admit`) in one `$admission` module. All presets come from `chronolog/admission` and share one core built by `defineAdmission(model)`. That enables zero-OAuth public pages, embeddable dashboards, open community boards, and M-of-N multisig governance. Whenever a page departs from that private default, make its actual privacy and write model unmistakable in the interface.

Before choosing, work out the app's whole security scenario (readers, writers, private subsets, finality, removed members) with [Security scenarios](https://tendriller.dev/docs/SECURITY_SCENARIOS.md).

## Compare the four governance models

| Model | `privateLog` | Visitor sign-in | Who governs membership | When to choose it |
| --- | --- | --- | --- | --- |
| **`attestedAdmission` (default)** | `true` (E2EE) | GitHub or Google OAuth + 1-RTT ML-DSA host attestation (with X-Wing `wrapKey`) | Owner & admitted administrators (+ on-log `groupPolicy` org rules) | Personal tools, family pages, private team workspaces. |
| **`openAdmission` (read-only)** | `false` (plaintext) | None for readers | Listed `admins` & writers | Public status boards, shared portfolios, embeddable interactive microsites, live event schedules. Passive viewers read edge-cached snapshots, fact packs and public feeds without joining the WebRTC mesh. |
| **`openAdmission` (authenticated-public)** | `false` (plaintext) | Signed-in account (for a host pass) | Listed `admins` & `moderators` + `$admission.admission.passes` | Public community boards, wikis, or comments where any signed-in user can write with a host pass (a `chronolog/host-attestation/v2` record with `grant: 'pass'`, enrollment action `pass`) without growing `$admission.members` (keeps `$admission` $O(\text{moderators} + \text{bans})$). |
| **`openAdmission` (open-write)** | `false` (plaintext) | None for readers or writers | Listed `admins` & `moderators` (`setOpen`, `setAdmin`, `setModerator`, `vouchAuthor`, `setAntiSpam`) | Open guestbooks, public polls, collaborative community boards—paired with `chronolog/rls` write predicates and `chronolog/quotas`! |
| **`multisigAdmission` / custom `createAdmission({ base, ... })`** | `true` or `false` | ML-DSA-65 identities; optional external WebAuthn P-256 proofs via `crypto@3` | `M`-of-`N` signers (`propose` / `approve`) or custom `{ authorize, verify, admit, query }` overlaid on a preset `base` | Shared treasuries, high-assurance team logs, passkey-gated spaces, or cross-topic invariant enforcement. |

## Make deviations from private E2EE visible

Never let a visitor type personal or confidential information into an unencrypted `openAdmission` page under the impression that it is private. Use the starter's `mountGovernanceBanner` helper (`shared/helpers/governance.mjs`)—or an equivalent clear notice—so that:

- Standard private E2EE pages stay calm and clutter-free, unless an opt-in hosted MCP assistant is connected. Say plainly that hosted MCP is **host-trusted**: the server generates and retains the grant's X-Wing wrap secret under host-controlled encryption, so the host operator could unwrap that page's keys. The keys exist only in RAM during an `/mcp` request and the grant can be revoked at any time. Every other path (browsers, the agent program, sync and the mailbox) stays blind. `mountGovernanceBanner` shows this notice when a hosted participant is connected.
- Public read-only pages clearly indicate **Public · Read-only (unencrypted)** and explain that anyone with the URL can view and sync peer-to-peer without signing in (with blind mailbox hydration even while the creator is offline).
- Public open-write pages display a prominent warning badge (**Public · Open contributions**) reminding visitors not to enter private secrets, keep author-owned SQL guards (`NEW.author = actor()` / `OLD.author = actor()`) active, and allow admins to mute/block abusive keys (`blockAuthor` / `unblockAuthor`) or require vouching (`setAntiSpam({ requireVouch: true })`).
- Multisig pages surface the active `M-of-N` threshold and any pending proposals awaiting co-signatures. Use `mountMultisigPanel({ root, session, peers, identity, wrapKey })` for 1-click signed join requests with a deterministic 6-digit out-of-band `verificationCode(logId, publicKey, wrapKey)` (`482-917`) and 1-click `approveMultisigAndSeal` co-signing.

## On-log org-group rules and per-group key policy

- **On-log org-group policy (`$admission.admission.groupPolicy.rules`):** Organization and team admission rules live only on the log, in `$admission` (Team plan). Blind hosts and full replicas enforce the same rules, and the host derives its webhook indexes from the signed log. There is no separate host-side policy endpoint.
- **Attested admission is bound to the log.** Host attestations use `chronolog/host-attestation/v2`: the signed payload names the log id, the ML-DSA-65 signing identity, X-Wing `wrapKey` and an expiry. `$admission` rejects an attestation for another log (`attestation_log_mismatch`), an expired one (`attestation_expired`), or one whose wrap key differs from the member record (`attestation_wrap_key_mismatch`). Each admitted member records `admittedBy`.
- **Read membership through the roster.** Every preset stores `$admission.members` keyed by public key (`{ [publicKey]: record }`, each record naming its `publicKey`), so a custom `initialState` starts from `members: {}`. `session.admission.roster().members` and the `{ kind: 'roster' }` query return the sorted list; `{ kind: 'members', publicKeys }` answers just the keys you name. `ctx.query()` results are deep-frozen: copy before changing one.
- **Invite caps and expiry are on the log.** `createInvite` records `maxUses` and `expiresAtMs`; the kernel rejects a non-administrator admission past the cap (`invite_exhausted`) or authored at or after the expiry (`invite_expired`), with no admin online. The host also refuses both early.
- **An account, not a link, holds a role.** Under ordinary account admission, another device of a member account (subject `device`, host-attested for it) is pre-authorized with the role of the account's highest-ranked member device, never higher: any online member admits it, and the host opens the page's plain URL because the account is a member on the log. Paranoid pages instead hold it for one administrator approval at that role. When `observationSources` governs the owner account, automatic enrollment must wait for current verified source authority; an online administrator must not bypass that condition merely because the account matches. Explicit administrator approval remains a separate grant. The account role ends when every device of that account is removed (`tendril page remove-account <slug> <account-id>`); removing one device does not. Explain which admission route the page uses before promising that sign-in alone lets a new device in.
- **Metadata-hardened private spaces:** Each key group in `$keys.groups` carries its own policy: mandatory hybrid post-quantum X-Wing lockboxes (`minSuite: 'hpke-xwing-aes256gcm'` even when omitted), optional `hideEnvelopeAuthor` and `paddingBucketBytes` for anonymous padded envelopes checked against each epoch's `mailboxVerifyKey`, and `distribution: 'tree'` for Key-Tagged TreeKEM. Large flat groups keep their lockboxes in public CAS (lockbox sets and grant nodes), so a rotation can name a bounded root reference while complete membership and CAS storage remain size-dependent. See [Encrypt topics and rows with key groups](../encrypt-rows-and-scale-group-keys/COOKBOOK.md).
- **Subsets of readers:** org-group rules decide who becomes a member and with which role; declared key groups (`tendril.json` `"groups"`, members `owner`, `account:<id>`, `role:<role>`, `agents`, optional `"agents": false`) decide which members receive which keys. A `role:` selector connects the two.

Initialize a new page with declared groups through the agent so each group's
reducer code starts in its own encrypted partition.

## Keep authentication dependencies explicit

ML-DSA authenticates application operations, host attestations and participant
proofs; X-Wing protects delivered application keys. OAuth account authentication,
external JOSE tokens, WebAuthn authenticators and negotiated TLS/DTLS are
separate dependencies. A custom policy that grants authority solely from a
P-256 passkey proof retains a classical trust anchor. Evaluate each admission
route and require an existing administrator where that matches the page's
policy. The application suite is not a claim that every route is post-quantum.

## Decide which other logs may contribute

Every operation signs its source `logId`. `$admission.authorizeLogTarget` compares
that target with the destination and its explicit source rules; admitting a source
never grants its actor or importer a role. `setLogTargets` can constrain exact
source hashes, topics and original timestamps, including imports-only selections.
A custom `createAdmission({ authorizeLogTarget })` replaces this target policy;
its separate `authorize` overlay still tightens ordinary role permissions.

`$branches` notices make cooperative forks visible. Members may announce, but
administrators must select or include their changes. Whole-branch grants admit
application updates, while controls need explicit named topic permissions. An
atomic `includeHistory` checks source grants and importer roles before any selected
change runs. Updating admission within that transaction cannot approve another
previously disallowed source in the same inclusion. Show lineage and selected
hashes at review time; see [Remix or fork](../remix-and-snapshot-apps/COOKBOOK.md).

## Decide whether a passkey may let the owner's devices in

Organization Home discovery uses verified identity-group membership. Designation and removal also require a delegation in the service database’s `org_home_managers` table. Agents need a `host:manage` grant on the affected pages.

On attested private pages, a passkey keyring (a reader-only `$admission` member with `subject: 'keyring'`) lets the owner's new devices admit themselves with no member online, with exactly the owner grant. It is on by default as an offer (`account` scope), never required, and off in paranoid mode, on multisig and open pages. `tendril page passkey <slug> account|page|off` sets it. See [Open a private page on a new device with a passkey](../open-new-devices-with-a-passkey/COOKBOOK.md).

Paranoid mode is the signed policy value `admission.mode: 'paranoid'`. Turning it on (`tendril page paranoid <slug> on`) requires administrator authority and removes automatic admissions, all passkey keyrings (including page-scoped ones) and snapshot trust. It clears the page's unmetered reducer list where seals allow, refuses hosted MCP, and makes the host check published-file access without its grant cache. When enabled, the account's paranoid default also requires newly created pages to use it. Turning it off additionally requires a verified owner-account device; an agent cannot grant itself that authority by changing its label. An owner device that created genesis without enrolling obtains a verified self-attestation during the explicit `admission.paranoid(false)` action. The self-member proof and policy change are one atomic operation and preserve its existing roles. Disabling paranoid mode restores `snapshotTrust: 'administrators'`, but does not restore the unmetered list.

## Decide whose snapshots a new device trusts

`$admission.snapshotTrust` is part of governance. New Tendriller pages using the standard presets explicitly default to `administrators`; a custom admission retains its own policy. Chronolog treats an absent field as `verify`. Under `verify`, a snapshot without matching admission evidence is provisional until checked by replay; a forged one is discarded with a visible notice. `administrators` skips replay for administrator-sealed bundles: fast, but it trusts administrators not to forge state, including content attributed to others, so keep it for single-owner pages. `none` always replays, and the host neither stores nor serves snapshots. Administrators change it with `setSnapshotTrust { mode }` (`tendril page snapshot-trust <slug> <mode>`). The command reads the mode back and reports `snapshot_trust_unsupported` if the pinned admission module needs an upgrade.

Administrator trust remains conditional on current policy and the original sealer's authority, including after reload. A device cannot turn that shortcut into independent evidence by signing another bundle: snapshot exports are unavailable and admission checkpoint signing requires a successful audit first. See [checked snapshot bootstrap](../boot-and-reconnect-private-pages/COOKBOOK.md) for the status and export boundary.

Refresh membership and action availability on `session.onChange`, including changes to `revision.basis.state` or `revision.basis.control`. A snapshot settling or losing trust can change the readable permissions without changing the application digest; do not cache authority by the digest alone.

## Keep host-level administration isolated

The signed-in service entry now resolves or provisions the person's canonical
Home; account management lives at that Home's `/_tendril/account/*` routes.
An arbitrary page, public reader or noncanonical Home must not inherit those
controls. A same-account agent granted to the canonical Home needs `host:read`
for account reads and `host:manage` for supported nonfinancial changes. Billing
payments, credential management, per-page agent grant changes, share-invitation
creation, Home reassignment, connection revocation and account deletion require
the owner browser. Archiving,
deleting or deleting the host data of the canonical Personal Home also requires
that browser session, including through bulk actions. These host permissions
remain separate from the page's signed reducer roles.

Home creates guest or display links for an owned page through
`POST _tendril/account/t/<id>/invite`. The same-origin owner browser must be on
the canonical Personal Home, and the target page checks its own current account
owner before creating the link. A Home agent, guest or display link cannot use
this route. Creating a host link does not independently admit a device to an
encrypted log or deliver its keys; the target's signed admission rules still apply.

For bulk lifecycle actions, interpret each returned page result. HTTP 200 can
contain rejected items. Keep the requested action and selection fixed while the
request is pending, report which pages succeeded, and retain failed selections
for review. If the result is uncertain, refresh page status before retrying;
do not report the entire batch as applied merely because the request succeeded.

Canonical Personal and Organization Homes are excluded from automatic headroom
and idle archival, and from automatic deletion of archived host data. Authorized
explicit lifecycle actions remain available.

By default, provisioning reuses an existing canonical Home. Concurrent requests for the same
account and organization argument share one in-flight request within a Worker
isolate. This is not a durable exactly-once creation guarantee across isolates,
organization aliases or different delegated managers. After an uncertain request,
resolve the canonical Home again before treating an allocated page as selected.

### Saved Homes keep their signed reducer

Home directory link rules live in the signed, hash-pinned reducer built from
`docs/tutorial/templates/home/domain.mjs`. The current rule preserves an existing
log binding when an update omits `logId`; changing its origin or supplying a
different log ID requires an administrator or the link's original creator.
Those rules reach a Home through new genesis or an authorized reducer upgrade.
Reusing an existing canonical Home does not install a new reducer, and deploying
new service assets alone does not replace its pinned rules. Check the saved
Home's actual module before claiming the newer rule is active.

The deployed service's owner-browser, account-ownership and lifecycle guards run
independently of that saved reducer version. Keep their qualification separate
from an encrypted Home reducer upgrade.

### Show effective authority

Render the active member list from effective reader, writer or administrator
rights. Retained inactive rows may still explain a removal notice or provide
verification history; their existence is not current access.

A previously admitted browser can report `access-unavailable` while its effective
roles are absent without a verified direct removal. Disable new submissions and
keep local data and drafts. New verified evidence can restore admission; a revoked
source grant can also leave access unavailable. Do not infer either restoration or
confirmed removal from that phase. Local forgetting follows the controller's
separate confirmed `selfRemoved` contract, not a temporarily missing member row.

Opening a page with `openAdmission` (`openRead: true`) allows anonymous browsers to load page files and sync the public Chronolog log peer-to-peer, but it must **never** expose owner management (`_tendril/manage`), Hosted MCP (`_tendril/mcp/*`), outbound OAuth connections (`_tendril/connections/*`), or organization group rules (`_tendril/groups/*`). Keep those endpoints strictly authenticated and owner-gated (`403` for anonymous `openPublic` callers).

## Pair open-write with `chronolog/rls`, quotas, and stateless passes

On an `openWrite: true` public page, any anonymous visitor generates a local ML-DSA-65 key pair in their browser and signs their own operations. Inside a `chronolog/sql` database topic, use Postgres-style write RLS (`chronolog/rls`) so each visitor can only edit or delete their own contributions (`OLD.author = actor()`) while admins and `moderators` retain moderation rights. Protect public collaborative pages with:

- **Host passes (`passes`):** For authenticated-public pages (`openRead: true, openWrite: false`), create the page with `authority: { mode: 'open', passes: { capabilities: ['writer'], maxAgeMs } }` and the host's `hostKey` (or `{ action: 'setPasses', passes }` later). Signed-in visitors fetch a short-lived pass (`peers.requestPass(publicKey)`) and attach it to `session.submit({ ..., attestation })`. A pass is the host's member attestation with `grant: 'pass'`: it grants only `writer`, never admits a member, and the kernel rejects it on private logs, so a blind host can never mint itself access. The host also refuses pass ops that arrive after expiry or from a suspended account.
- **Deterministic anti-spam & quotas:** Configure `setAntiSpam({ minIntervalMs, maxPayloadBytes })` on `openAdmission`, and use `chronolog/quotas` (`enforcePublicQuota`, `moderateItem`, bounded `maxBuckets`) or `ctx.authorLastOpTime()` inside custom reducers for per-author write throttling and moderator hide/tombstone actions.
- **Isolated host budgets:** Anonymous `openPublic` traffic charges the page's isolated budget (never the owner's `ACCOUNT_RATE` bucket), and open-write anonymous mailbox uploads are isolated per author (`public-author:<author>`) so one spammy visitor cannot evict another visitor's ops.

If an open board needs to freeze contributions, an admin can switch it to read-only instantaneously with a single signed `$admission` operation (`setOpen({ openRead: true, openWrite: false })`).

## Verify

1. Open a public read-only page in an incognito browser (no OAuth cookie): verify it loads immediately, reaches `phase: 'admitted'` with `canWrite: false`, syncs existing public operations peer-to-peer, and rejects unauthorized writes deterministically.
2. Verify `_tendril/manage`, `_tendril/mcp/grants`, `_tendril/connections`, and `_tendril/groups` return `403` for the anonymous visitor.
3. Open a public open-write page: verify the warning banner is visible, two anonymous tabs converge P2P, and RLS prevents Tab B from modifying Tab A's rows.
4. On a `multisigAdmission` (2-of-2) page: verify a single signer's `propose` does not execute until the second signer's `approve` arrives, and that cancellation works before threshold is met.

## Verified cross-log sharing

A target can condition membership on an independently verified source observation. The target supplies local roles; the source supplies facts under its own governance. These are separate decisions: a single owner or multisig may govern the source, but neither an owner signature nor a quorum substitutes for computation verification. Removing and readmitting a source controller starts a new membership lifetime and cannot revive its retired device grants. See [share verified information](../share-verified-information/COOKBOOK.md).

For accounts configured for Home observation, a new device requires verified source admission; an online administrator's automatic enrollment must not bypass that requirement. Explicit administrator approval and agent grants remain separate authority.
