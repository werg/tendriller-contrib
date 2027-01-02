---
id: "build-with-wasm-os"
title: "Build a shared Wasm OS workspace"
summary: "Run shell tools and resumable apps from a real page session; enforce filesystem policy and record signed decisions without turning a file into an authority grant."
group: "Build and evolve"
choices: ["Use the Desktop template or provision a page-owned sandbox", "Use the shell for tools, named SQL routes for shared records"]
evidence: "exercised"
related: ["fork-workspaces-and-processes", "choose-page-governance", "build-local-hybrid-memory"]
sources: ["tendriller:docs/tutorial/shared/helpers/gui-runtime.ts", "tendriller:docs/tutorial/templates/desktop/live-games.ts", "tendriller:docs/tutorial/shared/helpers/process-scheduler.ts", "tendriller:docs/tutorial/shared/helpers/derived-command.ts", "tendriller:docs/tutorial/shared/helpers/derived-binding.ts", "tendriller:docs/tutorial/shared/helpers/browser-os-setup.ts", "tendriller:docs/tutorial/templates/desktop/step-program.ts", "tendriller:docs/tutorial/templates/desktop/gui-catalog.ts", "tendriller:docs/tutorial/templates/desktop/app-frame.ts", "tendriller:docs/tutorial/templates/desktop/portable-apps.ts", "tendriller:docs/tutorial/templates/desktop/setup.ts", "tendriller:docs/tutorial/templates/desktop/domain.ts", "tendriller:docs/tutorial/templates/desktop/package-view.ts", "tendriller:docs/tutorial/templates/desktop/workspace-apps.ts", "tendriller:docs/tutorial/templates/desktop/egress-approval.ts", "tendriller:docs/tutorial/shared/helpers/agent-pipe.ts", "tendriller:session/os-bridge.ts", "tendriller:session/sandbox-build.ts", "tendriller:contract/view-protocol.ts", "tendriller:scripts/test/desktop-domain.test.ts", "tendriller-contrib:cookbooks/build-with-wasm-os/checks/os-consumer.ts", "chronolog:packages/materializer/src/std/programs/vfs.mjs", "chronolog:packages/materializer/src/wasi-chronolog-fs.ts", "tendriller:docs/APPLICATION_SIGNALS.md"]
---

# Build a shared Wasm OS workspace

## Choose access and check the image

From a registered workspace, `tendril page new my-desktop --template desktop --access read`
publishes a publicly readable Desktop with restricted writing. Use
`--template commons --access write` for a public Commons that signed-in visitors
can write to. Use these options only when sharing the content publicly is intended.
A private window runs locally. Shared shell, Python, `/src` Git reads/writes,
`/db` SQLite, and in-log `tendril-build.wasm` builds run natively on **both
public and private/encrypted domains** — private derivations keep their outputs,
checkpoints, and `/src` blobs sealed under the domain's key group with zero
plaintext or private hashes ever sent to the host. Every new
Tendril includes a lazy full-featured `os/dev` sandbox on its unified `app`
domain by default (opt out with `"sandbox": false` in `tendril.json`). Never
widen a private page's access unnecessarily.

For an existing page inspect `tendril --page <slug> reducers inspect`.
New Desktop pages unify `os/desktop`, `vfs`, `procs`, `wm`, `db`, `source`,
and `mail` into one `app` domain (per-topic parallel folding keeps unrelated
topics from stalling each other); older split-domain Desktops place `os/desktop`,
`vfs`, and `procs` in `os`. Inspect the actual bound domain rather than assuming
`os`. A visitor who may not write, or who opens a demo page, starts in a
**private VM**. It keeps file edits, name, theme and windows in this browser
across reloads and writes nothing to the shared log. From there they can open
**Shared VMs**, **Claim permanent VM** or **Connect an agent**. For everyone else
windows open shared, and each app can be opened privately.
Check the bound image and the jobs it grants. An image update may need to
add descriptors to the process tree. Verify a fresh job as well as a resumed
one. Running processes keep their original descriptor. A page UI publication
alone leaves the image unchanged.

For a custom page, the `sandbox` block in `tendril.json` takes `name`, `domain`,
`drive`, `topics`, `tools` and `apps`. Use records such as `{ "name": "jq" }`
in `tools` and `{ "name": "pi", "kind": "tui" }` in `apps`. Resolve the
OS companions from the installed kit. Check the [update scope](../../guides/application-primitives.md#choose-the-update)
before changing the kit or an existing template.

On CLI releases with combined provisioning, Desktop can build its files during
initialization and publish them through the owner session that prepared the log.
For copied source, use
[the combined initialize and publish command](../produce-pages-from-templates/COOKBOOK.md#instance-or-copy)
when the installed CLI advertises it.

Let private tools start while the shared replica loads. Use the cached window list only for display and queue shared launches until the verified view arrives. For a small, self-contained app like Fifteen, set `prestart: true` in the GUI catalog only after checking that startup has no effects. An idle frame must receive no room data or commands before adoption. Test a launch both with and without a prepared frame.

Measure time to the first result separately from time to the prompt. A program
may fault in many 64 KiB pages on first use. Chronolog can fetch adjacent
public pages in bounded batches even on a scratch branch. Speculative reads
stay in the branch's cache and a missing neighbour falls back to fetching the
required page. Keep large files demand-paged. To measure this on a published
Desktop, run `node scripts/bench/desktop.ts https://YOUR-DESKTOP/` in Tendriller.

## Use the page session, not a shell RPC you invent

```js
import { createOsBridge } from '@tendriller/core/os-bridge';

// session is the opened Desktop page session, not a raw Worker or LogService.
// New Desktop pages unify OS topics under domain: 'app' (use domain: 'os' on legacy split-domain pages).
const os = createOsBridge(session, {
  domain: 'app', topic: 'os/desktop', vfsTopic: 'vfs', procTopic: 'procs',
});
const listing = await os.run('ls /mnt/shared', { mode: 'ephemeral' });
if (!listing.ok) throw Error(listing.stderr || 'Drive listing failed');
await os.file('/shared/example.txt').writeText('hello\n');
const text = await os.file('/shared/example.txt').readText();
```

Auto mode simulates a shell request first. A read-only run signs no fact; mutations submit one atomic update with the staged drive edits, reusing the execution for a matching intent. Use direct `os.file` and `os.tree` calls for file access. Mount views using `createChronologView` from `@tendriller/kit/helpers/view-renderer`; accept validated `chronolog-view/v1` nodes from command output, not arbitrary HTML. Keep built HTML previews in an opaque-origin iframe. For a terminal show the proc-tree's ANSI output, not unsanitized DOM markup. A process that prints on may keep only the end of its output. Follow it with `followOutput` from `@chronolog/wasm-os/run-output`, which answers what is new since the last record and says where output is missing.

Desktop uses commit mode for the shared shell, including reads such as `ls`.
The OS operation, drive changes and `os/journals` entry share a transaction and
a domain. After local materialization the bridge queries the OS result by
operation ID, avoiding a copy of every topic from the worker. Render the
retained output by window and operation ID. Never execute
a remote transcript. A stale working directory rejects the transaction. If a
receipt is missing, check the operation ID in history before running it again.

For a recoverable shared GUI save, keep a device copy until the log accepts it.
Input counts as saved once this device holds it. Desktop shows **Saving…** when
the log takes longer than 1.5 seconds to confirm, and the window says what went
wrong when it refuses. A timeout leaves the outcome unknown.

A one-shot shell command receives a finite input stream. To verify CPython
on the full OS image, run `python3 -c 'print(6 * 7)'` and expect `42`.
Start `python` or `ipython` in a terminal to keep variables across prompts.
These foreground jobs use the bound CPython image. Separate one-shot calls
start fresh interpreters. Check that the job accepts input and that Ctrl-C
returns control. For C and C++ check for the image's Clang with `cc --version`.
A fork uses copy-on-write memory. Later writes diverge between processes.

### WASI 0.14+ capabilities & packages

- **Packages (`tendril os env add` / `pkg add`):** Install packages from the CLI (`tendril os env add nixpkgs:figlet pypi:rich --page <slug>` or `tendril os env apply` with `chronolog.env.json`) or inside a Shared VM terminal (`pkg search`, `pkg add`, `pkg list`, `pkg remove`, subject to member vote or admin approval).
- **Deterministic POSIX, threads & memory:** WASI processes support `mmap`, copy-on-write `fork`/`exec`, pipes/sockets, shared memory, and `wasm32-wasip1-threads` lowered deterministically onto cooperative turns (`chronolog-wasm-threads-lowering/v1`) so threaded C/C++/Rust/Python programs replay identically across devices.
- **Single-pass pausing & 128-bit SIMD (no Asyncify overhead):** Stoppable programs, dynamically loaded libraries, and forks compile through Chronolog's single-pass pausing/metering pass rather than Binaryen Asyncify, with fixed-width 128-bit Wasm SIMD enabled (`-msimd128`).
- **Scientific Python & native toolchains:** The full OS image ships OpenBLAS-backed `numpy` (with Wasm SIMD kernels), `matplotlib` (Agg backend rendering plots inline in notebooks), and Clang + `make`/`cc` (`cc`/`c++`) for reproducible in-browser compilation.

For an editor, keep the version, writing intent ID and page root from the same read as the text. Pass that snapshot to a guarded save or delete. A delete followed by recreation can reuse a version number. After saving, check the new revision before editing further. A signed fact ID can differ from the writing intent ID.

```js
const file = os.file('/shared/example.txt');
const { text, ...base } = await file.readSnapshot();
await file.writeText((text ?? '') + 'another line\n', base);
```

A missing file returns null text with version zero. Read failures propagate.
On a conflict keep the draft, reload the current text and reconcile the edits.
Each batch of a large write can settle separately. Publish a manifest only
after all its files have succeeded.

If another device must build from newly staged files, use a signed session and
`os.writeFiles(entries, { push: true, signal })`. The bridge hands each batch to
the page's host before it resolves, so others see the files on arrival, and
nothing in it waits for finality. A delivered batch alone does not say the VFS
accepted the write: check each batch's outcome.

For a dependent write, require `assertReads` on the source drive and include it
in the same atomic submission as the write. Pass `basedOnReads` with absolute paths
mapped to the original `stat` values for `opId` and `version`, or to `null` for
a missing path. Unrelated edits can proceed. On `vfs:stale_read`, retain the
draft and refresh the source before retrying. If the binding lacks the guard,
upgrade it before accepting dependent writes.

## Enforce policy at the binding

Native `chronolog/vfs` `config.policy` supports `accountsTopic`, `homePrefix`, `adminPaths`, `lockedPaths` (prefix + topic + flag) and `maxFileBytes`. Grant `chronolog:blob` with the pinned `blob-stat@1` provider for size checks on `casRef` writes. Desktop uses `/home/<user>` ownership and an admin-only `/system`, and sets no size cap: the drive keeps large files by reference and peers fetch them when they are opened. Test direct writes and `vfs.applyFrom`; never rely on shell wrappers to enforce either. When adopting an existing drive, inspect its binding rather than assuming provisioning replaced it.

Bind signed `mail` and `sudo` topics with `bindOsServices` (`bindOsServicesFromBytes` for browser provisioning). A mail sender is derived from the signing account, not a supplied username. A Sudo request names one command, and the page's members vote on it (`voters`, `minQuorum`). **An approval allows exactly that command, once.** The device that asked then runs it as root. Desktop asks for two votes, and offers an administrator who runs `pkg add` to install at once. VFS writes under old inbox/request/bus paths grant nothing. Proc delivery and signalling still check the process's own policy.

Desktop has no personal Mail inbox. Its Chat is the page's conversation, the `agent/message` topic that `agentPipe` (`@tendriller/kit/helpers/agent-pipe`) adds to an application definition; mail does not appear there. Post with the page's `agentMessage` command or `tendril os chat send`.

## Put shared queries on the shared database & unified POSIX namespace

Inside both ephemeral shell commands and resident `chronolog/proc-tree` jobs, Chronolog's WASI filesystem (`wasi-chronolog-fs`) projects live replicated topics onto POSIX mounts alongside `/mnt` (`chronolog/vfs`):

- **`/src`** → `chronolog/source`: the page's Git source repository (edits commit atomically back to `source`; also browseable in File Explorer and Live Preview).
- **`/db`** → `chronolog/sql`: `/db/schema.sql`, `/db/tables/*.csv`, `/db/exec`, and `/db/main.sqlite`. Query `/db/main.sqlite` read-only with nixpkgs `sqlite3 "file:/db/main.sqlite?immutable=1" "SELECT …"`, and apply SQL mutations through `/db/exec` or `tendril data sql` (which forwards committed transactions to the bound `chronolog/sql` topic while discarding rollbacks); opening ordinary `.sqlite` files under `/mnt` operates on local drive files separately. The OS shell also exposes `/pkg/tendril` directly so mixed `tendril | shell` pipelines run in one shell session.
- **`/www`** → the page's published release: read-only assets.
- **`/proc`** → `chronolog/proc-tree` and **`/sys/topics/<topic>`** → structured topic state and control files (such as `/sys/topics/wm/ctl`).

On Desktop that topic is `db`, backed by `chronolog-db` (FTS5 and the `chronolog_tx` view). Use bounded named commands and queries declared by the topic, with write RLS and authorization in the reducer. Test two independent peers inserting and reading after sync.

## Share previews & ephemeral real-time streams with active collaborators

Devices that show the same shared process window see each other's unfinished input: strokes and cursors on a canvas, typing in a terminal or a structured view. Nobody has to join first, so tell people that others can see what they type before they send it. High-frequency interactive apps (such as Freedoom and Game of Life) auto-assign seats and exchange real-time inputs over Chronolog's ephemeral peer links rather than saturating the durable log. Closing the window leaves its group.

For another application, follow [Live application signals](https://github.com/werg/tendriller/blob/HEAD/docs/APPLICATION_SIGNALS.md). Join the resource’s topic group (`createTopicGroup` from `@chronolog/peer-session/browser`) on open and leave on hide/teardown so both live signals and peer topic-affinity fast-exchange follow active windows and CLI jobs. Use `@chronolog/wasm-os/jobs` for process-tree addressing (`processTreeTopic`, `isProcessTreeTopic`, `processTreeRoot`), `processGroupRoot` from `@tendriller/kit/helpers/window-group`, `@chronolog/wasm-os/proc-interactions` for guarded process submissions and checked interactions, and `ensureWarmNotebookKernel` from `@chronolog/wasm-os/notebook-kernel` to pre-warm CPython templates. Keep durable operations on the process or document topic. Previews may be lost.

## Share a browser editor

Open **Excalidraw** in a Shared VM. Draw something, wait for the other browser to see it, then go back along the window's timeline and choose **Fork step**. Shared checkpoints capture the document. The local cursor and scroll position belong to each browser. Open the app privately for edits that should stay in this browser. Published document apps load on demand in sandboxed frames. Pi can use the in-browser demo responder or WebGPU without a separate endpoint.

## Install a room app and verify its steps

In an updated Desktop with a public OS domain, an administrator can install a trusted `chronolog/rgba-wasm/v1` package with **Upload package…** under **Shared VM apps**. The room stores the bytes and registry entry. Each window pins its build. A writer can launch it in another browser and run actions locally.

Every browser runs and signs its own steps; nothing runs on another participant's computer for the room. `commitStep` accepts only the submitter's own run at the window's current head and refuses a run against an older point with `wm:stale_run`. Use **Verify action** to replay the latest step independently and **Compare orders** to re-run both orders of a raced input from the same checkpoint. Neither grants anything.

For another application, grant the pinned WASI program with `grantWasiProgram` on a dedicated topic. Use `derivedCommandSource` to validate the request and construct deterministic stdin from the committed predecessor. Pair that computation with the application update using `submitDerivedCommand`. Check the intent and predecessor again before consuming the receipt. Replay with `auditWasiCommand` to compare output bytes by digest and check metered usage independently of trusted claims.

Use `processScheduler` to resume suspended continuations. It wakes a process once per step, waits longer after each refusal and does not repeat a step its program always fails. A Desktop process that opens `/dev/http` waits until the person who asked allows the site. That person's browser then makes the request and records the answer parts, so every device replays the same bytes. No host relays it: a site that refuses cross-origin requests answers with an error, and nothing is fetched while that browser is closed. For your own page run `createOutside` or `serveNetwork` from `@chronolog/wasm-os/outside` (or `@chronolog/wasm-os/network`). Only retry an ambiguous external write if the recipient deduplicates by operation ID. Use `gui-runtime` for observed commands with checkpoint recovery. A game or simulation with a clock runs as a live process: see `openLiveSession` in `@chronolog/wasm-os/live-session` and the Desktop's `live-runs.ts`.

Desktop offers **Settings → Shared edits → Preview until Done** for newly opened checkpoint apps and process jobs. Keep preview state on the device until a completion action. Check the original window head or process input position and the affected files before publishing. On conflict, restore committed state and retain the draft for review. A game that runs live sends its inputs itself. See the local preview section of the Wasm OS integration guide for legacy binding limits.

## Run the checks

When testing a multi-step save, send one `interact` update with ordered `steps` and the matching drive update. Verify that changing the destination refuses the whole operation and leaves the editor open.
