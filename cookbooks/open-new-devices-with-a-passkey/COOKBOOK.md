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
sources: ["tendriller:session/log-home.mjs", "tendriller:contract/keyring.mjs", "tendriller:session/home-recovery.mjs", "tendriller:scripts/test/home-recovery.test.mjs", "tendriller:server/src/accounts/access.ts", "tendriller:server/migrations/0020_account_access.sql", "tendriller:docs/tutorial/shared/helpers/home-recovery.mjs", "chronolog:packages/verify/src/home-recovery.test.ts", "tendriller:session/admission.mjs", "tendriller:docs/tutorial/shared/helpers/passkey.mjs", "tendriller:docs/tutorial/shared/helpers/devices-view.mjs", "tendriller:server/src/passkey-broker.ts", "tendriller:tools/cli/lib/cli.mjs", "tendriller:docs/PASSKEY_UNLOCK.md", "tendriller:docs/INFORMATION_SHARING.md"]
---

# Open a private page on a new device with a passkey

A private page encrypts everything, and a new device has no keys. Normally an online member, usually the agent program, lets it in and seals the keys to it. When the laptop is closed and the agent is stopped, the new phone waits. A passkey removes that wait: one tap and one fingerprint or face prompt, and the phone is in.

It is a speed-up, never a requirement. Browsers without the WebAuthn PRF extension never see a passkey button and keep the usual member admission.

## What happens underneath

The page holds a **keyring**: an ordinary member that can only read, whose ML-DSA-65 signing and ML-KEM-768 wrap keys are domain-separated derivations from the passkey's PRF output. An administrator device adds it once. From then on every key rotation seals the new key to the keyring's public keys, so nobody is ever asked for the passkey again until a new device needs it.

The new device is already a member: the host's sign-in check admits the owner's devices. It lacks only the page keys while nobody who holds them is online. It evaluates the passkey, rebuilds the keyring's keys, opens every key sealed to the keyring, keeps each one only if it matches the commitment the page log names for that epoch, and stores copies sealed to itself. The host serves only ciphertext. Writes the device made while it waited are sent once it holds the key.

This shortcut opens keys for a device that is already admitted; it admits nobody. On a page that requires approval, a new device waits for an administrator first.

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

During first-run Home setup, **Copy code** copies the recovery code. **I saved my code** confirms the user has stored it. For Home access, connect a fresh child from its own page or an authorized Home browser, open it in a new browser profile, and confirm the child records the new device. The native `tendril home link <slug>` route requires an owner or organization-administrator attachment that holds the private Home access-group key; default Home access groups exclude ordinary workspace agents, so they must direct the person to the browser flow. Pages an agent creates for an owner whose Home published its inbox key link themselves: the agent seals the page's `keyring:home` secret to Home's inbox key.
Check the full condition: the device first waits, current scoped Home evidence
admits it, and subsequent source revocation removes its effective authority.
An online administrator must not make the waiting step disappear through
automatic owner-account enrollment.

Test with Chromium's virtual authenticator (`WebAuthn.addVirtualAuthenticator` with `hasPrf: true`): set up the passkey on the first profile, close it, keep the agent program stopped, open the page in a new profile with the same passkey, tap **Open with passkey**, and confirm the existing data renders and a new edit saves. Then check a browser without PRF: it shows no passkey button, and the agent admits it once it runs.

## Home sharing and revocation

Home is a separate group receive-bridge flow, not a passkey keyring scope. A target
administrator verifies the Home root and its owner-only `homeAccess` group epoch,
then installs a bridge encrypted to that group's derived recipient key. Home
stores the bridge identifier and group, never a reusable recovery secret.

A device requires a verified native grant for the exact target. An allowed child
origin cannot issue that grant; an unknown device requires explicit controller
approval, and quorum proposals stay pending. The Home group holder opens the
bridge inside its Worker and rewraps the target keys to that exact authorized
device. The device signs its own admission and key receipt, preserving its
otherwise valid membership and offline writes when delivery is unavailable.
If the target has received a contributor's control operations ahead of their
admission evidence, it synchronizes control facts once and verifies the bridge
again before exporting it.

Revoke the native device generation to retract its target permissions. Ordinary
Home member removal is distinct; source group rotation expires an old bridge.
Deliver the new evidence, verify target rotation debt and repair excludes the old
recipients, and confirm old packets cannot restore permission. Renew an expired
bridge using an authorized Home device and target administrator; no fresh bearer
secret is created. Target enrollment confirms the origin and exact Home root,
with proof material sent over a bound browser exchange rather than in the URL.
Old Home bearer links require explicit relinking. Independent account/page
passkeys and target recovery grants remain separate authority.

See [share verified information](../share-verified-information/COOKBOOK.md) for coverage, disclosure and snapshot constraints. The account/page passkey flow above is distinct from Home's maintained sharing path.

When embedding Devices in a sheet, use `onAttention` to show new admission requests
and `onAttentionEnd` to react when they finish. Track whether the page opened the
sheet automatically, and close only that automatic presentation. A person who opens
Devices to inspect access should keep that view when a request completes. Pending
attention is scoped to the application and view, so another page cannot dismiss it.

Home verifies authority queries by replaying the complete public cut through its pinned interpretation and authority program. That cut includes ordinary facts that can bind logical requests, not only endorsements. The former authority-only proof profile is removed; current authorization uses ordinary replay. Keep source verification, target permission, and authorized group-key delivery as distinct required steps. See [programmable sequence proofs](../share-verified-information/COOKBOOK.md#programmable-sequence-proofs).

New Home roots are founded by the owner browser's native controller policy. Organization setup explicitly selects cryptographic controllers and threshold; OAuth group membership and passkey recovery remain separate adapters. Neither sign-in nor recovering an ordinary Home member automatically completes a native device-authority proposal. A legacy host-founded Home must be recreated and its targets explicitly relinked.

## Home approval feedback

Home-based opening shows progress while waiting for approval, provides Cancel
request, and detects a closed Home window. Cancellation preserves approvals
already saved. A Home address is remembered only after successful verification;
Find my Home opens the service’s `/home` entry point. Ordinary tasks use device
names; exact fingerprints remain available where an approval needs comparison.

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

## Home management recovery

A lost device leaves admission immediately. Private groups awaiting a holder suspend writes under the exposed epoch. An admitted browser’s durable writes and reads remain independent of agent availability.

In Personal Home, **Home recovery** offers a passkey, an offline code, or explicit account storage. Account storage lets sign-in restore a manager on a replacement device. Set up recovery before linking private pages to the Home recipient.

## Personal Home recovery and management

A Home recovery code is a 32-byte secret that derives a keyring on Home's page log: a reader member admitted as `keyring:recovery`. Home's declared `access` group admits it (`home-recovery`), so members seal it Home's page key and access key like any member's, and later rotations include it. A new device of the owner's account joins by the host sign-in check and opens Home with the code (`homeRecovery.open`), taking the keys sealed to the keyring, with no other device online. Explain that possession of the code opens Home and everything Home can unlock.

An account copy is kept by the host under the keyring's enrollment id and opened only to a device of the account on Home's log, sealed to the wrap key that device published there. It explicitly lets the service recover Home and read what Home can unlock; a client-encrypted passkey copy and an offline code keep the recovery key private. Do not silently enable account storage. A new code replaces the keyring (Home's keys rotate) and leaves earlier copies unusable; disabling recovery removes the keyring and deletes the copies.

An approval-required (paranoid) Home keeps recovery private: no account or passkey copies. Because the recovery keyring is a reader, a new device of such a Home still needs another Home device to approve it before the code opens the keys.

A new account first chooses a Personal Home or separate page access. In Home, choose **Only I hold the key** for a passkey or saved code. **Sign in and it opens** (recommended) gives Tendriller a recovery copy, so the service could open Home; each option states this in one line, with details behind "What's the difference?". Each path returns to the page or invitation that started sign-in. The wizard retains its code across retries and does not replace a saved method when only the final setup acknowledgment needs retrying. Choosing a page list as the default does not change an explicit Home link.
