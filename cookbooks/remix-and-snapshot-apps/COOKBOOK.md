---
id: "remix-and-snapshot-apps"
title: "Remix application structure or copy a live page"
summary: "Reuse an app's design with a secret-free blueprint, or copy a page with the data you can read into a new independent page whose log is seeded by an encrypted command, never by public authority facts."
group: "Keep work dependable"
tags: ["blueprint", "remix", "fork", "branches", "history-admission", "snapshots"]
choices: ["Copy application structure or the data you can read", "Copy current data or start clean"]
capabilities: []
evidence: "explained"
related: ["export-and-restore-work", "choose-page-governance", "encrypt-rows-and-scale-group-keys", "publish-coherent-updates", "make-results-final"]
sources: ["tendriller:docs/PAGE_FORKS.md", "tendriller:docs/tutorial/shared/helpers/forks-view.mjs", "tendriller:session/browser-forks.mjs", "tendriller:session/log-forks.mjs", "tendriller:contract/blueprint-codec.mjs", "tendriller:scripts/test/log-page.test.mjs", "tendriller:test/e2e/page-forks.spec.ts", "tendriller:docs/tools/CLI.md", "tendriller:docs/design/CUTOVER.md"]
---

# Remix application structure or copy a live page

A person may want the design of a useful page, or their own copy of its current
work. These are different operations. Name the choice before creating the
destination, and show its owner and source when creation completes.

A copied publication keeps its authored favicon. Change it in the new page's
source when changing its identity: it supplies Home cards, page settings and
generated install icons.

## Choose what is carried

| Intent | Mechanism | Starting point |
| --- | --- | --- |
| Reuse an application's design | Secret-free `PageBlueprint` or the host's clean fork | Code, schema and public assets; no rows, keys or history. |
| Work on your own copy of current data | **Copy current data** (`starter: 'state'`) | The topics the copying device can read, as a new page with its own log. |
| Start the same app empty | **Start clean** (`starter: 'clean'`) | The app and its source, no data. |

A copy is independent: later changes on either page do not reach the other.
Copies that follow their parent, copies announced on their parent, and merging
selected changes back are not on the page log yet; the host refuses following
(`fork_follow_unported`) and the CLI refuses merges (`fork_merge_unported`).

## Reuse application structure without private state

A `PageBlueprint` (`@tendriller/core/blueprint`) and the host's clean fork
(`POST /dashboard/t/:id/fork`, `GET /fork?from=<id>`) copy reducer bindings,
public modules, schema DDL and current public publication assets. Private rows,
group keys, operation history, signing keys, invite links and agent grants stay
behind. The remixer generates fresh identity and key material.

## Copy a live page

In the browser, mount `mountPageForks` (`@tendriller/kit/helpers/forks-view`);
from a workspace, run:

```sh
tendril page fork SOURCE NEW-SLUG --name "Navigation proposal" [--clean] [--no-publish]
```

The source device captures each bound topic it can read
(`@tendriller/core/log-forks`): JSON state as it is, a SQLite topic as its
schema and rows, so the copy builds a fresh database and no deleted bytes or free
pages leave the source device. Topics of key groups the device does not hold
start empty. Attachments and other content references are refused
(`PAGE_FORK_RESOURCES_UNPORTED`); offer a clean copy instead. Bounds are 4 MiB
per topic and 16 MiB per copy.

The capture is sealed to the target device's ML-KEM-768 key. In the browser the
new page opens in a pop-up and its Worker exchanges keys and the sealed copy with
the source tab; keep both pages open until the panel says the copy is ready.
**Retry this copy** reuses the allocated page and the locked choices. From the
CLI, the agent program seals the copy to the agent itself and seeds the copy
when it first opens it.

## How the copy's log is seeded

The target creates the copy's log as its owner and, for each copied topic, binds
the seed program `tendriller/fork-seed`, writes one encrypted `seed` command
with the state, then binds the app's own program, which keeps that state. A
binding's `initialState` would put the data into public authority facts; the
seed command keeps it under the page's keys. Only an administrator's seed is
accepted. Every device of the copy replays the same commands to the same state,
and an interrupted copy resumes on the creating device's next open.

A copy is a new page: its creator owns it, and the source's members, agents,
invites and Home link are not carried over. The copy links itself to its owner's Home when an
administrator device that holds its keys opens it.

## Verify the intended boundary

1. Export a populated blueprint and confirm it holds no private rows, keys or
   operation history.
2. Copy a private notes page with current data, then add a note on each page;
   confirm neither reaches the other and both survive reload.
3. Copy a page with a key group the copying device does not hold; confirm that
   group's topics start empty and are listed as skipped.
4. Copy a page holding an attachment; confirm the refusal and that a clean copy
   succeeds.
5. Open the copy on a second device of the owner; confirm it replays to the same
   notes.
6. Confirm the copy's public authority facts and host-visible files contain none
   of the copied text.
