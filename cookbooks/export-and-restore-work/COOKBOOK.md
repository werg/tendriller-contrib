---
id: "export-and-restore-work"
title: "Export readable work or restore a lost log"
summary: "Separate a portable query snapshot, a historical evidence export and a verified service restore; none is a copy of the device’s secrets."
group: "Build on the session"
choices: ["Portable named-query snapshot or same-log repair", "Manual data import or true restore with a full replica"]
evidence: "exercised"
related: ["remix-and-snapshot-apps", "boot-and-reconnect-private-pages"]
sources: ["tendriller:tools/cli/lib/cli.mjs", "tendriller:tools/cli/lib/page-export.mjs", "chronolog:packages/peer-session/src/log-history.test.ts", "chronolog:packages/peer-session/src/log-restore.test.ts", "chronolog:packages/peer-session/src/log-session-recovery.ts", "tendriller:server/src/notary-log.ts"]
---

# Export readable work or restore a lost log

First ask what must work after import. A portable offline JSON export (`tendril page export <slug>`) contains readable named queries that can run with their default input. Inspect its omissions and counts. Keep it private; readable rows are already unsealed. It is not a restore point, and importing it should use normal guarded commands with explicit identity/link mappings and a review of duplicates and unsafe overwrites.

For audit, `exportHistory({ domain, fromMs, throughMs })` selects locally held
entries by author time and carries the anchor statements the device holds for
those domains, so a reader can decide finality itself. `exportHistory({ factIds })`
instead names specific facts and can disclose plaintext from a sealed domain.
Handle that file as private. `verifyLogHistory` checks the expected genesis, each
presented entry's body and signature, the signed facts or envelopes and the
anchor statements' signatures. It does not prove a time range is complete, and an
anchor statement is evidence of finality only for the facts it lists. A signed
pending fact is not an accepted or final outcome.

After a direct peer delivery, check the operation's outcome (and `finalized()`
where it matters) before relying on a history export. A second device can
display the result while the write is still provisional.

For loss of the same host's state, use `restoreHost()` on an authorized full
replica. Verify that the expected page lost this log (not that it was deleted),
that `canRestoreHost` is true and that the restoring device is an administrator.
A device that booted from a checkpoint is not a full replica. Compare with
independent records if completeness matters: a signed history cannot show an
omitted write. The restore sends the original signed entries and can reseal the
restoring device's own lockboxes; it does not reconstruct checkpoints, exported
views or other devices' lockboxes. Reject a changed entry or an unauthorized
restorer. After repair,
reopen a second participant and verify a new write. For a different page use a
reviewed remix instead.

Record the trusted release log ID alongside your restore instructions.
After restoring a workspace, compare it with the configured pin before running
`tendril upgrade --check`. The workspace kit and standalone binary have
separate upgrade paths. Every standalone binary channel requires a pin,
including production. A missing pin stops the command before any download.

After restoring, check both notice feeds. Use `tendril broadcasts --ack-advisory ID` for a release advisory and `--ack ID` for a host notice.

For a kit workspace, run `tendril workspace upgrade --plan` to verify the live channel. The npm CLI’s `workspace upgrade --check` checks the local composition. A standalone executable also checks its signed binary channel unless `--no-binary` is set. An online upgrade verifies the signed kit digest and source commit.

## Run the checks

From a checkout with the pinned sibling dependencies installed, run
`npm run test:recipes -- export-and-restore-work`. See the [recipe check setup](../../guides/validation.md#run-the-checkpoint-backed-recipes) for the exact coverage and prerequisites.
