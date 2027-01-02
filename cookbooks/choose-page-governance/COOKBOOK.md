---
id: "choose-page-governance"
title: "Choose who governs a page and say plainly who can get in"
summary: "Pick the page log's roles, how devices join (sign-in, approval, invite, an open role, an org group), whether one owner device acts alone or M of N approvers must agree, and when to turn on paranoid mode, and show visitors honestly whenever a page is not private."
group: "Access, privacy and governance"
tags: ["authority", "governance", "public", "quorum", "privacy", "admission", "guests", "derivations"]
choices: ["Private page or public page (and which access level)", "Admit signed-in accounts directly or require approval", "Roles alone or an M-of-N quorum for access changes", "Members only, signed-in guests, or anonymous guests — and whose execution claims count", "Ordinary mode or paranoid mode"]
capabilities: []
evidence: "explained"
related: ["boot-and-reconnect-private-pages", "encrypt-rows-and-scale-group-keys", "teams-and-cross-log-delegation", "safeguard-invariants-and-preview-edits"]
sources: ["tendriller:docs/PROTECTED_MERGES.md", "tendriller:docs/design/HOME_KEYRING.md", "tendriller:session/log-home-delegation.ts", "tendriller:session/log-admission.ts", "tendriller:session/log-governance.ts", "tendriller:session/log-page.ts", "tendriller:session/log-home.ts", "tendriller:session/log-central-access.ts", "tendriller:server/src/central-access.ts", "tendriller:server/src/groups/org-groups.ts", "tendriller:docs/tutorial/shared/helpers/home-access.ts", "tendriller:docs/tutorial/shared/helpers/home-setup.ts", "tendriller:docs/tutorial/shared/helpers/page-data.ts", "tendriller:docs/tutorial/templates/home/dashboard.ts", "tendriller:docs/tutorial/templates/desktop/setup.ts", "tendriller:scripts/test/desktop-domain.test.ts", "tendriller:scripts/test/home-page-access.test.ts", "tendriller:scripts/test/browser/home-access.test.ts", "tendriller:scripts/test/browser/home-setup.test.ts", "tendriller:scripts/test/log-page.test.ts", "tendriller:docs/VERIFIED_CHECKPOINTS.md", "tendriller:docs/OPERATIONS.md", "tendriller:server/test/central-access.public.test.ts", "tendriller:server/src/notary-log.ts", "chronolog:packages/peer-session/src/log-application.ts", "chronolog:packages/peer-session/src/datalog-authority.ts", "chronolog:packages/peer-session/src/log-guest-writes.test.ts", "chronolog:packages/verify/src/derivation-deciders.test.ts", "chronolog:packages/verify/src/guest-write-budget.test.ts", "tendriller:server/src/home-account-api.ts", "tendriller:server/src/accounts/access.ts", "tendriller:docs/WASM_OS_INTEGRATION.md", "tendriller:session/page-compute.ts", "chronolog:docs/AUTHORITY_MODEL.md"]
---

# Choose who governs a page and say plainly who can get in

For a busy room, check access changes with several connected visitors. Each
push checks all recipients against one authority snapshot and filters the
notice for each recipient. Test again after revoking one member.

Every Tendriller page runs on one Chronolog page log, and that log's authority decides who is in and what they may do. The defaults suit most pages: the page is private (its app data is encrypted under the page's key group), a signed-in device of a member account joins on the host's sign-in attestation, and an owner's device changes access alone. This cookbook covers the choices on top of that and how to explain them to people.

Choose the release authority before creating a page. For example,
`openLogPage` accepts `track: { sourceLogId, keys: ['std/notes'] }`.
It records a quorum rule named `main`. Connecting a follower uses the recorded
rule, and reopening the page with a different source cannot redirect it.

When withdrawing an invite during a reopen, background cleanup and explicit withdrawal on the same device share a queue so they cannot rotate the same epoch twice.

## Protect repository merges

Repository rights and merge approval are separate decisions. For a sensitive
repository use dual control to require both the enrolled device and a passkey
approval attested by a separate server. Its binding can be sealed permanently.
Check the installed Home panel and source program together. Only use
the following recovery procedure on versions that support offline
enrollment and rotation. If the panel lacks those controls, leave the
binding unsealed until you have a tested recovery path.
Enroll an independent offline recovery public key and keep a second
administrator device. Test recovery before sealing. A current administrator
and that offline key can rotate the owner, service and recovery keys without
changing the refs, mode or seal. This policy applies to the Git main branch.
Device admission, page publication and deployment keep their own rules.

## Know the five roles

The standard roles are `owner`, `admin`, `courier`, `writer` and `reader`. An owner holds everything an administrator does, and an administrator everything the other three do. A key courier reads and hands out keys, but does not write:

| Role | Adds | Typical holder |
| --- | --- | --- |
| `owner` | Governance: other owners and the owner grant, lifting approval, quorum, seals, following another log's list, participant routes, history retention, guest limits, and moderation (bans, withdrawing writes) | The owner account's devices (by default), the agent that created the page, Home's keyring on a linked page |
| `admin` | Admits and removes devices, makes invites, gives any role but `owner` (also as an open role or an org group rule), sets branch read rules, binds programs and publishes releases | A co-manager |
| `courier` | Seals key-group keys to members who lack them | The host's central-access keyring (`keyring:central`) |
| `writer` | Writes the page's data | Collaborators; the default role for a signed-in account the log does not name (none on a page that follows Home: such an account asks to join) |
| `reader` | Reads | Viewers, passkey and invite keyrings |

In Chronolog's `LogApplicationSession` the owner-only checks need the word `govern`, while the `admin` role holds `admit` and `bind`. Read `app.can('admit')` and similar when you decide which controls to show. Do not work it out from role names.

Programs (a reducer's `ctx.can`, SQL `chronolog_can()`) ask for the same grant words as the app does, at the running topic: `read`, `write`, `bind` (binds programs, publishes releases; the admin role holds it), `admit`, `govern` and so on, and words that the log declares (`crm.sales`). `{ at: '/' }` asks about the whole page and `{ who }` about somebody else. Role names (`writer`, `administrator`) are no words: asking one throws `capability:unknown`. `tx.agent` says that the author is an agent account's device, and `tx.guest` that it is a guest's.

## Choose how devices join

By default the host's sign-in attestations let a device of a signed-in account join a page log. A rule at `/` can have newcomers approved first (below). A device with no sign-in joins only through an open role or an invite. On top of that:

| Route | Who gets in | Set it with |
| --- | --- | --- |
| **Sign-in** (default) | A device of an account the log names joins with that account's role. Any other signed-in account joins as `writer`. The owner account gets the owner grant (`owner` unless changed). | `admission.ownerGrant` / `tendril page owner-grant <slug> admin\|writer\|reader` |
| **Approval** | Signed-in devices of accounts the log does not name wait in a join request queue until someone who may admit lets them in. Named accounts, such as the owner's, still join on their attestation, so losing every device never locks the owner out. | `app.approveNewcomers('unnamed')`; `app.approveNewcomers('every')` holds back named accounts too, and `null` ends it |
| **Invite** | Whoever holds the link, with the invite's role, uses and expiry. A link can be one-time, public (up to `max` uses) or email-bound (only that signed-in address). | `admission.invite`, Devices and access, `tendril page invite` |
| **Access level** ("anyone with the link") | `read`: anyone reads, and a signed-in stranger joins as a `reader`. `write`: signed-in visitors also write, as guests. `write-anonymous`: anyone writes as a guest. Needs a public log (a private page is opened to everyone by publishing a public copy). | `tendril page init <slug> --access read\|write\|write-anonymous`, later `tendril page access <slug> <level>` (MCP `page_access`, `admission.access`) |
| **Guest writes** (no joining) | On `write` / `write-anonymous`, a visitor the log names nowhere never joins: it sends commands signed by its own key (on `write`, with the host's sign-in attestation), within the guest topics and limits. Programs see `tx.guest`. | `tendril page guests <slug> --topics … --per-account N`; moderate with `tendril page ban` and `tendril page withdraw [--by …]` (MCP `page_guests`, `page_moderate`) |
| **Org group rule** | Devices of an account the host verified as a member of `github-org:…`, `github-team:…/…` or `google-domain:…` at sign-in (the group travels inside the join attestation). The rule gives at most `writer`, or `courier`. | `app.grant({ subject: 'org:<group>', role })`; `app.revokeGrant` with the same arguments removes the rule and the role it gave |

The join request queue is fair and bounded. It holds 256 requests per log and 8 per account. When it is full, whoever holds the most requests (one account, one invite, or every open join together) loses its oldest, so a flood from one requester never pushes out another person's request. An approver sees each request with its account and a fingerprint (the first 16 hex digits of the device key). Ask the person to compare the fingerprint with the one the waiting device shows. Home's `approveHomeDevice` dialog does this.

A browser-first page refuses `--paranoid`, `--owner-grant` and `--access` at init. Apply them after the owner's first browser has created the log. The page log has no `multisig` authority. For M-of-N, use a quorum (below).

## Say plainly when a page is not private

A public page (`--access read` or higher) keeps its data in plaintext on the log. Anyone with its address reads it, and the host serves its assets to signed-out visitors. At `write` any signed-in visitor may also write, and at `write-anonymous` anyone may. Show this on the page itself, for example **Public · anyone with the link can read** or **Public · anyone can contribute**, and never let a visitor type something confidential into it thinking it is private. Pair open writing with per-author rules in your reducers or SQL (`chronolog/rls`, `OLD.author = actor()`; a guest changes only its own rows), narrow guests to the topics they need, and keep moderation one command away for the page's owner (it needs the `moderate` capability, which only owners hold): `tendril page ban <slug> account:<id>` stops an account, and `tendril page withdraw <slug> --by account:<id>` makes its writes never have happened (every device refolds, the agent program publishes a checkpoint without them, and the service deletes their content; an edge cache may still serve that content for up to 5 minutes).

The page's owner sets history retention, and a quorum gates it. Under
`auto`, the service may discard settled fact bodies covered by the
second-newest domain checkpoint once both thresholds are met. The defaults
are 30 days of age and 10,000 entries in the domain. Authority history and
family facts are retained. Devices trusting a checkpoint verify its claim,
cut and owner or administrator signature. They trust that signer to have
computed the state correctly. If the whole history is required, set
`tendril page retention <slug> all` (MCP `page_retention`) before any pruning.
Changing the policy cannot recreate discarded bodies. Paranoid pages keep
full history for replay.

A private page with an open role is a subtler case. Central access is on by default, so the host seals the page keys to every device that joins with the open role. Anyone with the link can read the page, and the host holds a key to it. Say both. If that is not what the owner wants, close the role or use invites.

Owner management stays signed-in only whatever the page's openness. Hosted MCP grants, outbound connections and org group listings (`_tendril/groups`) are never open to anonymous visitors.

## Roles by default, a quorum when an organization needs one

By default an owner's device changes governance on its own. An organization can require M of N approver accounts instead (a Chronolog rule at `/`, `app.rule`; Tendriller's `governance.*` owner extensions and Home's **Approvals for access changes**):

```js
// In a page or in Home: the page owner's extensions
const call = (name, ...args) => session.extensions.call(name, args);
await call('governance.setQuorum', { threshold: 2, roles: ['owner'] }); // or accounts: ['…']
const { quorum, proposals, approver } = await call('governance.state');
await call('governance.endorse', proposals[0].proposalId);
await call('governance.withdraw', proposalId);                         // the proposer only
await call('governance.setQuorum', null);                              // lifting it is itself a proposal
```

While a quorum is set, every change that only an owner may make (`app.can('govern')`) becomes a proposal. That covers adding or removing an owner, the owner grant, lifting approval or widening its scope, following another log's list, routes, history retention, guest limits, and the quorum itself. What an administrator may do stays direct: joins, admitting, inviting and removing everyone below owner (administrators included), open roles, org group rules, group members and branch read rules, declining requests, requiring approval, and key rotation. So give `admin` only to people who may add another administrator without the approvers.

- A direct gated change is refused with `AUTHORITY_RULE_ASKS` and its assertions. `governed(app, change)` in `session/log-governance.ts` proposes them instead (`app.decided`), so `admission.approve|remove|removeAccount|paranoid|ownerGrant` and Home's `homePages.*` answer `{ proposed }` instead of failing. Tell the person "Proposed. Other approvers can endorse it", not "Done".
- The proposer's device endorses its own proposal. Distinct accounts count once, so one person's several devices are one approval. The assertions apply atomically at the endorsement that reaches the threshold, as if one administrator signed them.
- Proposals lapse after a week by default (at most 30 days) and are bounded per log and per account like join requests. A change that would leave fewer eligible approvers than the threshold is refused.
- Approver `roles` are `owner` or `admin` only. Making a device an approver is a proposal too: binding a key to an approver account directly is refused (`AUTHORITY_RULE_ASKS`). A device counts for an approver account when the sign-in service attests that account for it (its own sign-in, or an approved join request). The quorum therefore trusts the host's sign-in attestations; to trust no host for votes, name approvers by device key (`principals`). A delegated role makes an approver only of a device signed in with an account.
- `describeAssertion` gives each proposal a plain sentence. Keep the exact assertions under a **Technical details** disclosure.

## Govern guest writes and execution claims separately

<a id="govern-guests-and-derivations"></a>

Guest admission gives the word `write` only where the log lets guests write (`tx.guest` tells them from members), and open guest writes do not enable guest execution claims.

| Actor | Source of standing | Reducer boundary |
| --- | --- | --- |
| Member | Admitted device and log role | Normal `ctx.can(...)` roles; explicit capability checks still apply. |
| Signed-in guest | Visitor key plus host sign-in attestation in the fact | Guest standing on opted-in topics; account bans, ingress limits and reducer policy apply. |
| Anonymous guest | Visitor signature with no attested account | Only where `anyone` is configured; key/log limits still apply. |

A guest is **not** a member, a `writer` or an administrator. A standard VFS, SQL or proc-tree command can accept kernel-admitted `tx.guest` writes while RLS, path ACLs and explicit admin checks still apply. A caller-provided `account`, role or display name is not a credential; let a signed-in visitor hide their display name without treating that as anonymous admission. Start with one public topic and separate per-key, per-account and whole-log budgets (fact and content uploads share the budget). On the hosted Worker, the R2 transaction charges newly notarized guest facts and non-empty authenticated guest uploads; retrying an already receipted fact does not consume another fact allowance. Keep guest access to exported views consistent: if a guest cannot read a delegation roster, a request to prove a range of roster keys must also fail.

For example, the Desktop demo preset lets guests with write access close someone else's ordinary shared window for everyone, while pinned windows still require an administrator, watch-only app windows cannot be closed by guests, closing another person's window leaves their process running, and the process tree enforces signal permissions independently.

### Choose who counts as a decider

Use `derive: 'submitters'` on a page to sign each device's own submissions without turning readers into publishers (in Chronolog, `derive.attest: 'own'`). Configure verification separately, and reserve `attest: true` at session scope for devices that also publish replay results.

A replica's derive policy and the log's grants are distinct: the former chooses execute/verify/trust behavior and quorum, while the latter says whose signatures can satisfy it, by the word `decide`. Members decide by their role (`writer`, `admin` and `owner` hold it), and guests don't, even when they write and a reader trusts every signer. Make guest deciders an explicit choice on a limited demo, not an accidental side effect of open writing.

On an owner's `LogApplicationSession` for a **public** page:

```js
import { setAccess, setGuestDeciders, setGuestScope } from '@tendriller/core/log-admission';

await setAccess(app, 'write');                      // signed-in visitors write as guests
await setGuestScope(app, { topics: ['procs'] });
await setGuestDeciders(app, 'signed-in');           // their execution claims count too
// Back to default: members only.
await setGuestDeciders(app, 'none');
```

Tightening policy or banning an account invalidates an ineligible cached quorum, including on cold resume. `setGuestDeciders` does not permit publication, give a member's role, or substitute for replay on a high-assurance page. Test a valid signed-in fact, a forged credential, a signer that loses standing after a claim was cached, and that a guest cannot redirect an existing editor by supplying a process topic in a window command (the manager derives the binding from the process update in the same fact).

## Decide who can supply a public build

The [Wasm OS integration](https://github.com/werg/tendriller/blob/HEAD/docs/WASM_OS_INTEGRATION.md) lets a
public page keep a separate builders policy on its log (the `$builders` topic;
there is no `tendril builders` command, so a page or an agent program reads and writes that topic itself). Choose the builder keys, the
required number of distinct signatures and any independent auditors. Keep
release approval with the page publisher. A worker can supply a result without
gaining permission to publish it.

1. On an administrator device, pass `builders: { builders: [keyA, keyB], threshold: 2 }` to `openNativePage` or `servePageWorker`. Supply distinct ML-DSA public keys. Add independent `verifiers` to resolve disputes, and `auditors` when requiring an audit.
2. On participating devices, choose `compute: 'worker'` to sign execution claims for commands that others sent, or `compute: 'audit'` for an independent replay. Keep credentials on the device. The page refuses these options for private logs.
3. Inspect the policy and challenges with `session.query('$builders', {})`. Write `claim`, `challenge`, `vote`, `reopen` or `pardon` with `session.submit({ updates: [{ topic: '$builders', command, input: { action: command, … } }], operationId })`, after checking the outcome with `session.simulate`.

For a governed release, use `publishSandboxBuild` with the claim evidence in `verification`. Test a disputed claim, a missing audit, a changed tree and a builder sanctioned during upload. All four should block the signature. Reopening a page must preserve the existing policy and sanctions.

If an independent replay disagrees, review the signed claim and the step proof.
The page checks proofs locally and requires independent verifier votes to
impose a sanction. Confirm
the challenged derivation is excluded from mirror reuse and check the settled
policy again after a pardon.

## Paranoid mode, "Only I hold the key", and Verified Pages

- **"Only I hold the key":** Choosing **Only I hold the key** in Personal Home turns off central access (`keyring:central`) for Home and every private page of that account (and for new private pages as soon as Home can open them). The host keeps no key to Home or private pages; new devices of the account open private pages through Home (unlocked via a synced passkey or written recovery code).
- **Paranoid mode:** Paranoid mode is for pages whose admission should trust no host. `admission.paranoid(true, { recoveryCode })` (`tendril page paranoid <slug> on`) has every newcomer approved first, so even the owner's own new device waits for an approved device. It removes central access, Home, passkey, and invite keyrings (rotating the keys) so the host keeps no key, retaining only the optional owner-generated **recovery code** (`admission.recoveryCode.set` / `open`, 64-hex secret never sent to the host, single-use until rotated so losing every approved device need not lock out the owner). Any admitter may require approval. Only an owner's own device, never an agent, lifts it. Under a quorum, lifting it is a proposal. Tell the owner what they give up: no instant opening on new devices, no central access, no hosted `/mcp`, no Cloud Agents, no stateless Page AI Compute (`/_tendril/ai/*`), and no management from Home (Home lists the page's requests and sends the owner to the page). Local `tendril agent run` and local peer inference (`servePeerInference`) remain available.
- **Sign in with Home:** Personal Home also supports **Sign in with Home** (`chronolog/home-signin/v1`), letting relying parties authenticate a user via a Named seat path proof or a Keyless ZK Pseudonym Facet while keeping raw Home secrets inside Home's window.
- **Verified Pages (`tendril verify`):** When even the page's UI must be proved against tampering, a Verified Page (`tendril.json` `"verified"`, built in Lean with `chronolog-ledger`) forbids custom JS/HTML, enforces strict CSP, and gates commands through the Guard's own confirmation sheet. Anyone can verify a live host or Verified Page against an independently pinned release log with `tendril verify <url> --require-verified-page --channel-log-id <64-hex> --channel-url <url>`. See [Verified pages](https://github.com/werg/tendriller/blob/HEAD/docs/VERIFIED_PAGES.md).

## Manage pages from Home

Team Home's Releases panel shows the state of a team's automated releases.
Only the team owner linked to the GitHub repositories can set them up,
pause them or revoke a release there. Team membership alone gives no say.
See [release administration](https://github.com/werg/tendriller/blob/HEAD/docs/RELEASE_ADMINISTRATION.md).

Home is the owner's control room for every private page linked to it. Home's keyring is an owner of each linked page's log, so Home's **Access to connected pages** sheet (`mountConnectedPageAccess`, `homePages.*`) works with the page closed. From it the owner can see who holds access, approve or decline join requests, remove a device, create invite links that carry the keys (email-bound when an address is given), and turn central access on or off. Accounts that are members of Home are managed in Home's **Devices & access**. Linked pages declare Home as an authority source (`setSource('home', { logId })`) and grant roles to `from:home/<audience>` up to a per-page cap (administrator by default): joining devices present seat proofs (`seatOf`), and changes or removals propagate incrementally via `hearFrom` / `tellFollowed`, verified against Home's signed authority root on the page's own log. Removing a device there (`admission.removeHomeDevice`) removes it from Home; once the account has no device left on Home, Home's next step drops it and every page that follows Home takes its roles away (the host moves pages at once, members as they open). The sheet shows whether each page follows Home's list and turns following on or off. A page that follows Home has no default join role, so an account Home does not list asks to join, and the sheet shows the request as not on Home's list; approving a listed account's device inherits Home's role (`tendril page approve <slug> <key> --inherit`). See [Teams and access through Home](../teams-and-cross-log-delegation/COOKBOOK.md).

Under a quorum, the changes it gates become proposals from Home too. Home cannot manage a paranoid page.

Account management is separate from page roles. A signed-in visit to the service resolves (or provisions) the person's canonical Personal Home, and the account controls live only at that Home's `/_tendril/account/*` routes. An arbitrary page, a public reader or a Home that is not the canonical one never gets them. The owner's browser can do everything there. An agent granted to the same canonical Home needs `host:read` to read the overview, usage and activity, and `host:manage` for non-financial changes such as domains, page lifecycle, forks and settings. Agent join codes, revoking agents, OAuth clients or connections, sharing and team changes, and moving the Home pointer also need the agent to be a trusted one. Checkout and the billing portal, spend settings, an agent's delegation level, direct changes to who can open a page, trusted contacts and account deletion answer `owner_browser_required` to every agent, whatever scopes it holds. These host permissions never change the page's signed reducer roles.

Guardian recovery is available: an administrator names trusted contacts (`tendril admission recovery-setup`), and a Personal Home offers them as a recovery method. Choose them as deliberately as an administrator, because the recovery keyring holds the role and key groups its contacts can restore.

**Not available yet:** the page log has no scopes and caveats or custom admission programs. Do not promise them.

## Verify

1. On a page that approves newcomers, sign in on a new device of an account the page does not name: it reads `waiting-approval` until an administrator approves it. The owner's account still joins on sign-in (and waits too after `approveNewcomers('every')`). See the paranoid-mode test in `scripts/test/log-page.test.ts`.
2. Set a 2-of-N quorum and make a gated change (the owner grant, removing an owner): it returns `{ proposed }`, changes nothing until a second approver account endorses it, and the proposer can withdraw it (`scripts/test/home-page-access.test.ts`).
3. From Home, approve, decline and remove on a linked page with the page closed, and switch its central access, with the copy saying the host could read the page while it is on (`scripts/test/browser/home-access.test.ts`).
4. Open a private page with an open `reader` role in a fresh profile: the device gets the keys through central access (`server/test/central-access.public.test.ts`), and the page says that anyone with the link can read it.
5. Turn paranoid mode on (with an optional recovery code) and check that central access, Home, passkey, and invite keyrings are gone from Devices and access and that central access shows as unavailable.
