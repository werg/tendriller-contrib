---
id: "export-and-restore-work"
title: "Export readable work or restore a lost log"
summary: "Separate a portable query snapshot, a historical evidence export and a verified service restore; none is a copy of the device’s secrets."
group: "Build on the session"
choices: ["Portable named-query snapshot or same-log repair", "Manual data import or true restore with a full replica"]
evidence: "exercised"
related: ["remix-and-snapshot-apps", "boot-and-reconnect-private-pages"]
sources: ["tendriller:tools/cli/lib/cli.mjs", "tendriller:tools/cli/lib/page-export.mjs", "chronolog:packages/peer-session/src/log-history.test.ts", "chronolog:packages/peer-session/src/log-restore.test.ts"]
---

# Export readable work or restore a lost log

First ask what must work after import. A portable offline JSON export (`tendril page export <slug>`) contains readable named queries that can run with their default input. Inspect its omissions and counts. Keep it private; readable rows are already unsealed. It is not a restore point, and importing it should use normal guarded commands with explicit identity/link mappings and a review of duplicates and unsafe overwrites.

For audit use the application's `exportHistory` bounded range or fact request, and retain the exact signed evidence for an independent verifier. A signed pending fact is not a settled outcome. Verify the statements and linked authority and reject a changed body; figures derived from an incomplete export must be labelled. Verify which group keys are needed before promising that a recipient can read the original data.

For loss of the same host's state, a complete authorized replica can restore with the application's `restoreHost()`: it restores the same log history on a service with the sequencer identity. It neither creates a different log nor grants anyone new keys. Check that the replica has a full verified prefix (old history can be pruned), that the expected host really lost it, and that your requester still holds administrative authority. A missing statement, changed entry, unauthorized restorer or different sequencer must fail. After a successful repair, reopen a second participant and verify a new write, not just the restore response. For a different page use a reviewed remix instead.

## Run the checks

From a checkout with the pinned sibling dependencies installed, run
`npm run test:recipes -- export-and-restore-work`. See the [recipe check setup](../../guides/validation.md#run-the-checkpoint-backed-recipes) for the exact coverage and prerequisites.
