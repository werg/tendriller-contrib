---
id: "build-with-wasm-os"
title: "Build a shared Wasm OS workspace"
summary: "Run shell tools and resumable apps from a real page session; enforce filesystem policy and record signed decisions without turning a file into an authority grant."
group: "Build on the session"
choices: ["Use the Desktop template or provision a page-owned sandbox", "Use the shell for tools, named SQL routes for shared records"]
evidence: "exercised"
related: ["fork-workspaces-and-processes", "govern-guests-and-derivations", "build-local-hybrid-memory"]
sources: ["tendriller:docs/tutorial/templates/desktop/setup.mjs", "tendriller:docs/tutorial/templates/desktop/domain.mjs", "tendriller:session/os-bridge.mjs", "tendriller:contract/view-protocol.mjs", "tendriller:scripts/test/desktop-domain.test.mjs", "tendriller-contrib:cookbooks/build-with-wasm-os/checks/os-consumer.mjs", "chronolog:packages/materializer/src/std/programs/vfs.mjs"]
---

# Build a shared Wasm OS workspace

Start with `tendril page new my-desktop --template desktop` for a fresh workspace, or `--template commons --access write` for a signed-in public commons. The provisioner binds an OS topic, a drive and a process topic in the same domain; do not assume an older log already has those bindings. Keep the 0.6.0 core, tools and apps archives together in the dependency lock, not in an assumed common directory. A missing companion is an install error, not a reason to run an unpinned binary.

## Use the page session, not a shell RPC you invent

```js
import { createOsBridge } from '@tendriller/core/os-bridge';

// session is the opened Desktop page session, not a raw Worker or LogService.
const os = createOsBridge(session, {
  domain: 'os', topic: 'os/desktop', vfsTopic: 'vfs', procTopic: 'procs',
});
const listing = await os.run('ls /mnt/shared');
await os.file('/shared/example.txt').writeText('hello\n');
const text = await os.file('/shared/example.txt').readText();
```

Auto mode simulates a shell request first. A read-only run signs no fact; mutations submit one atomic update with the staged drive edits, reusing the execution for a matching intent. Use direct `os.file` and `os.tree` calls for file access. Mount views using `createChronologView` from `@tendriller/kit/helpers/view-renderer`; accept validated `chronolog-view/v1` nodes from command output, not arbitrary HTML. Keep built HTML previews in an opaque-origin iframe. For a terminal show the proc-tree's ANSI output, not unsanitized DOM markup.

## Enforce policy at the binding

Native `chronolog/vfs` `config.policy` supports `accountsTopic`, `homePrefix`, `adminPaths`, `lockedPaths` (prefix + topic + flag) and `maxFileBytes`. Grant `chronolog:blob` with the pinned `blob-stat@1` provider for size checks on `casRef` writes. Desktop uses `/home/<user>` ownership, admin-only `/system`, a shared-app demo lock, and a 256 KiB cap. Test direct writes and `vfs.applyFrom`; never rely on shell wrappers to enforce either. When adopting an existing drive, inspect its binding rather than assuming provisioning replaced it.

Bind signed `mail` and `sudo` topics with `bindOsServices` (`bindOsServicesFromBytes` for browser provisioning). A mail sender is derived from the signing account, not a supplied username. Only an administrator can decide a Sudo request, and **approval is a record, not execution**. VFS writes under old inbox/request/bus paths grant nothing. Proc delivery and signalling still check the process's own policy.

## Put shared queries on the shared database

Desktop SQLite Studio uses a `chronolog/sql` topic backed by `chronolog-db` (FTS5 and the `chronolog_tx` view). Use bounded named commands and queries declared by the topic, with write RLS and authorization in the reducer. Test two independent peers inserting and reading after sync. `/pkg/sqlite3` is useful for opening a file in the drive; opening such a file does not create a synchronized SQL topic.

## Run the checks

From a checkout with the pinned sibling dependencies installed, run
`npm run test:recipes -- build-with-wasm-os`. See the [recipe check setup](../../guides/validation.md#run-the-checkpoint-backed-recipes) for the exact coverage and prerequisites.
