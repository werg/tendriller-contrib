---
id: "edit-page-copy-inline"
title: "Edit page copy inline as the page owner"
summary: "Let page owners and administrators edit headlines, descriptions, and cards directly in place while enforcing admin-only writes in Chronolog and syncing changes live to every visitor."
group: "Guide and coordinate work"
tags: ["copy", "cms", "inline-edit", "admin", "vfs", "welcome"]
choices: ["Admin-only VFS file or dedicated copy topic", "Live instant publish or export back to source", "Plain text or bounded inline formatting"]
capabilities: []
evidence: "exercised"
related: ["choose-data-model", "choose-page-governance", "safeguard-invariants-and-preview-edits", "build-with-wasm-os"]
sources: ["tendriller:docs/tutorial/shared/helpers/inline-copy.mjs", "tendriller:docs/tutorial/templates/desktop/page.mjs", "tendriller:docs/tutorial/templates/desktop/index.html", "tendriller:scripts/copy-editor-app/page.mjs"]
---

# Edit page copy inline as the page owner

Give page owners and administrators a live inline copy editor directly on the
page — without spinning up a separate CMS backend or redeploying HTML for every
wording tweak — while keeping anonymous and non-admin visitors strictly
read-only for page copy.

`@tendriller/kit/helpers/inline-copy` provides the reusable client helper,
formatting sanitizer, storage adapters, and deterministic admin-gated reducer
that the Chronolog OS Desktop Welcome page uses in production.

## Choose where copy overrides live

| Page kind | Recommended storage | Authority boundary | Tradeoff |
| --- | --- | --- | --- |
| Chronolog OS / Desktop page | `vfsCopyStorage(os, '/system/welcome-copy.json')` | Enforced by Chronolog VFS (`vfs:admin_only` on `/system/*`) | Zero reducer changes; works immediately on `write-anonymous` pages without letting guests alter copy |
| Any other Tendriller page | `topicCopyStorage(session)` + `copyTopicProgramSource({ role: 'administrator' })` | Enforced by the topic reducer (`copy:admin_only`) | Self-contained ~60-line topic; keeps copy history independent of app data |
| Static template / repo sync | Either adapter + **Export JSON** (`editor.exportDiffs()`) | Same on-log authority; source repo updated via git/agent | Instant live preview now, clean diff JSON to fold back into git later |

Never store owner-only page copy under `/shared/*` on a public or
`write-anonymous` page: guests can write to `/shared/*`. Put OS copy under
`/system/*` or gate a dedicated topic with `ctx.can('administrator', tx.author)`.

## Tag copy elements in HTML

Add stable `data-copy="section.field"` attributes to the text elements you want
editable. Keep links or action icons outside the tagged `<span>` so interactive
controls remain cleanly separated from editable copy:

```html
<header class="welcome-bar">
  <h2 data-copy="welcome.bar.title">Welcome to Chronolog OS</h2>
  <span id="welcome-copy-slot"></span>
</header>

<section class="hero">
  <h1 data-copy="welcome.hero.title">A P2P shared UNIX runtime on Wasm.</h1>
  <p>
    <span data-copy="welcome.hero.lead">
      Run POSIX tools locally in every browser and fork any waiting process.
    </span>
    <a href="#how-it-works">How it works ↓</a>
  </p>
</section>
```

On mount, `mountInlineCopy` captures each tagged element's default text (converting
`<strong>` to `**bold**` and `<code>` to `` `code` ``) so no build-time JSON
extraction step is required.

## Wire the helper to live admission state

Mount `mountInlineCopy` once your page session (or OS bridge) is ready, refresh
when the log updates, and call `syncRole()` whenever `admission.state` updates:

```js
import { mountInlineCopy, vfsCopyStorage } from '@tendriller/kit/helpers/inline-copy';

const welcomeCopy = mountInlineCopy(document.getElementById('welcome'), {
  canEdit: () => administrator,
  storage: vfsCopyStorage(os, '/system/welcome-copy.json'),
  buttonHost: document.getElementById('welcome-copy-slot'),
  onStatus: (message, tone) => toast(message, { tone }),
});

await welcomeCopy.refresh();
// Inside your live subscription:
void welcomeCopy.refresh();
// Inside your admission state handler:
welcomeCopy.syncRole();
```

For a non-OS page without VFS, bind a `copy` topic using
`copyTopicProgramSource({ role: 'administrator' })` and pass
`storage: topicCopyStorage(session)` instead.

## Preserve safety and editing invariants

- **Authority lives in the reducer, not the DOM:** hiding the **Edit copy**
  button is only UI hygiene. Every replica independently verifies the signer's
  `administrator` capability (`vfs:admin_only` or `copy:admin_only`) and refuses
  unauthorized writes.
- **No raw HTML from copy strings:** `renderCopyHtml` escapes `<`, `>`, `&`, and
  `"` before substituting `{vars}` and rendering `**bold**` and `` `code` ``.
- **Never clobber active typing:** `refresh()` skips `document.activeElement`
  and any key with an in-flight save so background syncs never erase what the
  owner is typing.
- **Clean removal and rollback:** clearing a field hides that element for
  visitors (`data-copy-removed="1"`) while showing a restore placeholder in edit
  mode. Every override is reversible per key (**Restore**), globally
  (**Reset all**), or via Chronolog time travel.
- **Verify failure cases:** confirm that a non-admin write is rejected with
  `copy:admin_only` / `vfs:admin_only`, HTML tags in copy values render escaped,
  and prototype/oversized keys are dropped. See
  [checks/inline-copy.test.mjs](checks/inline-copy.test.mjs).
