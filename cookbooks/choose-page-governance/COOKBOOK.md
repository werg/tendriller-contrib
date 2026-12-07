---
id: "choose-page-governance"
title: "Choose page governance and public access honestly"
summary: "Choose between 3-axis trust hardening and the Paranoid preset, Biscuit-style Datalog authority with ingress tumbling rate windows, sovereign 3-layer fuel/gas policy, and TreeKEM or 2027-ready PQ-MLS—and surface clear security UX whenever a page is not private."
group: "Keep work dependable"
tags: ["authority", "governance", "public", "multisig", "privacy", "admission"]
choices: ["Private E2EE (attestedAdmission) vs unencrypted public (openAdmission)", "Public read-only vs open-contribution write rules (chronolog/rls)", "Single-owner attestation vs M-of-N multisigAdmission or custom createAdmission({ authorize, verify, admit })"]
capabilities: []
evidence: "explained"
related: ["choose-data-model", "collect-private-responses", "manage-sensitive-data", "run-a-peer-application", "seal-rules-and-enforce-invariants", "encrypt-rows-and-scale-group-keys"]
sources: ["tendriller:docs/tutorial/templates/home/dashboard.mjs", "tendriller:scripts/test/browser/home-template.test.mjs", "tendriller:scripts/test/browser/home-authority.test.mjs", "tendriller:docs/tutorial/shared/helpers/device-groups.mjs", "tendriller:docs/tutorial/shared/helpers/home-setup.mjs", "tendriller:session/home-device-removal.mjs", "tendriller:session/authority-proposals.mjs", "tendriller:docs/MEMBERSHIP.md", "tendriller:docs/tutorial/shared/helpers/home-authority.mjs", "tendriller:session/admission.mjs", "tendriller:session/home-governance.mjs", "tendriller:docs/tutorial/templates/home/domain.mjs", "tendriller:scripts/test/home-governance.test.mjs", "tendriller:docs/STATE_MODELS.md", "chronolog:packages/materializer/src/std/programs/admission.mjs", "chronolog:packages/peer-session/src/session-types.ts", "chronolog:docs/SHARING.md", "chronolog:packages/protocol/src/authority.ts", "tendriller:server/src/steward.ts", "tendriller:docs/design/REDESIGN.md", "chronolog:docs/DATALOG_SPEC.md", "chronolog:packages/datalog/src/presets.ts", "chronolog:packages/kernel/src/fuel.ts", "chronolog:packages/kernel/src/mls-pq.ts"]
---

# Choose page governance and public access honestly

Most people assume a Tendriller page is private, sign-in protected, and end-to-end encrypted—because that is the default (`attestedAdmission` in `chronolog/admission` with `privateLog: true`). Chronolog puts configurable signed-log target admission (`authorizeLogTarget`), per-operation authorization (`authorize`), cross-topic post-conditions (`verify(before, after, tx, ctx)`), live signal rules, org-group rules (`admission.groupPolicy`), membership queries (`query`, which backs `ctx.can`) and optional history admission (`admit`) in one `$admission` module. All presets come from `chronolog/admission` and share one core built by `defineAdmission(model)`. That enables zero-OAuth public pages, embeddable dashboards, open community boards, and M-of-N multisig governance. Whenever a page departs from that private default, make its actual privacy and write model unmistakable in the interface.

Before choosing, work out the app's whole security scenario (readers, writers, private subsets, finality, removed members) with [Security scenarios](https://tendriller.dev/docs/SECURITY_SCENARIOS.md).

## Compare the four governance models

| Model | `privateLog` | Visitor sign-in | Who governs membership | When to choose it |
| --- | --- | --- | --- | --- |
| **`attestedAdmission` (default)** | `true` (E2EE) | GitHub or Google OAuth + 1-RTT ML-DSA host attestation (with ML-KEM-768 `wrapKey`) | Owner & admitted administrators (+ on-log `groupPolicy` org rules) | Personal tools, family pages, private team workspaces. |
| **`openAdmission` (read-only)** | `false` (plaintext) | None for readers | Listed `admins` & writers | Public status boards, shared portfolios, embeddable interactive microsites, live event schedules. Passive viewers read edge-cached snapshots, fact packs and public feeds without joining the WebRTC mesh. |
| **`openAdmission` (authenticated-public)** | `false` (plaintext) | Signed-in account (for a host pass) | Listed `admins` & `moderators` + `$admission.admission.passes` | Public community boards, wikis, or comments where any signed-in user can write with a host pass (a `chronolog/host-attestation/v2` record with `grant: 'pass'`, enrollment action `pass`) without growing `$admission.members` (keeps `$admission` $O(\text{moderators} + \text{bans})$). |
| **`openAdmission` (open-write)** | `false` (plaintext) | None for readers or writers | Listed `admins` & `moderators` (`setOpen`, `setAdmin`, `setModerator`, `vouchAuthor`, `setAntiSpam`) | Open guestbooks, public polls, collaborative community boards—paired with `chronolog/rls` write predicates and `chronolog/quotas`! |
| **`multisigAdmission` / custom `createAdmission({ base, ... })`** | `true` or `false` | ML-DSA-65 identities; optional external WebAuthn P-256 proofs via `crypto@4` | `M`-of-`N` signers (`propose` / `approve`) or custom `{ authorize, verify, admit, query }` overlaid on a preset `base` | Shared treasuries, high-assurance team logs, passkey-gated spaces, or cross-topic invariant enforcement. |

## Make deviations from private E2EE visible

Never let a visitor type personal or confidential information into an unencrypted `openAdmission` page under the impression that it is private. Use the starter's `mountGovernanceBanner` helper (`shared/helpers/governance.mjs`)—or an equivalent clear notice—so that:

- Standard private E2EE pages stay calm and clutter-free, unless an opt-in hosted MCP assistant is connected. Say plainly that hosted MCP is **host-trusted**: the server generates and retains the grant's ML-KEM-768 wrap secret under host-controlled encryption, so the host operator could unwrap that page's keys. The keys exist only in RAM during an `/mcp` request and the grant can be revoked at any time. Every other path (browsers, the agent program, sync and the mailbox) stays blind. `mountGovernanceBanner` shows this notice when a hosted participant is connected.
- Public read-only pages clearly indicate **Public · Read-only (unencrypted)** and explain that anyone with the URL can view and sync peer-to-peer without signing in (with blind mailbox hydration even while the creator is offline).
- Public open-write pages display a prominent warning badge (**Public · Open contributions**) reminding visitors not to enter private secrets, keep author-owned SQL guards (`NEW.author = actor()` / `OLD.author = actor()`) active, and allow admins to mute/block abusive keys (`blockAuthor` / `unblockAuthor`) or require vouching (`setAntiSpam({ requireVouch: true })`).
- Multisig pages surface the active `M-of-N` threshold and any pending proposals awaiting co-signatures. Use `mountMultisigPanel({ root, session, peers, identity, wrapKey })` for 1-click signed join requests with a deterministic 6-digit out-of-band `verificationCode(logId, publicKey, wrapKey)` (`482-917`) and 1-click `approveMultisigAndSeal` co-signing.

## On-log org-group rules and per-group key policy

- **On-log org-group policy (`$admission.admission.groupPolicy.rules`):** Organization and team admission rules live only on the log, in `$admission` (Team plan). Blind hosts and full replicas enforce the same rules, and the host derives its webhook indexes from the signed log. There is no separate host-side policy endpoint.
- **Attested admission is bound to the log.** Host attestations use `chronolog/host-attestation/v2`: the signed payload names the log id, the ML-DSA-65 signing identity, ML-KEM-768 `wrapKey` and an expiry. `$admission` rejects an attestation for another log (`attestation_log_mismatch`), an expired one (`attestation_expired`), or one whose wrap key differs from the member record (`attestation_wrap_key_mismatch`). Each admitted member records `admittedBy`.
- **Read membership through the roster.** Every preset stores `$admission.members` keyed by public key (`{ [publicKey]: record }`, each record naming its `publicKey`), so a custom `initialState` starts from `members: {}`. `session.admission.roster().members` and the `{ kind: 'roster' }` query return the sorted list; `{ kind: 'members', publicKeys }` answers just the keys you name. `ctx.query()` results are deep-frozen: copy before changing one.
- **Invite caps and expiry are on the log.** `createInvite` records `maxUses` and `expiresAtMs`; the kernel rejects a non-administrator admission past the cap (`invite_exhausted`) or authored at or after the expiry (`invite_expired`), with no admin online. The host also refuses both early.
- **An account, not a link, holds a role.** Under ordinary account admission, another device of a member account (subject `device`, host-attested for it) is pre-authorized with the role of the account's highest-ranked member device, never higher: any online member admits it, and the host opens the page's plain URL because the account is a member on the log. Paranoid pages instead hold it for one administrator approval at that role. When `observationSources` governs the owner account, automatic enrollment must wait for current verified source authority; an online administrator must not bypass that condition merely because the account matches. Explicit administrator approval remains a separate grant. The account role ends when every device of that account is removed (`tendril page remove-account <slug> <account-id>`); removing one device does not. Explain which admission route the page uses before promising that sign-in alone lets a new device in.
- **Metadata-hardened private spaces and 2027-ready post-quantum group suites:** Each key group in `$keys.groups` carries its own policy: mandatory post-quantum ML-KEM-768 lockboxes (`minSuite: 'hpke-mlkem768-aes256gcm'` even when omitted), optional `hideEnvelopeAuthor` and `paddingBucketBytes` for anonymous padded envelopes checked against each epoch's `mailboxVerifyKey`, and two pure post-quantum group-key suites with zero classical-only Ed25519 or X25519 fallback:
  - **Key-Tagged TreeKEM (default):** flat or $O(\log N)$ tree distribution (`distribution: 'tree'`) using FIPS 203 ML-KEM-768, FIPS 204 ML-DSA-65, and AES-256-GCM. Large flat groups keep their lockboxes in public CAS (lockbox sets and grant nodes) so rotations name a bounded root reference.
  - **2027-ready PQ-MLS (opt-in, `MLS_256_MLKEM768_AES256GCM_SHA256_MLDSA65`):** RFC 9420 TreeKEM, key schedule, handshake commits, and policy-authorized external commits (`keyring`, `recovery`, `invite`) instantiated strictly with ML-KEM-768 + ML-DSA-65 + AES-256-GCM + SHA-256. MLS handshakes run in an `arrival`-ordered key domain sequenced by the clock, with commit and post-removal exclusion checked deterministically by the pinned PQ-MLS suite (zero RNG in verification). Long-offline members rejoin with an external commit through the same authorization path as self-admission. See [Encrypt topics and rows with key groups](../encrypt-rows-and-scale-group-keys/COOKBOOK.md).
- **Subsets of readers:** org-group rules decide who becomes a member and with which role; declared key groups (`tendril.json` `"groups"`, members `owner`, `account:<id>`, `role:<role>`, `agents`, optional `"agents": false`) decide which members receive which keys. A `role:` selector connects the two.

Initialize a new page with declared groups through the agent so each group's
reducer code starts in its own encrypted partition.

## Keep authentication dependencies explicit

ML-DSA authenticates application operations, host attestations and participant
proofs; ML-KEM-768 protects delivered application keys. OAuth account authentication,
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

## Choose three-axis trust hardening and the Paranoid preset

Hardening is split into **three independent on-log axes** so teams and agents can tighten one boundary without breaking workflows that do not need the others. **Paranoid** is the preset that hardens all three axes together (and removes passkey keyrings):

| Axis | Default (speedy) | Intermediate / Hardened (opt-in) |
| --- | --- | --- |
| **Admission** | Service attestation, 1-RTT self-admission | **Intermediate:** keyring box required. **Hardened (Paranoid):** member co-signature or M-of-N approval; passkey keyrings disabled. |
| **Data path** | Sequencer clock, service-claimed `authorityRoot` and checkpoint roots, `service`-enforced read rules, optional hosted MCP | Author or committee clock; local replay or member claims only; all `service`-enforced paths refused; hosted MCP refused. |
| **Metadata** | Visible outer author, author time, labels, payload sizes, and Layer-2 opaque notification tags | Encrypted outer envelopes hide `author` and `authorTime` (inner values stay intact for key holders) with anonymous `mailboxTag`s, bucket padding, `publicBranding: false`, and **Layer-1 position wakeups only** (Layer-2 opaque tags disabled). |

Keep three axis-interaction rules explicit in governance UI and reviews:

- **Device-attested downgrade guard (`subject: 'device'`):** Weakening any hardened axis (including disabling Paranoid mode) requires an owner-account administrator whose recorded attestation carries `subject: 'device'`. Enforced by the default Biscuit-style Datalog governance rule set, this prevents a compromised admin agent from silently downgrading a hardened log.
- **Metadata + clocks:** Because Hardened Metadata hides outer `author` and `authorTime`, any blind clock ordering hardened-metadata partitions uses `arrival` order (or causal links) rather than `authored` watermarks over outer timestamps.
- **Admission + Data Path:** Combining Hardened Admission with a default service-trusted Data Path still relies on the service's claimed `authorityRoot` for revocation freshness unless clients verify authority locally (asynchronously in the background or by hardening the Data Path axis).

## Unify authority in Biscuit-style Datalog and pair ingress windows with `chronolog/quotas`

Every admission preset (`attestedAdmission`, `openAdmission`, `multisigAdmission`), org-group rule, branch read rule, builder trust rule, and history-selection verifier compiles to one deterministic, stratifiable **Biscuit-style Datalog** authority language (`@chronolog/datalog`), evaluated uniformly through `can(principal, action, resource) @ position` (backed by canonical prolly-tree `authorityRoot` snapshots, never a blind-host-only control replay).

Every `can` answer carries its position, its on-demand provenance proof, and its **enforcement kind** (`cryptographic` vs. `service`), so the Paranoid preset refuses every `service`-enforced path mechanically.

Rate limiting splits cleanly by what needs coordination:

- **Ingress tumbling rate windows (in Datalog authority):** Coarse, $O(1)$ per-bucket admission and notification throttling uses deterministic tumbling windows (`floor(time / window)`) with automatic bucket expiry/GC, keeping authority state $O(\text{active window})$ instead of $O(\text{all history})$. Rules admitted to the ingress profile must be incremental (`O(|affected derived tuples|)`) and use exact-key or projected `NOT EXISTS` for proof-producing negation.
- **Continuous token buckets (in folds via `chronolog/quotas`):** Fine-grained application rate limits—continuous refill, burst allowances, variable per-command weights, and cooldowns—stay inside domain folds using `chronolog/quotas` (`enforcePublicQuota`, `moderateItem`, bounded `maxBuckets`).

## Govern sovereign 3-layer fuel and gas policy

Resource metering scales from free personal Tendrils to smart-contract fee economics without double-wrapping the runtime:

1. **Fixed `UsageVector` + declarative `CostSchedule`:** QuickJS-NG, `chronolog:wasm`, SQLite-CAS, prolly trees, and native/WASM jets all charge the same fixed logical counters (`wasmOps`, `jsTicks`, `sqlSteps`, `pageReads`, `pageWrites`, `casBytes`, `bytesHashed`, `sigVerifies`). An on-log `cost_schedule(Domain, Schedule, From)` register sets integer weights and `perFactMaxFuel` / `perStatementMaxFuel` inside one parameterized `SovereignFuelMeter`—weighting `pageWrites` and `casBytes` provides native storage-growth gas, and seals can freeze the schedule.
2. **Datalog `fuel_budget(Principal, Topic, Budget)`:** Authority rules derive per-invocation fuel caps per role, tumbling-window fuel quotas, optional `unmetered` allowlists (cleared and sealable under Paranoid mode), or prepaid `gasLimit` / paymaster checks via lookup views.
3. **Optional `fee_policy` fold hook:** Domains that need dynamic base fees, escrow, refunds, or fee splits bind a pinned `fee_policy` pre/post hook in their domain fold. Every executed command records its deterministic `UsageVector` in the built-in `outcome` lookup view—even when it aborts with `vm:fuel_exhausted` and rolls back mutations—so failed commands cannot run for free. Verifiers and hosts still enforce their own local `verificationMaxFuel` safety ceiling and fail loudly if a log's sovereign caps exceed it.

## Decide whether a passkey may let the owner's devices in

Organization Home discovery uses verified identity-group membership. Designation and removal also require a delegation in the service database’s `org_home_managers` table. Agents need a `host:manage` grant on the affected pages.

On attested private pages, a passkey keyring (a reader-only `$admission` member with `subject: 'keyring'`) lets the owner's new devices admit themselves with no member online, with exactly the owner grant. It is on by default as an offer (`account` scope), never required, and off in paranoid mode, on multisig and open pages. `tendril page passkey <slug> account|page|off` sets it. See [Open a private page on a new device with a passkey](../open-new-devices-with-a-passkey/COOKBOOK.md).

Paranoid mode is the signed policy value `admission.mode: 'paranoid'` (setting all three trust axes to hardened). Turning it on (`tendril page paranoid <slug> on`) requires administrator authority and removes automatic admissions, all passkey keyrings (including page-scoped ones), Layer-2 opaque notification tags (leaving Layer-1 position wakeups only), and host snapshot distribution. It clears the page's unmetered reducer list where seals allow, refuses hosted MCP and `service`-enforced paths, and makes the host check published-file access without its grant cache. When enabled, the account's paranoid default also requires newly created pages to use it. Turning it off additionally requires a verified owner-account administrator carrying `subject: 'device'`; an agent cannot grant itself that authority by changing its label. An owner device that created genesis without enrolling obtains a verified self-attestation during the explicit `admission.paranoid(false)` action. The self-member proof and policy change are one atomic operation and preserve its existing roles. Disabling paranoid mode permits host snapshot distribution again, but does not restore the unmetered list. Independent computation verification remains mandatory.

## Choose when a new device may display candidate state

Snapshots never confer authority over computed state. Independent replay establishes
verified computation regardless of signer. Non-paranoid UI reads may render candidate
application data immediately, with `basis.state: 'provisional'`, while controls,
code installation, keys, receipts, outgoing messages and exports remain verified.
Paranoid mode keeps verified reads. There is no snapshot-trust setting or
administrator computation shortcut. See [responsive snapshot bootstrap](../boot-and-reconnect-private-pages/COOKBOOK.md#verify-snapshots-against-original-operations).

Refresh membership and action availability on `session.onChange` using verified
access queries. Application data and permissions have different evidence: a
provisional data view never grants a role, and membership changes can arrive
without changing the application digest. Keep drafts and signed operation IDs
through presentation correction.

## Keep host-level administration isolated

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

A target can condition membership on an independently verified source observation. The target supplies local roles; the source supplies facts under its own governance. These are separate decisions: a single owner or multisig may govern the source, but neither an owner signature nor a quorum substitutes for computation verification. Controller rotation explicitly chooses carried generations; reintroducing a controller key does not implicitly restore dropped or revoked grants. See [share verified information](../share-verified-information/COOKBOOK.md).

For accounts configured for Home observation, a new device requires verified source admission; an online administrator's automatic enrollment must not bypass that requirement. Explicit administrator approval and agent grants remain separate authority.
Receive-bridge export requires the original source facts and runtime dependencies needed by its pinned query. Missing content can be hydrated; an incomplete input cut requires expanded evidence. Failed or incomplete verification prevents export.

A proof publisher has no authority to calculate source truth. Sequence authentication proves signatures, and the bounded accepted-record profile checks its pinned governance. Device authority uses complete ordinary pinned replay; target permission remains a local decision. See [programmable sequence proofs](../share-verified-information/COOKBOOK.md#programmable-sequence-proofs).

The pinned authority program has a genesis-pinned controller threshold and explicit controller epochs; ordinary Home membership never supplies controller power. Its commands share the ordinary request ledger and declared history admission. Targets use `session.authority.trust` to map verified source capabilities to local roles. Exact-recipient receive permits authorize only specified key epochs before self-admission, and must not silently pre-admit a device or grant administrator power.

Home's private access group and its authority controllers answer different questions. Personal Home uses owner-only access; organization Home uses administrator access, with agents excluded in both. Each access-group holder can decrypt bridged target history. Controller quorum is not threshold encryption. Retiring a source group epoch disables its receive bridges and requires target key rotation; revoking an authority grant generation retracts the device's conditional membership. Test these independently, including direct signed ingestion and reconnect after missed evidence.

New page genesis sets the publication binding’s `reservedPathRoots` to include `_tendril`, `_publications`, and `~*`. Keep these reservations when installing a custom publication overlay so signed asset trees respect the host’s API and branch routes.

## Home controller genesis

Home declares its custom admission composition explicitly with `homeGovernance`.
The owner resolves that declaration to exact content-addressed source, pins the
controller and outbox policies once, and seals the admission, authority and sender
bindings. The same declaration travels through browser bootstrap and CLI creation.
Combining an undeclared custom admission policy with authority helpers fails;
construction must not silently replace application guards.

The Home composition admits an isolated, valid controller endorsement under its
authority program. Other work, including grant-authorized outbox sends, still
passes Home's steward restrictions. The existing member-change guards preserve
the steward privilege ceiling and prevent direct removal or demotion of the last
human device administrator. Verify these paths alongside controller/steward
identity overlap, private delivery and cold reopening.


New accounts can choose separate page access or create a Personal Home. The owner selects a recovery method inside Home and returns to the original Tendril or invitation. After arrival, an admitted administrator of an owned private Tendril can choose **Connect to Home**. Each target administrator approves the groups that Home can unlock.

A new Home reserves its setup shell on the host; the owner browser creates its pinned authority program and signs the page/application/scope/genesis binding. Personal Home starts with that device as its sole controller. Team setup defaults to this device as its first manager after an explicit Create team Home action. Optional shared-approval settings let the creator select a larger quorum. OAuth group admission and ordinary administrators do not confer controller power. The first device's membership/outbox proposal remains pending until its exact command has enough controller endorsements.


Home’s Devices & access screen includes pending approval requests recovered from
verified original operations. Managers review the scope and permissions and
approve without copying JSON. Known manager devices can be selected by name;
advanced key entry and exact command import remain available. Manager changes
keep existing access by default and preview removal if that choice is cleared.

Home starts its directory and linked-page responders independently of this
panel. The panel checks grants in batches of at most four and publishes the
complete current result; a late batch from a superseded refresh cannot restore
old controls. It subscribes before its first read so changes during startup are
observed too. Pending checks are labeled and do not make directory access depend
on finishing every grant query. Browser checks hold these responses open at
desktop and phone widths, and exercise out-of-order grant completions.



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

## Membership changes and recovery

Membership mutations report success only after accepted materialization. A rejected or sealed removal must leave an actionable error. Connected-page browser-group retirement is labeled separately from removing Home membership. An uncertain endorsement reply is checked against verified votes before asking for a retry.

Home's account deletion confirmation stays in place during billing, domain and connection refreshes for the same account. Closing the confirmation clears the typed text.

A Personal Home can offer account recovery, a saved code, or a passkey. Account recovery gives the service custody of the recovery secret and lets the signed-in owner restore a manager. Recovery enrollment requires a single-approval Home. Team quorums retain their existing approval rules.


Home proposal parsing exposes stable error codes for source mismatch, changed
commands and unsupported wrapper fields. Tests and callers should use those
codes rather than match user-facing wording; native command normalization still
rejects unknown command fields. Keep the error message actionable for people.
