---
id: "store-lazy-peer-media"
title: "Keep attachments available across devices"
summary: "Store compact references in the log, keep the bytes as the page log's content, and fetch verified media only when someone opens it."
group: "Collect evidence"
tags: ["media", "content", "blobs", "publications"]
choices: ["Private or public media", "Who can decrypt the selected key group", "Deduplication or randomized encryption", "Pin on this device or fetch on open"]
capabilities: []
evidence: "explained"
related: ["capture-reviewed-evidence", "choose-data-model"]
sources: ["tendriller:docs/tutorial/shared/helpers/lazy-media.mjs", "tendriller:session/log-admission.mjs", "tendriller:scripts/test/lazy-media.test.mjs", "tendriller:session/private-publication.mjs", "tendriller:session/publication-blobs.mjs", "chronolog:packages/peer-session/src/content.ts", "chronolog:packages/materializer/src/std/programs/retention.mjs", "tendriller:server/src/log-r2-store.ts"]
---

# Keep attachments available across devices

Put the compact content reference in your row or note. Keep the actual bytes as the page log's content and fetch them when someone opens the attachment. A put lands on this device at once and on the page's log service at the next sync, so an admitted browser does not need another device or an agent online to read it later. On Cloudflare the Worker commits log and content-store changes through an R2 manifest, so media availability does not depend on a live WebSocket room. Private media is encrypted under the selected key group: reading it still needs that group's keys, and the log service holds only ciphertext.

Withdrawing a private invite rotates keys for subsequent writes. Someone who already received media can still retain a local copy. Check this distinction when explaining removal to page owners.

## Save and display media

Use `putMedia` and `mountMediaGallery` from `@tendriller/kit/helpers/lazy-media`. `putMedia` stores the bytes with `session.content.put` and returns a small, JSON-serializable `MediaRef` to save in a reducer input or SQL row.

```js
const media = await putMedia(session, file, {
  visibility: 'private',   // the default on a private page
  group: selectedGroup,    // which key group can decrypt it
  deduplicate: true,       // identical files share chunks; false encrypts each copy apart
});
// Save media as a normal reducer input or SQL row field.
```

Public media (`visibility: 'public'`, the default on a page with a public log) is readable by anyone who can read the page's log. Say so in the UI. `pin: true` (or `pinMedia`) keeps the bytes on this device; otherwise `getMediaBytes` fetches them from this device first and from the log service on a miss, and verifies them against the reference. `createMediaUrlCache` bounds active Blob URLs and revokes them on eviction or teardown.

## Show where each item stands

The page owner answers `content.status`, `content.retry` and `content.release` (`contentExtensions` in `@tendriller/core/log-admission`, part of the page's owner extensions). Use them through `mediaStatus`, `retryMedia` and `releaseMedia`; the gallery shows each item's status:

| Status | Meaning | Gallery |
| --- | --- | --- |
| `available` | This device or the page's log has it, and nothing waits to upload | **Ready for your other devices** |
| `saved-locally` | Held here; the upload waits for the next sync | **Saved on this device · upload pending** |
| `storage-full` | The last sync was refused: page storage is full | **Page storage is full · saved on this device**, with **Retry upload** |
| `access-required` | The last sync was refused: this device may not write | **Upload needs write access · saved on this device**, with **Retry upload** |
| `unconfirmed` | Neither this device nor the page's log answered that it has it | **Availability unconfirmed** |

`retryMedia` syncs now and answers the new status. Do not promise another device has the bytes before the status is `available`.

## Remove media

Remove the reference from your domain state first; once that write is accepted, `releaseMedia` unpins the bytes on this device (the gallery's **Remove** does both through its `onRemove`). The log service keeps the log's content for as long as the log keeps it: there is no per-attachment lease to give back, and other references to the same chunks are unaffected.

## Private publications

Private releases keep their files as private content on the page log, one tree per release, sealed under the key group's epoch key (`session/private-publication`, `session/publication-blobs`). Group rotation rewraps retained release keys while preserving revision and ciphertext; it does not require the former publisher online.

## Verify

After replacing one item, read its neighbors from a new session. Several index ranges can share one immutable R2 object. Replacing a range must preserve any others that still refer to that object.

1. Save a private file offline, restart, reconnect and verify the status moves from **upload pending** to **Ready for your other devices**, and a second admitted device reads identical bytes.
2. Force a quota failure; verify the local copy stays readable, **Page storage is full** is shown, and **Retry upload** succeeds once space is available.
3. Remove an item and verify its reference leaves the domain state before the bytes are unpinned here.
4. Check that a device outside the selected key group can fetch the ciphertext but not decrypt it, and that public media says it is public.
