---
id: "fork-workspaces-and-processes"
title: "Fork a workspace, split an app, or try it privately"
summary: "Choose between a forkable public starter, a named page fork or remix, signed follow/merge, a constant-size historical continuation fork, and an isolated local scratchpad."
group: "Build and evolve"
choices: ["Public starter or private workspace copy", "Clean app/source remix or live-data copy with optional family follow/merge", "Process checkpoint fork or ephemeral scratchpad"]
evidence: "explained"
related: ["choose-page-governance", "export-and-restore-work", "build-with-wasm-os", "upstream-templates-and-cross-log-updates"]
sources: ["tendriller:docs/tutorial/templates/desktop/app-timeline.mjs", "tendriller:docs/tutorial/templates/desktop/package-view.mjs", "tendriller:docs/tutorial/templates/desktop/portable-apps.mjs", "tendriller:docs/tutorial/templates/desktop/shared-rooms.mjs", "tendriller:docs/PAGE_FORKS.md", "tendriller:docs/tutorial/shared/helpers/forks-view.mjs", "tendriller:session/log-forks.mjs", "tendriller:session/log-public-reader.mjs", "tendriller:docs/tutorial/templates/desktop/process-views.mjs", "tendriller:scripts/test/desktop-domain.test.mjs", "tendriller:tools/cli/test/page-forks.test.mjs", "tendriller:tools/cli/test/page-forks-family.test.mjs", "chronolog:packages/peer-session/src/log-branch.ts", "chronolog:packages/peer-session/src/log-application-derive.test.ts", "tendriller:docs/APPLICATION_SIGNALS.md"]
---

# Fork a workspace, split an app, or try it privately

Run `npm run test:desktop-peers -- direct life calc` in Tendriller after building the archives to check that leaving live preview preserves shared saves and reconnecting restores the canvas. A quiet cursor expires even while the canvas is idle.

| Choice | Boundary | What is retained |
| --- | --- | --- |
| **Shared VMs / Named Forks Gallery** | Another page, with its own log, access and storage | Existing public state when requested, or clean app/source. Supports public or invite-only Shared VMs (soft 10-participant cap) with live name, description, and theme metadata. Listing (`announce`) and public readability (`publicRead`) are separate choices. |
| **Split App / Fork Here** | New process ID in the selected workspace | The chosen retained step or checkpoint root. Checkpoint and RAM nodes are shared by content hash, not replayed or copied byte for byte. |
| **Private Persisted Workspace** | This device only (persisted across reloads) | Local read cut, writable CAS overlay, private VFS diff, customization metadata, and restorable private windows; never publishes itself until you **Claim permanent VM** or spin up a Shared VM. |
| **Ephemeral Scratch Branch** | Single tab / call only | `app.branch({ domain, follow: false, scratchpad: true })` read cut and in-memory CAS overlay, discarded on close/reset. |

For a foreground terminal program such as Nano, inspect the visible terminal grid at the chosen step. Preserve the program’s raw escape sequences when displaying a fork. Resize the window and check that the question and both choices fit before answering a save prompt. The text transcript can include earlier prompts that the program has erased.

The CLI and browser prepare the same launch and input operations. For a
named Nano file, a recognized save flow commits the answers, file write
and clean exit together. A local prompt is safe to cancel. A pending
shell lets you type ahead while it checks the exit. Wait for the saved file
to appear on the device taking the fork before choosing a checkpoint.
An edit to another file in the same folder can proceed independently.

In a line-oriented terminal such as Python or `bc`, ordinary typing can appear
before the guest sees input. Press Enter to submit the line before taking a
checkpoint. Selecting history hides the unfinished line and returning to Live
restores it while the prompt is unchanged. If a peer changes the prompt,
discard the old draft and review the current prompt before entering more text.
“Local draft” means the current line is still on this device. “Shared · Confirming”
means the session has saved input here and the shared log can still revise it.

## Publish a forkable public starter

Publish with `--access read` and share the clean `bare_url`, not the owner's keyed page URL. Confirm live content and source have no credentials, private attachments or data you cannot disclose, and try the primary interaction while signed out before handing over the link. A public reader can verify receipted entries against the genesis notary key without joining the page; this grants no write role. Add a visible copy option instead of making the source editable by strangers.

Use the supplied starter bar (`@tendriller/kit/starter-bar`) or Named Forks panel (`@tendriller/kit/helpers/forks-view`). **Try locally** needs no access to the shared write path. **Fork to my Tendriller** uses the provider for a separate, signed-in page; a temporary tryout has `lifetime: 'ephemeral'` (24 h), while a permanent named fork has independent ownership. A public-readable announced fork can be opened in the Gallery by signed-out visitors, but announcing and granting public read are separate settings. Keep the two-tab handoff open until it reports the copied log ready.

Try both a populated public workspace and an unused signed inbox so bindings survive in both. Verify the source is unchanged, and attempt a copy with a private reference or an oversized public closure: it must fail rather than return a partially restored workspace. If you also let visitors write on the source, make that a separate, visible [guest policy](../choose-page-governance/COOKBOOK.md#govern-guests-and-derivations).

## Remix an app, copy readable data, or follow and merge

Use **Remix Workspace** to make a new page with its own log and authorities. **Start clean** carries published app and source but not live state, device keys or private files. **Copy current data** captures only the data the copying participant can read.

The source Worker seals the capture to the new device's ML-KEM key, and the new page verifies and seeds it with a command under its own authority (never as plaintext in an authority fact). SQLite transfers schema and logical rows, not free pages; an FTS5 external-content index is rebuilt. Public OS CAS is pulled by hash, verified, and copied only from **public domains** (not merely from a public-looking topic name or page), capped at 16,384 CAS nodes and 64 MiB of encoded bytes including cached nodes. Empty public bindings (e.g. Mail) are still retained. Private attachment references are refused; choose **Start clean** when they cannot be ported. An interrupted handoff can resume.

When reading family history from a checkpoint, use `fetchFamilyFacts` to page through earlier facts (a page may advance only the settlement cursor); continue to the end and check returned fact IDs for duplicates.

For public family logs, use `tendril page fork <source> <child> --follow-parent`, then `tendril page follow <child> --dry-run` or `tendril page merge <child> <source> --dry-run` before moving signed commands. A following copy records its parent's public-domain watermarks when seeded and keeps `{ receivedAtMs, factId }` per public domain so a page boundary inside one millisecond skips no facts (this cursor is unrelated to a process checkpoint). Each destination checks the original signer under target policy, and neither seed state nor subject keys are merged: an unauthorized signer must fail under target policy. Family-targeted commands that emit execution claims keep their original family target; eligible claims use a separate log-targeted fact.

## Publish a named fork deliberately

Mount `mountPageForks` from `@tendriller/kit/helpers/forks-view` for the browser's two-tab handoff. Give the copy a name and short description; announce it only when you want it listed on the parent. For workspace copies use `tendril page fork <src> <new> --name "Experiment" --description "Try an alternative" --announce`. Keep the original and new tabs open through seeding. A public copy can advertise public read as a separate opt-in; a gallery entry is not a grant. Clean copies keep app/source but do not claim to provision every missing runtime asset.

## Split without replay

Use the window's process timeline to select a retained step (up to 64 recorded steps), then **Fork step N** (**Fork** at the head). `os.job.fork(pid, newPid, { fromStep })` selects it; provide `fromCheckpointRoot` instead to select the exact retained root. Scrubbing is a read. Forking uses the root in one command without replaying prior inputs; it does not restore spent fuel. O(1) describes root sharing, not decoding a frame, transferring missing CAS nodes or the cost of the new process's next step.

## Try before joining

For an opened `LogApplicationSession`, use `app.branch({ domain, follow: false, scratchpad: true })` (passing the page's resolved domain—`'app'` on unified Desktop, `'os'` on legacy split pages); submit or query on that branch, and close it in `finally`. Cold CAS faults populate the overlay, not the live parent. Desktop's Worker owns that branch for visitors and layers local persistence (`localSandboxExtensions`) for private VFS diffs, theme/name customization, and private windows so visitors get a **Private Persisted Workspace** out of the box. Promoting a Private workspace to a **Shared VM** or **Claim permanent VM** captures the local VFS diff and customization metadata via `captureForkSeed` / `exportPrivateTopics` without publishing the scratch branch to the parent. Sharing a single process checkpoint into a Shared Workspace transfers only the selected public CAS closure within bounds and spawns from its checkpoint/RAM/frame; a failed transfer must not create a shared window.

## Keep live collaborators scoped to the fork

Select a committed step before forking. Unfinished drafts, cursors and active links stay with the original process. Give the new process its own live topic using its new PID. In shared Desktop windows each person chooses **Join live preview** separately. In a saved simulation the fork starts from the selected input history and needs fresh players.

For installed Wasm applications, **Fork** pins the original build and committed point. The new window carries no pending run of the source window, and each writer runs its steps in their own browser, even after the launcher has been uninstalled.

For a new interactive Desktop window, `roomProcessPermissions` includes guests in input and computation when admission allows them to write the process topic. Signal and fork access stay separate. A private window keeps its source rules unless explicitly shared with the room. Previously spawned processes retain their recorded permissions.

## Run the checks

Use `tendril ps --all` to find the qualified `ROOT/PID` of a process on a separate tree, and pass the same name to `tendril inspect`. If a restored snapshot includes a process window, check the tree topic and PID together because two different trees can each have a child with the same PID. For a public starter with a running editor, try a save from a fresh visitor session and verify the file and process exit on a second device before publishing; a local save prompt can return before the fork source has reached another reader.
