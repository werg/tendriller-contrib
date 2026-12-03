---
id: "setup-social-recovery"
title: "Set up trusted backup contacts for social recovery"
summary: "Protect encrypted spaces against total device loss using M-of-N trusted backup contacts who hold encrypted recovery shares and must meet the chosen threshold."
group: "Access and identity"
tags: ["recovery", "guardians", "permissions", "encryption", "ux"]
choices: ["2-of-3 trusted contacts vs backup hardware device", "Zero-read guardian isolation", "6-digit verbal match codes without hex keys"]
capabilities: []
evidence: "explained"
related: ["choose-page-governance", "coordinate-participants"]
sources: ["tendriller:docs/tutorial/shared/helpers/social-recovery.mjs", "chronolog:packages/peer-session/src/social-recovery.ts", "chronolog:docs/POST_QUANTUM_CRYPTOGRAPHY.md"]
---

# Set up trusted backup contacts for social recovery

End-to-end encrypted spaces should never have a host password-reset backdoor — yet losing every phone and laptop shouldn't mean losing your data forever. Chronolog supports threshold social recovery built directly into `$admission` and `$keys` (requiring one post-quantum ML-KEM-768 `wrapKey` per contact, and restoring the keys of every key group, including private groups), with zero cryptographic jargon exposed to humans.

## 1. Configure trusted contacts (zero-read guarantee)

Use `setupTrustedContacts` from `shared/helpers/social-recovery.mjs`:

```js
import { setupTrustedContacts } from '@tendriller/kit/helpers/social-recovery';

await setupTrustedContacts(session, {
  threshold: 2,
  contacts: [
    { publicKey: momPk, wrapKey: momWrap, label: 'Mom' },
    { publicKey: friendPk, wrapKey: friendWrap, label: 'Sam' },
    { publicKey: backupPk, wrapKey: backupWrap, label: 'Spare laptop' },
  ],
});
```

Under the hood, Chronolog encrypts every held key-group epoch key inside a recovery vault, splits the 32-byte recovery key into `N` Shamir shares (`M`-of-`N`), and ML-KEM-768 HPKE-seals each share to its contact's wrap key. The 32-byte recovery
key remains a symmetric secret; it is not a participant identity. With a
threshold above one, a contact's share alone cannot unlock the vault. The
chosen threshold can reconstruct that key, so trusted contacts jointly form a
recovery authority; encryption does not remove that trust assumption.
Recovery approvals and the replacement device use ML-DSA-65 identities.

## 2. Recover cleanly with a 6-digit match code

Mount `mountRecoveryPanel` from `shared/ui/recovery-panel.mjs`. Before any contacts exist, it lets an administrator pick them from the people already on the page and choose how many must agree (it calls `setupTrustedContacts` with their roster `wrapKey`s). Then:
1. On a replacement device, the owner taps **Ask my contacts to let me back in** and gets a 6-digit match code to share verbally or by text.
2. Any `M` trusted contacts verify the code and tap **The codes match: approve** in their browser — atomically approving the new device and re-sealing their Shamir share to it.
3. The replacement device taps **Unlock my recovered space** (`finishDeviceRecovery`), reconstructs the vault key locally, restores every group's epoch keys (`completeSocialRecovery()` returns `restoredEpochs` and `restoredGroups` counts), and resumes normal operation.
