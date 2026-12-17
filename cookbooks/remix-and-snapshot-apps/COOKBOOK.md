---
id: "remix-and-snapshot-apps"
title: "Remix an app or copy the data you can read"
summary: "Choose a clean source reuse, a separate live-data copy, or signed follow/merge; know what will not be transferred."
group: "Build on the session"
choices: ["Clean app/source or current readable data", "Independent copy or public family follow and merge"]
evidence: "exercised"
related: ["fork-workspaces-and-processes", "export-and-restore-work", "upstream-templates-and-cross-log-updates"]
sources: ["tendriller:docs/PAGE_FORKS.md", "tendriller:session/log-forks.mjs", "tendriller:tools/cli/test/page-forks-family.test.mjs", "tendriller:scripts/test/desktop-domain.test.mjs", "chronolog:packages/peer-session/src/log-application-derive.test.ts"]
---

# Remix an app or copy the data you can read

Use **Remix Workspace** to make a new page with its own log and authorities. **Start clean** carries published app and source but not live state, device keys or private files. **Copy current data** captures only the data the copying participant can read. A process split is not a page copy; use the [fork cookbook](../fork-workspaces-and-processes/COOKBOOK.md) for historical continuation selection.

The source Worker seals the capture to the new device's ML-KEM key. The new page verifies and seeds it with a command under its own authority, not as plaintext in an authority fact. SQLite transfers schema and logical rows, not free pages; an FTS5 external-content index is rebuilt. Public OS CAS is allowed only from public domains and bounded by unique nodes and encoded bytes. Private attachment references are refused; a clean copy is the alternative. An interrupted handoff can resume; verify that the target retains an empty public binding such as `mail` as well as populated data.

When reading family history from a checkpoint, use `fetchFamilyFacts` to
page through earlier facts. A page may advance only the settlement cursor.
Continue to the end and check the returned fact IDs for duplicates.

For public family logs, use `tendril page fork <source> <child> --follow-parent`, then `tendril page follow <child> --dry-run` or `tendril page merge <child> <source> --dry-run` before moving signed commands. A follow cursor keeps `{ receivedAtMs, factId }` per public domain. Preserve both fields so a page boundary inside one millisecond skips no facts. Each destination checks the original signer, and neither seed state nor subject keys are merged. A signature is necessary but not sufficient: an unauthorized signer must fail under target policy. Family-targeted commands that emit execution claims keep their original family target; eligible claims use a separate log-targeted fact.

## Run the checks

If a snapshot includes a process window, check the tree topic and PID together after restoring it. Two different trees can each have a child with the same PID.

From a checkout with the pinned sibling dependencies installed, run
`npm run test:recipes -- remix-and-snapshot-apps`. See the [recipe check setup](../../guides/validation.md#run-the-checkpoint-backed-recipes) for the exact coverage and prerequisites.
