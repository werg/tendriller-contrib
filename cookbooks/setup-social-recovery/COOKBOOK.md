---
id: "setup-social-recovery"
title: "Plan recovery after losing every device, and say what trusted contacts can do today"
summary: "Choose how a person gets back into private pages after total device loss: the host's central access, Home recovery (account copy, passkey or code), a trusted co-admin who seals the keys, or an M-of-N quorum for governance. Threshold guardian recovery (contacts holding key shares) is not available on the page log, so never offer it."
group: "Access and identity"
tags: ["recovery", "guardians", "home", "quorum", "keys", "central-access", "ux"]
choices: ["Which route restores access: the host's sign-in key, Home, a passkey or code, a trusted co-admin, or nothing", "Home recovery kept by the account, a passkey, or a code only", "Roles alone or an M-of-N quorum of co-owners for access changes", "A paranoid page that accepts losing every approved device means losing the page"]
capabilities: []
evidence: "explained"
related: ["open-new-devices-with-a-passkey", "choose-page-governance", "boot-and-reconnect-private-pages", "join-across-devices", "export-and-restore-work"]
sources: ["tendriller:docs/design/HOME_KEYRING.md", "tendriller:docs/design/CUTOVER.md", "tendriller:docs/SECURITY_SCENARIOS.md", "tendriller:contract/keyring.mjs", "tendriller:session/log-home.mjs", "tendriller:session/log-home-keyring.mjs", "tendriller:session/home-link.mjs", "tendriller:session/log-central-access.mjs", "tendriller:session/log-admission.mjs", "tendriller:session/log-governance.mjs", "tendriller:server/src/central-access.ts", "tendriller:server/src/home-recovery.ts", "tendriller:docs/tutorial/shared/helpers/home-recovery.mjs", "tendriller:docs/tutorial/shared/helpers/social-recovery.mjs", "tendriller:docs/tutorial/shared/ui/recovery-panel.mjs", "tendriller:docs/tutorial/templates/home/dashboard.mjs", "tendriller:tools/cli/lib/session.mjs", "tendriller:tools/cli/lib/page-lifecycle.mjs", "tendriller:test/e2e/page-restore.spec.ts", "tendriller:scripts/test/log-page.test.mjs", "tendriller:scripts/test/home-page-access.test.mjs", "tendriller:scripts/test/browser/home-recovery.test.mjs", "tendriller:server/test/central-access.public.test.ts", "chronolog:packages/peer-session/src/log-application.ts", "chronolog:packages/peer-session/src/log-session.ts", "chronolog:packages/peer-session/src/datalog-authority.ts", "chronolog:packages/peer-session/src/social-recovery.ts", "chronolog:packages/peer-session/src/log-restore.test.ts"]
---

# Plan recovery after losing every device, and say what trusted contacts can do today

A private page keeps its data encrypted under key-group keys, and the keys live on members' devices and on keyrings. Losing every device loses the keys unless something else holds them. This cookbook covers the routes that exist now, what each one trusts, and the one thing people ask for that does not exist.

## Not available: guardians and key shares

Earlier versions of Tendriller offered **Trusted Backup Contacts**: M of N contacts each held an encrypted share of a recovery key and could restore a person's keys without being able to read their data. That belonged to the retired v2 session. Chronolog's `social-recovery.ts` is wired only to that session (`setupSocialRecovery`, `requestSocialRecovery`, `approveSocialRecovery`, `completeSocialRecovery`). The page log (`LogApplicationSession`) has none of these, and its authority has no guardian or recovery assertion. Tendriller's CLI refuses `admission recovery-*` with `session_command_unported`, and `docs/design/CUTOVER.md` lists guardians and recovery as a later step.

So do not offer guardians, a 6-digit match code, or "your contacts can get you back in". Three leftovers will mislead you:

- The Home template still mounts `mountRecoveryPanel`. On a page log there is no `$admission` topic to query (`UNKNOWN_TOPIC`), so it should only ever reach its fallback ("backup contacts aren't available here"). Do not copy `helpers/social-recovery.mjs` or `ui/recovery-panel.mjs` into a new page.
- The "Recovery" paragraph in Tendriller's `docs/SECURITY_SCENARIOS.md` still describes `admission recovery-setup` and a guardian threshold. It is stale.
- A page that offers contacts that cannot work is worse than one that says there are none.

## Pick the route

Central access, Home and a passkey assume the person can still sign in to their Tendriller account on the new device, and none restores a lost account. A co-admin is the only route that works without it. A device that joined must then get the keys, and that is what the routes differ on.

| Route | Who can open the page | Host could read the page | Details |
| --- | --- | --- | --- |
| **Central access** (default, private pages) | Any new device of a signed-in account, nobody else online | Yes: the host holds a key | [Central access](../open-new-devices-with-a-passkey/COOKBOOK.md#central-access-the-default) |
| **Home** (page linked to Home) | The owner's new device, through Home | Not by itself (Home's central access or account copy would) | [Home](../open-new-devices-with-a-passkey/COOKBOOK.md#home-open-the-accounts-pages-with-home) |
| **Passkey** | The owner's new device with the synced passkey | No (the account scope trusts the host-served broker code) | [Passkey keyrings](../open-new-devices-with-a-passkey/COOKBOOK.md#passkey-keyrings) |
| **Trusted co-admin** | A person you named, online, seals the keys to the new device | No, but the co-admin reads the page | Below |
| **Quorum of co-owners** | M of N approvers change who holds a role | No, but the approvers read the page | Below |
| **Paranoid page** | Only a device an existing approved device lets in | No | No recovery route |

The first three give the person their own way back. The next two put other people in the path. A paranoid page has no route.

## Home recovery: the account's way back

Home holds `keyring:home` on every private page linked to it, so recovering Home recovers its pages. A new device opens Home through the method chosen at first setup (`homeRecovery.*`):

- **Sign in and it opens** (recommended): the host keeps a copy of the recovery code and releases it only to a signed-in device of the account on Home's log. The service could open Home.
- **Only I hold the key**: a synced passkey copy, or a recovery code the person saves (**Copy code**, then **I saved my code**). Lose both and nobody can recover Home.

Say these trade-offs in one line each, with detail behind a disclosure. The code manages Home and opens its connected private pages, so the person keeps it like a password. A new code retires the old keyring and every copy. On an approval-required Home the code stays private (no account or passkey copy) and approves its own waiting device.

A person who wants contacts to hold pieces can split their saved code with a Shamir tool outside Tendriller and give each contact one piece. Tendriller does not know about the split, cannot check the pieces and does not test this. Offer it only as the person's own practice, and say that anyone holding enough pieces can manage Home and open its pages.

## A trusted co-admin: the closest thing to a backup contact

A member holding the page's keys seals them to any member the group's policy admits, and any member that can `admit` or `deliver_keys` does this. A trusted person who is an administrator of the page restores a returning owner's keys while online. The page's own agent does too while `tendril agent run` is running (`scripts/test/log-page.test.mjs`).

```sh
tendril page invite notes --email sam@example.com --role admin
tendril page devices notes        # who holds access
```

State what this is. It is not zero-read: the co-admin reads the page, and removing them rotates the keys but they keep what they already read. A declared group listed for owners only (`"members": ["owner"]`) reaches only owners, so a co-admin does not restore it. Give it to a second owner you trust fully, or accept that group stays with the owner's own devices. When the person cannot sign in as their old account at all, an administrator can admit the key of their new device by hand (`tendril --page notes admission set-member '{"publicKey":"…","role":"writer"}'`), then keys follow. Compare the device's fingerprint with the person first.

## A quorum for governance

Chronolog's quorum (`setQuorum`, `propose`, `endorse`, and the page's `governance.*` extensions) makes M of N approver accounts the authority for access changes. It recovers **authority**, not keys:

- With 2-of-3 approvers, the other two can remove a lost or stolen owner device and admit a replacement account without the third (`{ proposed }` until the threshold endorses it).
- The new device still needs keys from central access, Home, a passkey, or an online member who seals them. Key delivery is not gated.
- Approvers must be members of the page log. Distinct accounts count once, so one person's devices are one approval. A change that would leave fewer eligible approvers than the threshold is refused (`AUTHORITY_QUORUM_LOCKOUT`), so choose N at least one above M. Proposals lapse after a week.

Setup, the proposal flow and wording are in [Roles by default, a quorum when an organization needs one](../choose-page-governance/COOKBOOK.md#roles-by-default-a-quorum-when-an-organization-needs-one). A quorum is for organizations that want no one person to hold the page. It does not replace a recovery route for one person's keys.

## Paranoid pages

[Paranoid mode](../choose-page-governance/COOKBOOK.md#paranoid-mode) removes every keyring and holds every account back, the owner's included. Home cannot manage the page and central access is unavailable. If every approved device is lost and no other administrator is left, nobody can approve a new device, and the page is gone for the owner. Say so before the person turns it on, and recommend at least two approved devices or a trusted co-admin who stays on the page.

## When the host loses the page

The reverse failure is the service losing the log while devices keep it. Chronolog's `LogApplicationSession` reports `status.hostMissing`, and a device that holds the whole verified history and is an administrator (`status.canRestoreHost`) can call `restoreHost()` to push that history back. The service must keep its sequencer identity. The device re-stores its own lockboxes, and an admitter has to seal keys again for other members. Subscriptions, exported views, checkpoint claims, content and statements the service signed after that device's last sync are not restored (`log-restore.test.ts`).

Tendriller does not call it yet. Its page lifecycle docs say the running agent re-seeds a deleted host copy through `tendril page restore`, but the end-to-end test for the page log is marked `fixme` and `docs/design/CUTOVER.md` lists re-seeding as not yet on the log. Say that devices keep their data and keep a device that holds the whole history. Do not promise the host copy returns.

## Say it plainly

- Name the route that applies to this page: "If you lose every device, signing in on a new one opens this page. Tendriller keeps a key to it." or "Only your passkey or your saved code gets you back in."
- Show whether the host could read the page, and whether a named person could.
- On a page with no route, say so on the page, and offer to set one up.
- Test a route before the person depends on it, and show when it was last tested.

## Verify

1. With central access on, sign in on a second profile of the owner's account with every other device stopped: the page opens (`server/test/central-access.public.test.ts`). Turn it off and check that a fresh device waits.
2. Set up Home recovery with each method. In a fresh profile, open Home with the code while nobody else is online, on an ordinary and an approval-required Home. On the second, only the code is offered (`scripts/test/browser/home-recovery.test.mjs`, `scripts/test/log-page.test.mjs`).
3. With central access and Home off, invite a second account as administrator. Stop the owner's devices, sign the owner in on a new device while the co-admin is online, and check that the keys arrive. Remove the co-admin and check that the keys rotate.
4. Set a 2-of-3 quorum. A gated change returns `{ proposed }`, applies after a second approver endorses it, and a quorum the approvers cannot reach is refused (`scripts/test/home-page-access.test.mjs`).
5. On a paranoid page, check that Devices and access shows no keyrings, central access shows as unavailable, and the page's copy says that losing every approved device loses the page.
6. Search your page for `setupSocialRecovery`, `requestSocialRecovery`, `kind: 'guardians'` and `admission recovery-`. None should remain.
