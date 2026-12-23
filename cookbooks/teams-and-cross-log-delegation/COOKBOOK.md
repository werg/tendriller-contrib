---
id: teams-and-cross-log-delegation
title: Teams, directory URLs, and access through Home
summary: Keep Team directory ownership on the host, and let one log decide who holds roles on many others. A Personal Home publishes its people's page roles as a signed delegation view, and a team has a host-kept roster log that publishes the team's members the same way; each linked page log imports them, delegates up to a cap, and verifies every cut itself. The host moves pages to each new cut (for a team removal, before the request returns), members move paranoid pages, and a page's own removal always wins.
group: Coordinate participants
tags: ["teams", "authority", "delegation", "directory-urls", "cross-log", "paranoid", "home"]
choices: ["Follow Home's list or keep a page's own access only", "Cap what Home may give on a page (administrator by default)", "Host moves pages (central access) or members move them as they open (paranoid)", "Approve unlisted accounts with a fixed role, listed ones to inherit"]
capabilities: ["Chronolog application session", "Cross-log delegation views"]
evidence: exercised
related: ["upstream-templates-and-cross-log-updates", "coordinate-participants", "boot-and-reconnect-private-pages"]
sources: ["tendriller:session/log-home-delegation.mjs", "tendriller:session/log-home.mjs", "tendriller:session/log-home-keyring.mjs", "tendriller:session/log-page.mjs", "tendriller:server/src/home-delegation.ts", "tendriller:server/src/log-service.ts", "tendriller:docs/design/HOME_KEYRING.md", "tendriller:docs/tutorial/shared/helpers/home-access.mjs", "tendriller:scripts/test/home-delegation.test.mjs", "tendriller:server/test/home-delegation.public.test.ts", "tendriller:session/log-admission.mjs", "tendriller:server/src/teams.ts", "tendriller:server/src/team-roster.ts", "tendriller:scripts/bench/home-scale.mjs", "tendriller:server/src/access.ts", "tendriller:docs/design/TEAMS_AND_AUTHORITY_DELEGATION.md", "chronolog:docs/ARCHITECTURE.md", "chronolog:packages/peer-session/src/datalog-authority.ts", "chronolog:packages/peer-session/src/log-application.ts", "chronolog:packages/verify/src/authority-delegation.property.test.ts", "tendriller:docs/WASM_OS_INTEGRATION.md", "chronolog:packages/peer-session/src/log-anchors.ts"]
---

# Teams and access through Home

Keep the Home delegation roster private across every read path. Test anonymous
whole-view reads, single-key proofs and range proofs. Each should be refused
even when the page itself is public.

A release advisory never grants a team role. Hosted MCP reads cached channel notices and host notices separately, even when both concern the same page.

## When to use this pattern

Use it when one place should decide who may open many pages: a person's Personal Home for their own
pages, with partners or family listed on it. The Home keeps the list; every page it links checks that
list on its own log. Removing someone in Home removes their roles on every page that follows Home,
including pages with no device online.

Use a Team for shared directory ownership, billing and routing that should not depend on one
person's email. The Team directory is host metadata: by itself it grants no role on a page log. A
team's Home and the pages that follow its roster log do give its members roles through a signed
delegation view (below).

## Teams and directory routes

The Home UI offers **Teams → Create a team**, and the CLI provides
`tendril team list|show|create|invite|mount|unmount|transfer`. Invites are consent-based single-use
links (no email enumeration):

```text
POST /api/teams
  { "slug": "acme-studio", "name": "Acme Studio" }
POST /api/teams/acme-studio/invites
  { "role": "admin", "email": "bob@acme.test", "label": "Bob" }
  -> returns /team/invite/acme-studio/<token> (the recipient accepts it)
POST /api/teams/acme-studio/transfer
  { "pageId": "<12-char-id>", "path": "roadmap" }
```

Visits to `/@<team>`, `/@<team>/<path>` and `/templates/<name>` redirect to each page's own origin,
so storage and decrypted data stay separate. Accepting an invite consumes the link and writes the
membership in one transaction; a removed member cannot reuse it. Team removal withdraws host page
sessions with the membership change. Neither the directory nor an invite admits a device to a private
page log: the page's own log decides that, and it takes a role from a roster only through a view it
imported and verified. Public guest standing and execution-claim eligibility are separate from
roster delegation; dropping a delegated role does not close an independently open guest path.
Choose that policy explicitly using [guest governance](../govern-guests-and-derivations/COOKBOOK.md).

## Home publishes its list

A Personal Home lists the people who hold access through it: the accounts on Home that hold a Home
device, each with its Home role, and the owner accounts Home's own log names. Home publishes them as a
Chronolog delegation view (`chronolog-delegation-view/v1`, view name `delegation`), one entry per
account, whenever its roster changes; a burst of changes becomes one cut, and an unchanged list
publishes nothing.

| Role on Home | Role Home gives on its pages |
| --- | --- |
| owner | admin |
| admin | admin |
| writer | writer |
| reader | reader |

A delegation never gives `owner`. The owner's account administers its pages through Home; the device
that created a page stays its owner. Keyrings, agents and devices without an account are not listed:
a page device has its own key on each page origin, so the account is what a page can recognize.
Only an owner's or administrator's Home device can publish (`bind` on Home's log). Home's view only
lists what Home's own log decides: a member whose Home role comes only from a team's roster is not on
it (the roster is its own view, below).

A view holds up to 100,000 entries, so it is not the limit for a household or a company. Cost follows
the change, not the list: a publish carries `{ set, removed }` against the latest cut
(`publishDelegationView({ set, removed })`; a first cut or a racing publish sends the whole list), a
page's import carries only what changed since the cut it holds, and a reader pages a cut and, with
`since`, reads only the entries that changed (`readExportedView`). Do not read or write a whole list
to change one person.

```js
// Home's Worker (session/log-home.mjs does this for you)
const grants = homeDelegationGrants(homeRoster(app));      // [{ accountId, role }]
await publishHomeDelegation(app, grants);                   // { set, removed } against the last cut, or nothing
```

### An organization Home follows the host's roster

A team's Home and its pages also follow the team's members, with or without a Home device. The host
keeps one **team roster log** per team (`server/src/team-roster.ts`), alongside Home's log on the same
R2-backed service. Its only member is an identity
the host derives from a separate per-team secret. Whenever the team's roster changes (a member joins through an
invite, leaves or is removed, changes role or expiry, or the team or a member's account is deleted),
the host publishes that log's delegation view, named `roster` (entries `account:<id>`), and moves the
logs that follow it before the change returns:

| Roster role | Role in the `roster` view | Role Home and pages give |
| --- | --- | --- |
| owner | admin | admin |
| admin | admin | admin |
| member | writer | writer |
| billing | none (not listed) | none |

Each entry expires with its membership.

- **Followed beside Home.** An organization's Home and each page that follows it import the roster
  view under the alias `roster` (`delegateToRoster`, set up by `linkPageToHome` next to `home`) and
  delegate to it up to `admin`; a page's cap applies to the roster as it does to Home. A member holds
  its roster role on Home and on the team's pages at first sign-in, device or not. `homeRoster` shows
  the members as Home's log imported them.
- **Removals land first.** A member who leaves, or an account the host deletes, loses the role with
  the next cut, and the host moves Home and every following page to that cut before the removal
  request returns (the answer waits at most about ten seconds; the rest continues and is retried).
  No administrator's Home device has to be open, and no timer has to fire.
- **Retried until it lands.** A change is durable before it is announced: the same batch that changes
  the membership bumps the team's roster revision, and Home's object records the revision each cut
  carries. A cut Home's object did not take (unreachable, failed) is retried with backoff (15 seconds,
  growing fourfold up to an hour) by the next request that touches the team, when a team page or the
  team's Home opens, and by a scheduled sweep. Deleting a team keeps a tombstone until Home publishes
  the roster log's last, empty cut, so pages that followed the team take it and stop granting its
  members roles.
- **Trust is unchanged.** The host's team records already drove page roles. Whoever controls them (the
  host, or a team owner or administrator through it) can give any account up to administrator on an
  organization's Home and on every page that follows the roster, at most up to each log's `maxRole`.
  The roster log changes who signs the cut (an identity the host keeps, not an administrator's Home
  device), not whose word it is. A page that should not trust it lowers the cap
  (`homePages.follow(page, true, { maxRole: 'writer' })`) or stops following. Home cannot act on a
  paranoid page (`HOME_PAGE_PARANOID`): one of its own approved owner devices changes that there, and
  its approvals still decide which devices join. A Personal Home follows no roster:
  nothing the host says lists anyone there.

## A page follows Home

Linking a page to Home (`linkPageToHome`, run as one of the page's owner devices opens it) imports
Home's view under the alias `home` and delegates to it:

```js
await page.importView({ alias: 'home', sourceHost: homeLog, sourceLogId: homeLogId, viewName: 'delegation' });
await page.setDelegation('home', 'admin');                  // the cap; no staleness bound
```

`homeLog` is the page's route to its owner's Home log through the page's own host
(`_tendril/log/home/*`). A team's page, or the team's Home itself, also imports the roster log's view
under the alias `roster` through `_tendril/log/roster/*`, and delegates to it the same way. The page
log verifies the source log creator’s signature over the log, domain, view name, `cutTimeMs`
and `viewRoot`. It recomputes that root from the
changes the import carries (only what changed since the cut it holds, in several facts when a change is
large); nobody, the host included, can hand it a list the source did not publish.

- A device of a listed account joins the page and holds the role Home gives, capped at the page's
  limit. A page's own grants still count: the stronger role wins.
- The cap is the per-page override. Home's **Access to connected pages** sheet shows, per page,
  whether it follows Home's list, its cap, and as of which cut (and whether Home has published a
  later one). **Stop following** removes the delegation; the page then keeps only the access its own
  log grants, and opening it again does not turn following back on.
- Under an M-of-N quorum on the page, changing the delegation is a proposal the approvers endorse.

No staleness bound is set. Home publishes only when its list changes and no Home device stays online
to republish, so a bound would lapse everyone's roles on a quiet Home. Removals travel by push
instead.

## Moving a page to Home's latest cut

Any member may move a page to a later cut: it only relays the signed view cut, not a new grant of its own.

- **The host.** A following page subscribes with its Home on the host. Right after Home
  publishes, the host moves each following page that keeps central access as that page's keyring (a key
  courier on the page log), carrying only the changes since the cut last pushed. A removal reaches
  pages with no device online. The roster works the same way: the host publishes the roster log's cut,
  moves Home's own log first, and answers the roster change after the followers were told.
- **Members.** Every member device moves its page as it opens (`followHomeDelegation`,
  `followRosterDelegation`). On a paranoid page, or with central access off, that is the only way.

## Removal

When an account's last Home device is removed, Home publishes its list without it. On each page that
follows Home:

- The account's delegated role goes with the next cut, on the page's log itself. A page that follows
  Home has no default join role (its `@signed-in` grant is removed right after `setDelegation`), so a signed-in device holds only what its account's role, Home's list, an org
  group rule, an invite or its own approval gives it. A dropped account's devices hold nothing, with
  no host involvement, and the host's sign-in mirror follows what the log's authority grants.
- Turning following on keeps everyone's access: devices that held the default role are admitted
  with it as the page's own grant first. Turning it off removes the devices Home's list took out,
  then restores the default, so what Home took away stays away.
- An account the page names no other way that signs in (a guest link, a team rule) becomes a join
  request with role `null`. Home's sheet shows it as not on Home's list and lets it in with a role
  of its own (`writer` unless one is chosen).
- Approving a listed account's device inherits (`approveJoin(device, 'inherit')`): it holds what its
  account's sources give it, now and later. A paranoid page trusts no host sign-in, so every device
  waits for approval there, but approved devices of listed accounts follow Home's list too.
- A page's own removal (`revoke_device`) always wins: a device the page removed holds no role,
  whatever Home lists.

Revocation cannot recall what a device already downloaded. A page that does not follow Home has the
account's devices removed one by one by Home, acting as the page's Home keyring.

### Follow up on compute access

For a public page using the [Wasm OS integration](https://github.com/werg/tendriller/pull/197),
review the separate `$builders` policy when someone leaves a team. Check their
builder, verifier and auditor keys with `page_builders`. A change to the Home
roster does not edit those lists. Review the managing agent's grant and its
assigned processes separately. After modifying access, verify the page's
settled policy before accepting another build.

## Privacy

Home's view is its roster. Tendriller serves it on Home's origin only to Home's owner and to the
accounts its latest cut lists, and to the owner's own pages through their host (to the page owner
always, to anyone else signed in on the page while that page follows Home). Other exported views
stay public.

The team roster log is served only through `_tendril/log/roster/*`: on the team's Home to its active
members and to an agent that manages Home, and on a team's page to the pages that follow it and the
agents that manage them (a page's host forwards the call to Home's object, which answers only the
team's pages). The generic log routes refuse every call that names it. Keep the roster's member list
out of anything public.

## Verify it

- Link a page to Home and list a second account on Home: its new device joins the page without
  approval and holds the role Home gives.
- Remove that account in Home: the host moves the page (no page device online), and its devices hold
  no role on the page's log (its authority view grants them nothing).
- Sign in on the page with an account Home does not list: it waits as a join request in Home's sheet.
- On a paranoid page, approve a listed account's device (it inherits), drop the account in Home, and
  confirm the next cut takes its role away.
- Remove a listed account's device on the page itself and confirm it stays out.
- On a team's Home, add a roster member with no Home device: its first sign-in on a team page holds
  the mapped role. Remove it from the team with every device stopped: the host moves the page before the
  removal returns and the member's role is gone (`server/test/home-delegation.public.test.ts`).
- Make Home's object refuse once while a member is removed: the change lands by the next request that
  touches the team, a team page or Home opening, or the sweep. Delete a team the same way and check
  that its pages take the empty cut.
- Change one person on a Home that lists 1,000, and again on one that lists 10,000: the publish
  carries one entry, and a following page reads and writes in proportion to the change, not to the list
  (`scripts/bench/home-scale.mjs`).
- Read Home's view anonymously on Home's origin and confirm the refusal.

Include a reconnect in the removal test. Wait for `caughtUp()` on each log
before comparing the roster and the page. A socket notification alone does
not establish which delegation cut the page has applied.

## Limits

Team-owned pages follow their team's Home, and personal pages their owner's Personal Home. An agent
that manages a page learns Home's log, and the roster log of a team's page, in its `log/page` and
reaches them through the page API (`log/home/*`, `log/roster/*`), so a page the agent creates follows
Home and the roster with no owner device. The host's
central-access keyring cannot set following up: it is a key courier, and declaring an import or a
delegation needs `bind` and `admin`.

A Personal Home lists accounts that hold a Home device, and owner accounts Home's own log names; an
organization Home also follows the team's roster log. Delegation by account relies on the host's sign-in attestation, which paranoid mode does not trust for admission;
delegation by device key works there, but Home does not list device keys today.

## Run the checkpoint-backed checks

Run `npm run test:recipes -- teams-and-cross-log-delegation` against the pinned
siblings. See the [recipe check setup](../../guides/validation.md#run-the-checkpoint-backed-recipes)
for precisely what is exercised and what still needs a browser or deployed-host rehearsal.
