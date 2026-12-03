---
id: "open-new-devices-with-a-passkey"
title: "Open a private page on a new device with a passkey"
summary: "Let the owner's new phone or laptop open an encrypted page at once, with no agent or other device online, by unlocking a reader-only keyring member with a synced passkey."
group: "Access and identity"
tags: ["passkey", "devices", "admission", "encryption", "ux"]
choices: ["One account-wide passkey or one per page", "Offer the passkey or keep member admission only", "What to say about who can let a device in"]
capabilities: []
evidence: "explained"
related: ["join-across-devices", "choose-page-governance", "setup-social-recovery"]
sources: ["tendriller:session/keyring.mjs", "tendriller:session/admission.mjs", "tendriller:docs/tutorial/shared/helpers/passkey.mjs", "tendriller:docs/tutorial/shared/helpers/devices-view.mjs", "tendriller:server/src/passkey-broker.ts", "tendriller:tools/cli/lib/cli.mjs", "tendriller:docs/PASSKEY_UNLOCK.md", "tendriller:docs/INFORMATION_SHARING.md", "tendriller:session/home-unlock.mjs", "tendriller:docs/tutorial/shared/helpers/page-worker.mjs", "tendriller:server/src/steward.ts"]
---

# Open a private page on a new device with a passkey

A private page encrypts everything, and a new device has no keys. Normally an online member, usually the agent program, lets it in and seals the keys to it. When the laptop is closed and the agent is stopped, the new phone waits. A passkey removes that wait: one tap and one fingerprint or face prompt, and the phone is in.

It is a speed-up, never a requirement. Browsers without the WebAuthn PRF extension show an unavailable explanation and offer Home or another online device as alternatives. Keep the ordinary member-admission path available.

## What happens underneath

The page holds a **keyring**: an ordinary member that can only read, whose ML-DSA-65 signing and X-Wing wrap keys are domain-separated derivations from the passkey's PRF output. An administrator device adds it once. From then on every key rotation seals the new key to the keyring's public keys, so nobody is ever asked for the passkey again until a new device needs it.

The new device evaluates the passkey, rebuilds the keyring's keys, opens the keyring's sealed keys and signs one operation as the keyring. That operation admits the device with exactly the owner rights the page's policy already grants to the owner's signed-in devices, and seals the keys to the device's own keys. The host checks the operation like any other and learns nothing secret.

This shortcut admits a device, not an agent. Agent subjects are rejected before
looking up existing roster membership; an already listed key cannot turn an
agent request into a device request.

The derived application keys use the mandatory post-quantum suite. The
authenticator, its synchronization and recovery services, and any host-served
broker remain separate trust dependencies. This derivation does not establish
post-quantum security for WebAuthn/P-256 or for the account that gates admission.
Use administrator approval when access should depend on an already admitted
device; a passkey shortcut is an explicit choice of admission authority.

## Choose the scope

| Scope | Use when | Trade-off |
| --- | --- | --- |
| `account` (default) | Most owners: one passkey, one prompt, every page | The passkey lives on the service origin. Its broker gives each page only a secret derived for that page's origin, but the broker code itself is served by the host. |
| `page` | The owner does not want to trust the host-served broker, or the page has a custom domain | One passkey per page in the password manager. |
| `home` | Recovery from a personal Home, including browsers without WebAuthn PRF | Verified device evidence controls admission; an epoch-bound keyring supplies custody. Home epoch rotation expires that custody. Renew with a fresh secret from an authorized target administrator and Home device; a new target device may wait for a current key holder until renewal. |
| `off` | New devices must wait for a person or the agent (paranoid mode, shared computers) | No instant open. |

The agent decides and tells the person in plain words. Keep the browser simple: the person sees only **Set up a passkey** in Devices and access and **Open with passkey** on a waiting device.

```sh
tendril page passkey notes            # status
tendril page passkey notes page       # a passkey for this page only (republishes the page)
tendril page passkey notes off        # no passkey; removes existing keyrings (rotates the key)
```

For an encrypted release, keep the agent program running while changing the offer.
The CLI republishes using the page's declared publication settings.

Removing keyrings is an administrator action. A browser-first page makes the agent a writer, so ask the person to remove **Passkey unlock** in Devices and access instead.

## Say what it means

Tell the person: "With a passkey, your new devices open this page instantly. Whoever has your passkey and can sign in to your account can let a device in, so treat the passkey like the account itself. If you lose a device, remove it, and remove the passkey too if it was on that device."

- **Paranoid mode turns it off.** In paranoid mode an administrator approves every device; turning it on (`tendril page paranoid <slug> on`) removes all keyrings, including page-scoped ones, and rotates the key. A page-scoped passkey still enables automatic admission, so it is not an exception.
- **Passkeys do not cross ecosystems.** An iPhone and an Android phone hold different passkeys. Set up one on each; each becomes its own keyring.
- **Losing the passkey loses only the shortcut.** Members still hold the keys; remove the keyring and set up a new passkey.
- **A stolen sign-in is a separate risk.** Ordinary automatic admission lets an online member admit another owner-account device with or without a passkey. Paranoid mode requires approval even after a successful sign-in. If Home's `observationSources` governs the owner account, automatic admission instead waits for current verified Home authority; an online administrator must not silently bypass that requirement. Explicit administrator approval and agent grants remain separate authority.

## Verify it in a browser

For Home recovery, link a fresh child with `tendril home link <slug>`, open it from the personal Home in a new browser profile, and confirm the child records the new device.
Check the full condition: the device first waits, current scoped Home evidence
admits it, and subsequent source revocation removes its effective authority.
An online administrator must not make the waiting step disappear through
automatic owner-account enrollment.

Test with Chromium's virtual authenticator (`WebAuthn.addVirtualAuthenticator` with `hasPrf: true`): set up the passkey on the first profile, close it, keep the agent program stopped, open the page in a new profile with the same passkey, tap **Open with passkey**, and confirm the existing data renders and a new edit saves. Then check a browser without PRF: it explains the unavailable shortcut, offers a working alternative, and admits the device through that alternative's actual authority checks.

## Home sharing and revocation

**Open my Home** uses the service entry to resolve or provision the account's
canonical Home. Initial Home provisioning and access to its encrypted recovery
group are separate stages: an eligible owner browser creates an `agents: false`
group that the provisioning steward cannot hold. In an encrypted page's waiting
shell, keep Devices and access reachable so the person can choose Home, a passkey
or another admitted device. A completed enrollment should say that returning to
Home is safe; it must not hide a still-pending key or evidence check.

Home's credential alone cannot authorize a new device. The device signs its membership from a verified scoped source grant; the target supplies the roles locally. Its Home custodian supplies authenticated epoch keys and is separately conditioned on the exact recovery-group epoch commitment. The admitted device signs its own key receipts, so retiring custody preserves otherwise valid device memberships and offline writes. After Home removal, deliver the source evidence, check that the revoked device and custodian lose effective rights, and verify that target key rotation excludes them. Redelivery of an older proof must not restore either permission. Browser enrollment and renewal require explicit approval on the target: a public source proof alone cannot authenticate an opener's supplied recovery secret. Explicit independent recovery grants remain separate authority.

See [share verified information](../share-verified-information/COOKBOOK.md) for coverage, disclosure and snapshot constraints. The account/page passkey flow above is distinct from Home's maintained sharing path.

Newer Home evidence can temporarily suspend a browser's own effective grant while
the target reconciles the complete proof context. In a revocation test, wait within
the declared deadline for both the intended device's positive rights and the
retired custodian's lack of access before attempting the next encrypted write.
Checking only that custody disappeared can race independent-grant recovery. The
admission UI preserves local data and drafts in `access-unavailable`; that state
also covers a source grant that stays revoked and does not promise recovery.

When embedding Devices in a sheet, use `onAttention` to show new admission requests
and `onAttentionEnd` to react when they finish. Track whether the page opened the
sheet automatically, and close only that automatic presentation. A person who opens
Devices to inspect access should keep that view when a request completes. Pending
attention is scoped to the application and view, so another page cannot dismiss it.
