---
id: "setup-social-recovery"
title: "Plan recovery after losing every device, with trusted contacts or without them"
summary: "Choose how a person gets back into private pages after total device loss: the host's central access, Home recovery (account copy, passkey or code), trusted contacts (any M of N Tendriller accounts restore Home after a day's wait that the owner's devices can cancel, and never see the data), a trusted co-admin who seals the keys, or an M-of-N quorum for governance."
group: "Access and identity"
tags: ["recovery", "guardians", "trusted-contacts", "home", "quorum", "keys", "central-access", "ux"]
choices: ["Which route restores access: the host's sign-in key, Home, a passkey or code, trusted contacts, a trusted co-admin, or nothing", "Home recovery kept by the account, a passkey, a code, or trusted contacts", "Trusted contacts: which people, and how many of them must agree (two of three suggested)", "Roles alone or an M-of-N quorum of co-owners for access changes", "A paranoid page that accepts losing every approved device means losing the page"]
capabilities: []
evidence: "explained"
related: ["open-new-devices-with-a-passkey", "choose-page-governance", "boot-and-reconnect-private-pages", "join-across-devices", "export-and-restore-work"]
sources: ["tendriller:docs/design/HOME_KEYRING.md", "tendriller:docs/SESSION_BOOTSTRAP.md", "tendriller:docs/SECURITY_SCENARIOS.md", "tendriller:contract/keyring.mjs", "tendriller:session/log-home.mjs", "tendriller:session/log-home-keyring.mjs", "tendriller:session/home-link.mjs", "tendriller:session/log-recovery.mjs", "tendriller:session/log-home-guardians.mjs", "tendriller:session/log-central-access.mjs", "tendriller:session/log-admission.mjs", "tendriller:session/log-governance.mjs", "tendriller:server/src/central-access.ts", "tendriller:server/src/home-recovery.ts", "tendriller:server/src/home-guardians.ts", "tendriller:docs/tutorial/shared/helpers/home-recovery.mjs", "tendriller:docs/tutorial/shared/ui/trusted-contacts.mjs", "tendriller:docs/tutorial/templates/home/dashboard.mjs", "tendriller:tools/cli/lib/session.mjs", "tendriller:tools/cli/lib/page-lifecycle.mjs", "tendriller:test/e2e/page-restore.spec.ts", "tendriller:scripts/test/log-page.test.mjs", "tendriller:scripts/test/home-page-access.test.mjs", "tendriller:scripts/test/home-guardians.test.mjs", "tendriller:scripts/test/browser/home-recovery.test.mjs", "tendriller:scripts/test/browser/trusted-contacts.test.mjs", "tendriller:server/test/central-access.public.test.ts", "tendriller:server/test/home-guardians.public.test.ts", "chronolog:docs/ARCHITECTURE.md", "chronolog:packages/peer-session/src/log-application.ts", "chronolog:packages/peer-session/src/log-session.ts", "chronolog:packages/peer-session/src/datalog-authority.ts", "chronolog:packages/peer-session/src/log-restore.test.ts"]
---

# Plan recovery after losing every device, with trusted contacts or without them

A private page keeps its data encrypted under key-group keys, and the keys live on members' devices and on keyrings. Losing every device loses the keys unless something else holds them. This cookbook covers the routes that exist, what each one trusts, and what to tell the person before they depend on one.

## Pick the route

Central access, Home, a passkey and trusted contacts all assume the person can still sign in to their Tendriller account on the new device, and none restores a lost account. A co-admin is the only route that works without it. A device that joined must then get the keys, and that is what the routes differ on.

| Route | Who can open the page | Host could read the page | Details |
| --- | --- | --- | --- |
| **Central access** (default, private pages) | Any new device of a signed-in account, nobody else online | Yes: the host holds a key | [Central access](../open-new-devices-with-a-passkey/COOKBOOK.md#central-access-the-default) |
| **Home** (page linked to Home) | The owner's new device, through Home | Not by itself (Home's central access or account copy would) | [Home](../open-new-devices-with-a-passkey/COOKBOOK.md#home-open-the-accounts-pages-with-home) |
| **Passkey** | The owner's new device with the synced passkey | No (the account scope trusts the host-served broker code) | [Passkey keyrings](../open-new-devices-with-a-passkey/COOKBOOK.md#passkey-keyrings) |
| **Trusted contacts** | The owner's new device, signed in as the owner, once M of N chosen accounts approve after a day's wait | No by itself; the host with M colluding contacts could, unless a device cancels | Below |
| **Trusted co-admin** | A person you named, online, seals the keys to the new device | No, but the co-admin reads the page | Below |
| **Quorum of co-owners** | M of N approvers change who holds a role | No, but the approvers read the page | Below |
| **Paranoid page** | Only a device an existing approved device lets in | No | No recovery route |

Central access, Home and a passkey give the person their own way back. Trusted contacts, a co-admin and a quorum put other people in the path, and of those only trusted contacts never read the page. A paranoid page has no route.

## Home recovery: the account's way back

Home holds `keyring:home` on every private page linked to it, so recovering Home recovers its pages. A new device opens Home through the method chosen at first setup (`homeRecovery.*`):

- **Sign in and it opens** (recommended): the host keeps a copy of the recovery code and releases it only to a signed-in device of the account on Home's log. The service could open Home.
- **Only I hold the key**: a synced passkey copy, or a recovery code the person saves (**Copy code**, then **I saved my code**). Lose both and nobody can recover Home.
- **Trusted contacts**: other Tendriller accounts hold the way back together (next section). Setup keeps a passkey or recovery code until the contacts accept.

Say these trade-offs in one line each, with detail behind a disclosure. The code manages Home and opens its connected private pages, so the person keeps it like a password. A new code retires the old keyring and every copy. On an approval-required Home the code stays private (no account or passkey copy) and approves its own waiting device.

## Trusted contacts: M of N accounts restore Home

Trusted contacts are a Personal Home's third recovery method. The owner picks other Tendriller accounts, and any M of them restore Home on a new device after a day's wait. It is Chronolog's guardian recovery on Home's log, so the contacts hold shares of a recovery key, not the data. Any page log can name guardians the same way (below).

**Choose the people and the threshold.** Suggest two of three. Pick N at least one above M so one unreachable contact does not block recovery, and pick people the person can call or meet, because every approval starts with comparing a code aloud. Offer it as a choice next to the other methods, not as a replacement the person is pushed into.

**Contacts accept in their own Home.** The owner invites by email or by link. The invitation is a one-time link that lasts 30 days; an email-bound one is shown only to an account with that verified email. The contact accepts in their own Home, which makes their guardian key (derived from a secret their Home keeps in its owner-only access directory, so it survives their own device changes). Once enough contacts accepted, **Turn on** names their keys on Home's log with M and the delay. Until then keep the person's passkey or code working.

**What a recovery looks like:**

1. The new device signs in as the owner and asks (**Recover with trusted contacts**). The host's sign-in attestation goes with the request, which is why only the owner's account can ask: another account's device cannot queue a request at all.
2. It shows a **six-digit match code**, the contacts and when the request is ready ("ready in 23 h; ask 2 of Ana, Ben and Chris to approve"). The request lives on Home's log, so a reload resumes it, and the same device can withdraw it (**Cancel request**).
3. Every live device of the owner shows the pending request at the top of Home with **Cancel recovery**. The one-day delay is for that: an owner who did not ask cancels it, and the requesting device gets nothing.
4. Each contact's Home lists the request ("Ana asks for your help getting back into their Home") with the code and the remaining delay, and the host leaves the contact an account notice. The contact calls or meets the owner, and taps **The codes match: approve** only if the owner reads out this exact code. **Not now** leaves it unanswered. Approval opens only once the delay has passed.
5. With M approvals the device rebuilds the recovery keyring by itself, takes Home's role and adopts every key, with nobody else online, then opens Home and its linked pages like any device of the account. An unanswered request lapses a week after it is ready.

**What the contacts hold and see.** Each holds one Shamir share of a recovery secret, sealed to that contact's key. The recovery keyring that secret derives holds the key groups the recovered device will hold: Home's administrator role and the owner account, so the owner-only `access` group too. Contacts never become members of Home and never see its data. The host learns who guards whom and never a share.

**Say the trust statement plainly.** M contacts who collude, together with a host that signs a device in as the owner, could recover Home once the delay passes unless one of the owner's devices cancels. A person who keeps no live device and turned central access off relies on the contacts' honesty for that day. Put it where they choose: "Any 2 of your 3 contacts together can restore your Home after a day's wait, during which any of your devices can cancel. They never see your data."

**On any page log, without Home.** An administrator names guardians by key and threshold, and the recovery role defaults to the setter's own (at most administrator, never owner), so choose them as deliberately as an administrator:

```sh
tendril --page notes admission recovery-setup '{"guardians":[{"publicKey":"…","wrapKey":"…","label":"Ana"}],"threshold":2}'
tendril --page notes admission recovery-status              # guardians, pending requests, this device's match code
tendril --page notes admission recovery-request "new laptop" # on the device that lost access
tendril --page notes admission recovery-approve <device>    # as a guardian, after comparing the code
tendril --page notes admission recovery-cancel [device]
tendril --page notes admission recovery-complete            # once enough guardians approved
```

`recovery-clear` removes the guardians, and replacing or clearing them rotates the keys the old recovery keyring held. When the guardians name the setter's account (as Home's do), only a device signed in as that account can ask. Without an account, anyone the log has not removed may ask, one request per device and at most 32 at a time; a full queue refuses new requests rather than dropping one. Under an M-of-N quorum, naming guardians who recover an administrator role is a proposal. The starter's `ui/trusted-contacts` (`mountTrustedContacts`, `mountRecoveryRequest`, `mountPageRecovery`) shows the panels Home uses; adapt it, and keep its match code and cancel control.

## A trusted co-admin: a person who seals the keys

A member holding the page's keys seals them to any member the group's policy admits, and any member that can `admit` or `deliver_keys` does this. A trusted person who is an administrator of the page restores a returning owner's keys while online. The page's own agent does too while `tendril agent run` is running (`scripts/test/log-page.test.mjs`).

```sh
tendril page invite notes --email sam@example.com --role admin
tendril page devices notes        # who holds access
```

State what this is. Unlike a trusted contact, a co-admin is a member and reads the page, and removing them rotates the keys but they keep what they already read. A declared group listed for owners only (`"members": ["owner"]`) reaches only owners, so a co-admin does not restore it. Give it to a second owner you trust fully, or accept that group stays with the owner's own devices (trusted contacts of a Home do reach it, because the recovery keyring holds the owner account's groups). When the person cannot sign in as their old account at all, an administrator can admit the key of their new device by hand (`tendril --page notes admission set-member '{"publicKey":"…","role":"writer"}'`), then keys follow. Compare the device's fingerprint with the person first.

## A quorum for governance

Chronolog's quorum (`setQuorum`, `propose`, `endorse`, and the page's `governance.*` extensions) makes M of N approver accounts the authority for access changes. It recovers **authority**, not keys:

- With 2-of-3 approvers, the other two can remove a lost or stolen owner device and admit a replacement account without the third (`{ proposed }` until the threshold endorses it).
- The new device still needs keys from central access, Home, a passkey, trusted contacts, or an online member who seals them. Key delivery is not gated.
- Approvers must be members of the page log. Distinct accounts count once, so one person's devices are one approval. A change that would leave fewer eligible approvers than the threshold is refused (`AUTHORITY_QUORUM_LOCKOUT`), so choose N at least one above M. Proposals lapse after a week.

Setup, the proposal flow and wording are in [Roles by default, a quorum when an organization needs one](../choose-page-governance/COOKBOOK.md#roles-by-default-a-quorum-when-an-organization-needs-one). A quorum is for organizations that want no one person to hold the page. It does not replace a recovery route for one person's keys.

## Paranoid pages

[Paranoid mode](../choose-page-governance/COOKBOOK.md#paranoid-mode) removes every keyring and holds every account back, the owner's included. Home cannot manage the page and central access is unavailable. Tendriller documents no recovery route for it, so do not promise trusted contacts there. If every approved device is lost and no other administrator is left, nobody can approve a new device, and the page is gone for the owner. Say so before the person turns it on, and recommend at least two approved devices or a trusted co-admin who stays on the page.

## When the host loses the page

The reverse failure is the service losing the log while devices keep it. Chronolog's `LogApplicationSession` reports `status.hostMissing`, and a device that holds the whole verified history and is an administrator (`status.canRestoreHost`) can call `restoreHost()` to push that history back. The service must keep its sequencer identity. The device re-stores its own lockboxes, and an admitter has to seal keys again for other members. Subscriptions, exported views, checkpoint claims, content and statements the service signed after that device's last sync are not restored (`log-restore.test.ts`).

Tendriller calls it. When the service names the page's lost log (`restoreLogId` in the page info, or `LOG_NOT_FOUND`), the page never starts another log: an administrator's device, or the running agent, that holds the whole verified history gives the service its log back with `restoreHost()` (`tendril page restore` with `tendril agent run` re-seeds a deleted host copy the same way). A device that kept the log but cannot restore it opens offline with `awaitingRestore`, and one that did not keep it gets `PAGE_LOG_AWAITING_RESTORE`. Say that devices keep their data and that a device holding the whole history brings the page back. Do not promise a restore without one, or that what the service signed after that device's last sync returns.

## Say it plainly

- Name the route that applies to this page: "If you lose every device, signing in on a new one opens this page. Tendriller keeps a key to it." or "Only your passkey or your saved code gets you back in." or "Any 2 of Ana, Ben and Chris can get you back in after a day, and you can stop it from any of your devices."
- Show whether the host could read the page, and whether a named person could.
- On a page with no route, say so on the page, and offer to set one up.
- Test a route before the person depends on it, and show when it was last tested.

## Verify

1. With central access on, sign in on a second profile of the owner's account with every other device stopped: the page opens (`server/test/central-access.public.test.ts`). Turn it off and check that a fresh device waits.
2. Set up Home recovery with each method. In a fresh profile, open Home with the code while nobody else is online, on an ordinary and an approval-required Home. On the second, only the code is offered (`scripts/test/browser/home-recovery.test.mjs`, `scripts/test/log-page.test.mjs`).
3. Set up trusted contacts (2 of 3, each accepting in their own Home). In a fresh profile signed in as the owner, request recovery and check that the match code, the contacts and the ready time show, and that each contact's Home lists the same code (`scripts/test/browser/trusted-contacts.test.mjs`).
4. Before the delay ends, cancel from a live owner device and check that the request disappears and the new device gets nothing. Then let a request pass the delay: a non-contact is refused, two contacts approve, the device completes by itself with no owner device online, and it opens a linked private page (`scripts/test/home-guardians.test.mjs`).
5. Check that an account that is not the owner cannot queue a request, that the host answers a contact only for Homes whose log lists its key now, and that an unanswered request lapses a week after it is ready (`server/test/home-guardians.public.test.ts`).
6. With central access and Home off, invite a second account as administrator. Stop the owner's devices, sign the owner in on a new device while the co-admin is online, and check that the keys arrive. Remove the co-admin and check that the keys rotate.
7. Set a 2-of-3 quorum. A gated change returns `{ proposed }`, applies after a second approver endorses it, and a quorum the approvers cannot reach is refused (`scripts/test/home-page-access.test.mjs`).
8. On a paranoid page, check that Devices and access shows no keyrings, central access shows as unavailable, and the page's copy says that losing every approved device loses the page.
9. Search your page for `setupSocialRecovery`, `requestSocialRecovery`, `mountRecoveryPanel` and `social-recovery.mjs`. They belonged to the retired session and are gone; trusted contacts use `homeGuardians.*`, `homeGuardian.*` and `recovery.*`.
