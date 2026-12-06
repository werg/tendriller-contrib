---
id: "store-lazy-peer-media"
title: "Keep attachments available across devices"
summary: "Store compact references in the log, retain private ciphertext on the blind mirror, and fetch verified media only when needed."
group: "Collect evidence"
tags: ["media", "content", "p2p", "blobs", "publications"]
choices: ["Mirrored private attachments or deliberate peer-only storage", "Who can decrypt the selected key group", "Deduplication or randomized encryption"]
capabilities: []
evidence: "explained"
related: ["capture-reviewed-evidence", "choose-data-model", "publish-coherent-updates"]
sources: ["tendriller:docs/tutorial/shared/helpers/lazy-media.mjs", "tendriller:session/attachments.mjs", "tendriller:session/ciphertext-mirror.mjs", "tendriller:server/src/retained-cas.ts", "tendriller:scripts/test/attachments.test.mjs", "tendriller:session/private-publication.mjs", "tendriller:session/publication-blobs.mjs", "chronolog:packages/peer-session/src/content.ts", "chronolog:packages/materializer/src/std/programs/retention.mjs"]
---

# Keep attachments available across devices

Put the compact content reference in your row or note. Keep the actual bytes in Chronolog's chunked content store and fetch them when someone opens the attachment. Private attachments retain ciphertext on the blind mirror, so an admitted browser does not need another device or an agent online to retrieve them. Decryption still requires the selected key group's keys.

## Save and display media

Use `putMedia` and `mountMediaGallery` from `@tendriller/kit/helpers/lazy-media`. Private media defaults to `durability: 'mirrored'`: the owning session retains an opaque root in `$retention`, saves a durable local upload intent and uploads bounded ciphertext batches. A restart resumes unfinished work. A successful local save means the local copy is durable; **Ready for your other devices** appears only after the mirror acknowledges the complete content graph.

```js
const media = await putMedia(session, file, {
  visibility: 'private',
  group: selectedGroup,
  deduplicate: true,
});
// Save media as a normal reducer input or SQL row field.
```

Use `durability: 'peer-only'` deliberately when every durable copy should remain on participating devices. Public blobs use `visibility: 'public'` and expose their contents to anyone who can retrieve them. Match the UI description to this choice.

Large private files can pass a Blob stream through `session.content.put(stream, { visibility: 'private', totalBytes })`; consumers can use `readStream`. Avoid loading an entire recording into memory. `createMediaUrlCache` bounds active Blob URLs and revokes them on eviction or teardown.

## Keep failures recoverable

A disconnected upload stays **Saved on this device · upload pending**. Storage exhaustion instead shows **Page storage is full · saved on this device**, with a **Retry upload** action. Write-access failures are also explicit. Retain the local content until upload is acknowledged or the attachment is deliberately released. Do not promise that another device already has the bytes.

Each logical attachment has its own `attachmentId`, even when chunks deduplicate. After accepting the domain removal, release that reference with `attachments.release`; the gallery does this through the owner extension. Other references to the same chunks remain retained. A domain write failure should leave the reference available for retry or deliberate cleanup.

## Private publications

Private releases use the publication retention path rather than ordinary attachment leases. Their files use peer-only content writes and one publication root set. Group rotation rewraps retained release keys while preserving revision and ciphertext; it does not require the former publisher online. Keep publication rollback and historical recovery in `session/private-publication` and `session/publication-blobs`.

## Verify

1. Save a private file offline, restart its owner, reconnect and verify the upload resumes and a second admitted device reads identical bytes.
2. Force a quota failure; verify the local copy remains readable, storage exhaustion is explained, and retry succeeds after space is available.
3. Retain identical content under two attachment IDs; releasing one must leave the other available.
4. Check that the blind mirror sees opaque references and ciphertext, and that unauthorized writers cannot upload unrelated nodes through an attachment lease.
