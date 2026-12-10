---
id: "open-new-devices-with-a-passkey"
title: "Open a private page on a new device with nobody else online"
summary: "Give a newly admitted device the page keys without waiting for another member: central access (the host's key, on by default), the owner's Home, an invite link that carries the keys, a passkey keyring, or a Home recovery code, and say honestly who could read the page with each."
group: "Access and identity"
tags: ["devices", "keys", "home", "passkey", "recovery", "central-access", "ux"]
choices: ["Central access on or off", "Link the page to Home", "Offer a passkey: account-wide, per page, or none", "Home recovery: kept by the account, a passkey, or a code only"]
capabilities: []
evidence: "explained"
related: ["choose-page-governance", "boot-and-reconnect-private-pages", "join-across-devices", "setup-social-recovery"]
sources: ["tendriller:docs/design/HOME_KEYRING.md", "tendriller:docs/PASSKEY_UNLOCK.md", "tendriller:session/log-admission.mjs", "tendriller:session/log-central-access.mjs", "tendriller:server/src/central-access.ts", "tendriller:session/log-home.mjs", "tendriller:session/log-home-keyring.mjs", "tendriller:session/home-link.mjs", "tendriller:session/log-invite-keyring.mjs", "tendriller:contract/keyring.mjs", "tendriller:server/src/passkey-broker.ts", "tendriller:docs/tutorial/shared/helpers/passkey.mjs", "tendriller:docs/tutorial/shared/helpers/home-recovery.mjs", "tendriller:docs/tutorial/shared/helpers/home-access.mjs", "tendriller:docs/tutorial/shared/helpers/devices-view.mjs", "tendriller:scripts/test/log-page.test.mjs", "tendriller:scripts/test/home-page-access.test.mjs", "tendriller:server/test/central-access.public.test.ts", "tendriller:scripts/test/browser/passkey-unlock.test.mjs", "tendriller:scripts/test/browser/home-recovery.test.mjs", "chronolog:packages/peer-session/src/log-application.ts"]
---

# Open a private page on a new device with nobody else online

A private page encrypts its data under key-group keys, and a new device starts with none. Joining the page log (by sign-in, invite or open role) makes the device a member. A member that holds the keys still has to seal them to it. If the laptop is closed and the agent is stopped, the new phone joins but shows "waiting for its key" (`waitingForKeys` in `admission.state`). Each route below removes that wait. Each is a member of the page log that holds the keys on someone's behalf, a **keyring**, and they differ in who holds its secret.

## Pick the routes

| Route | Keyring (role) | Secret held by | New device does | Host could read the page |
| --- | --- | --- | --- | --- |
| **Central access** (default for private pages) | `keyring:central` (`key-courier`) | The host | Nothing: the host seals the keys after it joins | Yes |
| **Home** | `keyring:home` (`owner`) | The owner's Home, sealed to Home's inbox key | **Open with Home** | No more than its sign-in already allows |
| **Invite link that carries keys** | `keyring:invite:<id>` (`reader`) | Whoever holds the link | Opens the link | No |
| **Passkey** | `keyring:account` or `keyring:page` (`reader`) | The owner's synced passkey | **Open with passkey** | No (the `account` scope trusts the host-served broker code) |
| **Home recovery** (for Home itself) | `keyring:recovery` on Home's log | The account, a passkey, or a saved code | Opens Home, which can then open its pages | With the account copy, yes |

These routes deliver keys to a device that has already joined. Except for invites, they admit nobody. A paranoid page (approval for every device) has none of them: there, every key holder was approved by an existing device.

## Central access: the default

The host keeps one 32-byte secret per private page log, Home's included, and offers the keyring it derives to the owner's device. An administrator device admits it as a key courier, with its wrap key in the same fact (`syncCentralAccess`, run whenever the page opens). Members then seal it every epoch's keys. After each authority change the host seals the current keys to every member the group's policy admits that lacks them: the owner's new devices, invitees, and devices that joined with an open role. Nothing else needs to be online.

The trade-off is real, so show it in the owner's words (`CENTRAL_ACCESS_COPY` in `@tendriller/kit/helpers/home-access`): "Tendriller keeps a key to this, so any new device you sign in on opens it right away, with nothing else online. The trade-off: the host could read it." The owner turns it off on Home's card, in a page's row of Home's **Access to connected pages**, by removing **Central access (host)** in the page's Devices and access, or with `DELETE _tendril/log/central-access`. Turning it off removes the keyring and rotates the page keys, and the host forgets its secret. Turning it back on makes a new secret. Public pages have no keys to keep. Paranoid pages never get central access.

## Home: open the account's pages with Home

At first setup Home publishes an inbox key (an ML-KEM-768 public key). Whenever an administrator device that holds a private page's keys opens the page (the creating agent or the owner's browser), it links the page to Home by itself (`linkPageToHome`). It makes a secret, seals it to Home's inbox (`tendriller/home-keyring/v1`, bound to the log), stores the seal at the host, and admits the keyring the secret derives, with Home closed. A page has one Home keyring, the one the host's seal names: the host replaces a seal only while it still names the keyring the device saw (`replaces`), so when the agent and the browser link at once the second adopts the first's keyring, and any administrator device removes every other `keyring:home` member it finds (each removal rotates the page keys). A Home without an inbox yet can link by hand through **Connect to Home**.

A device of the owner's account that has joined but holds no key sees **Open with Home** (`homeUnlock` in the admission state; `requestHomeUnlock` in `session/home-link.mjs`). Home opens in a pop-up, opening itself first if needed. It confirms with the host that the page is the account's at that origin and log, opens the seal, and hands the secret to that page origin only. The page's Worker then opens the keys sealed to `keyring:home`. Home's inbox key never leaves Home, and each page only ever sees its own secret.

Home's keyring is an owner of the page, which also lets Home manage the page's access with the page closed (see [page governance](../choose-page-governance/COOKBOOK.md#manage-pages-from-home)). Removing `keyring:home` (**Disconnect from Home**) rotates the page keys and ends the link.

## Invite links that carry the keys

When a device that holds a private page's keys creates an invite, it also admits a reader keyring whose keys derive from the invite token in the link's fragment. Browsers never send that token to the host. The invitee joins with the invite and adopts the keys sealed to that keyring (`admission.redeem`), so nobody else need be online. Two limits to state:

- The keyring is a reader. A declared group for writers or owners only still waits for an online member, or for central access.
- Until the invite is used up, expires or is withdrawn, whoever holds the link reads what is sealed to it: the link is the key. Withdrawing the invite retires its keyring (rotating the keys), and so does the next administrator visit after it expired or was used up. An invite made without the keys (hosted MCP) carries none (`carriesKeys: false`).

## Passkey keyrings

A passkey's WebAuthn PRF output yields a per-page secret. From it, `contract/keyring.mjs` derives an ML-DSA-65 and an ML-KEM-768 key for one log. An administrator device enrolls the keyring once (`admission.keyring.enroll`, returning `{ keyring, scope, created, repaired }`), and later rotations seal to it with no prompt. Enrolling again is idempotent and repairing (for passkey, Connect to Home and Home recovery set-ups alike): it stores any wrap key or lockboxes the host lacks and answers only once the host holds them all (`MEMBER_KEYS_NOT_STORED` otherwise; a slot holding something else is refused). A new device of the owner's account that has already joined taps **Open with passkey** (`admission.keyring.unlock`). It keeps each key only if it matches the commitment the log names for that epoch, and the host serves only ciphertext.

| Scope | Passkey | Choose when |
| --- | --- | --- |
| `account` (default) | One passkey for all pages, through the host-served broker iframe, which hands each page origin only a secret derived for it | Almost always |
| `page` | One per page, on the page origin | The owner does not trust the host-served broker, or the page has a custom domain |
| `off` | None | New devices must wait for a member, central access or Home |

```sh
tendril page passkey notes            # status: the offer and the keyrings on the log
tendril page passkey notes page       # per-page passkey (rebuilds and republishes the page)
tendril page passkey notes off        # no offer; removes the keyrings (rotates the keys)
```

Browsers without PRF never see a passkey button. Passkeys do not cross ecosystems, so an iPhone and an Android phone each need their own, and each becomes its own keyring. Losing a passkey loses only the shortcut: remove the keyring and set up another. The derived keys are post-quantum, but the authenticator, its sync service and the broker remain classical trust dependencies.

## Home recovery: opening Home itself

Home is a private page log too. A new device of the account opens it through central access (unless Home is paranoid) or through the recovery method the owner chose at first setup:

- **Sign in and it opens** (recommended): the host keeps a copy of the recovery code, opened only to a signed-in device of the account on Home's log. The service could open Home.
- **Only I hold the key**: a synced passkey copy or a saved recovery code (**Copy code**, then **I saved my code**). Lose both and nobody can recover Home.
- **Trusted contacts** (added on top of either): other Tendriller accounts the owner names, any M of N of whom can restore Home after a one-day wait that any of the owner's devices can cancel (see [Plan recovery after losing every device](../setup-social-recovery/COOKBOOK.md)). Without them, losing both the passkey and the code means nobody can recover Home.

The code derives `keyring:recovery`, a member of Home's owner-only `access` group (no agents), and `homeRecovery.open|openHosted|openPasskey` takes the keys sealed to it. A new code retires the old keyring and its copies. On an approval-required Home the code stays private (no account or passkey copy, `HOME_RECOVERY_PRIVATE_ONLY`). Its keyring is an owner there, so the code approves its own waiting device with the account's role and opens Home with nobody online.

## Say what it means

- Show only what applies: **Open with Home** and **Open with passkey** on a waiting device, **Set up a passkey** and the central access switch for an administrator. Keep the details behind a disclosure.
- Each keyring appears in Devices and access with a plain label ("Central access (host)", "Your Home", "Invite link", "Passkey", "Home recovery code"). Removing one rotates the keys, and devices that already downloaded data keep it.
- Tell owners which of their choices let the host read the page: central access, and Home's account recovery copy. Nothing else does.

## Verify

1. With central access on, sign in on a second profile of the owner's account with every other device and the agent stopped. The page opens and an edit saves. Turn central access off: the keyring leaves the log and a fresh device waits again (`server/test/central-access.public.test.ts`).
2. Link an agent-created private page to Home while Home is closed, then open the page on a new device of the account with nobody online through **Open with Home** (`scripts/test/log-page.test.mjs`).
3. Open an invite link that carries keys in a fresh profile with nobody online. Withdraw the invite and check that its keyring retires and the keys rotate.
4. With Chromium's virtual authenticator (`hasPrf: true`), set up the account passkey, close that profile, and open the page in another profile with the same passkey (`scripts/test/browser/passkey-unlock.test.mjs`). A browser without PRF shows no button.
5. Set up Home recovery with each method on desktop and phone widths (`scripts/test/browser/home-recovery.test.mjs`), then open Home on a new device with the code while nobody else is online, on an ordinary and on an approval-required Home (`scripts/test/log-page.test.mjs`). On the approval-required Home, check that only the code is offered.
