# Cookbook capability validation

The catalog contains design guides. The checks below exercise shared capabilities that an implementation can use. Each application still needs tests for its own workflow, rules, devices and permissions.

| Scenario | Check boundary |
| --- | --- |
| Private boot, reopen, admission and delegated roles | Encrypted log state plus independent participant, Home and host fixtures. Test owner login and recovery on the selected deployment separately. |
| Export and restore | Chronolog verification of retained signed history; same-log repair and refusal on tampering or incorrect authority. Verify a portable CLI export separately with the actual queries and identities. |
| Desktop, named forks and scratchpads | Real `LogApplicationSession` for signed mail/Sudo, VFS ACLs, FTS5 and cold CAS; Worker route for named forks, and CLI family follow/merge. |
| Guest standing and claim deciders | Member, signed-in and anonymous access through a Tendriller page; ingress, shared budgets and cached quorum revalidation in Chronolog. |
| Owner wait tasks and staged VFS writes | Hosted MCP OAuth test Worker dispatches and revokes actual grants; local CLI exercises the VFS tools against a real VFS topic. No promise of a deployed connector waking an unsupported client. |
| Measurements, evidence and ephemeral signals | Portable checks exercise bounds, coalescing and expiry. Qualify actual input rates, mobile permissions and foreground/background behavior on devices. |

Run the independent native and SDK consumer described in [peer application checks](../cookbooks/run-a-peer-application/checks/README.md) for exact source qualification. For deployed staging coverage, see the [core operations guide](https://github.com/werg/tendriller/blob/HEAD/docs/OPERATIONS.md). Package and staging checks cover different failure modes.

## Run the checkpoint-backed recipes

Use clean sibling checkouts at `TENDRILLER_SOURCE` and `CHRONOLOG_SOURCE`.
Run `npm ci --ignore-scripts && npm run build && npm run build:tools` in Tendriller and
`pnpm install --frozen-lockfile` in Chronolog. Then run `npm run test:recipes`
from this collection (Node 24), or pass one or more cookbook IDs after `--`.
For worktrees elsewhere, pass `--upstream-root /path/to/parent` (containing
`chronolog/` and `tendriller/`). The runner checks source identities and fails
on missing/failed/skipped checks. It reuses the named upstream integration
suites instead of maintaining handwritten session doubles. A recipe's operating
and security advice is not itself a test assertion.

The packed consumer also tests the exported OS bridge, real Wasm shell/VFS and
`chronolog-view/v1` with `--kit`. It does not substitute for a fresh IndexedDB
profile, mobile viewport, real sensor, or hosted connector check.

## Qualify the selected composition before claiming these paths

The live-editor, scoped attach-publication, operation-fact evidence and signal-counter
guidance requires packages that contain those APIs. Prose updates do not
qualify a new artifact or deployment.

For the selected candidate, retain exact core/session identities and test
immutable snapshot/save ordering, explicit publication permission and exact retry,
explicit key provisioning plus late-arriving earlier operations in consumers, and signed clock drops
while reliable commands continue. The maintained core and Chronolog suites own
those regressions; the independent packed consumer checks their composed native boundary.
A local `npm run check` here validates content and the deterministic checks,
not native/browser or hosted guarantees. Keep connected local
UX checks separate from production sign-in and physical-device evidence.
