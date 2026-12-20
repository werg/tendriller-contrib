---
id: "evolve-live-schema-and-reducers"
title: "Evolve live schemas, RLS rules, and ES Module reducers without redeploys"
summary: "Author declarative reducers with defineReducer, package them deterministically with @chronolog/pack, stay inside deterministic fuel, dry-run and simulate before signing, and bind topics to the new module on the page log."
group: "Keep work dependable"
tags: ["schema", "reducers", "sql", "rls", "evolution", "simulate", "packages", "determinism", "wasm"]
choices: ["Admin SQL migrations vs non-admin user-owned dynamic tables", "Single ES Module imports vs chronolog-pkg/v1 packages built by @chronolog/pack", "Binding a topic to a new module at once vs reviewing the change on an isolated copy first", "Pre-flight session.simulate() and the reducer dry run before signing"]
capabilities: []
evidence: "explained"
related: ["choose-data-model", "run-a-peer-application", "safeguard-invariants-and-preview-edits"]
sources: ["tendriller:docs/STATE_MODELS.md", "chronolog:docs/PACKAGES_AND_DERIVATIONS.md", "chronolog:packages/materializer/src/wasm-sandbox.ts", "chronolog:AGENTS.md", "chronolog:docs/TEMPLATES.md", "chronolog:docs/VERIFICATION.md", "chronolog:docs/WASI_PROCESSES.md", "chronolog:packages/peer-session/src/definition.ts"]
---

# Evolve live schemas, RLS rules, and ES Module reducers without redeploys

In Chronolog, application logic and database schema live directly inside the log. Administrators and authorized agents can add columns, create tables, update Postgres-style write RLS predicates, or bind a topic to a brand-new hash-pinned ES Module reducer, all via ordinary signed operations. Every connected browser, local agent, and opt-in Hosted MCP Worker picks up the evolution deterministically at its place in the log's authored order, `(authorTime, factId)`.

## Author clean reducers with `defineReducer`, `ctx.can()`, and `ctx.reject()`

Prefer `defineReducer` (`chronolog/reducer`) for small, bounded JSON/KV topics and `defineSqlReducer` (`chronolog/sqlite-helpers`) or `chronolog/sql` for SQL topics. Put any collection that grows in SQLite: a topic's JSON state crosses the VM boundary whole and is re-hashed on every op, so copying a growing collection per op slows every write and every replay.
- Inputs (`state`, `tx`, `ctx.config`, `ctx.topic()`) are deep-frozen per invocation so accidental mutation cannot leak.
- Check capabilities monotonically via `ctx.can('writer')`. The log's authority already refused any author who may not write before a reducer runs; `scope:<name>` is not a capability on a page log and fails as `capability:unknown`.
- Reject domain-invalid requests cleanly with `ctx.reject('code', 'detail')` so callers distinguish intentional business rejections from unexpected `reducer:crash` bugs.

## Package larger reducers deterministically

A single ES Module source in `imports` is enough for small reducers. For
multi-file code, npm dependencies or WASM, build a `chronolog-pkg/v1` package
with `@chronolog/pack` (`packReducers()`, `packNpmTarball()`). It bundles with
esbuild, runs a determinism linter, detects the minimal `builtins`, and emits
the package, a `chronolog-drv/v2` build derivation and `chronolog.lock.json`.
Install the result on a page from the CLI with
`tendril reducers publish <spec> <file> --pack`; add `--verify` to
run Tier-0 bounded QuickJS property/fuzz checks (`packReducers({ verify: true })`)
before publishing (failing immediately on crashes or determinism violations and
uploading the verification derivation into CAS).

- A package resolves relative imports only inside itself and bare imports only
  through its own `dependencies`. It may import a `chronolog:*` builtin only
  when both the topic's binding and the package's `builtins` allow it.
- The derivation link records how the package was built. Replay never needs the
  build sources, and anyone can rebuild and compare the output hash.
- Pure WASM runs through `chronolog:wasm` or a `runtime: 'wasm-pure'` reducer.
  Modules are instrumented for fuel with a call depth cap of 1024, must declare a
  maximum memory, have NaNs canonicalized, and may not use SIMD, threads or
  non-`chronolog` imports. Rejected modules fail with `vm:module_rejected`.

Test an unclaimed operation with a fresh reader. With `derive.attest` set to
`'own'`, a reader that executes the operation on replay should issue no claim
for it. Compare the resulting state with the original writer's state.

Replay checkpoints use the same derivation abstraction as builds:
`chronolog-drv/v2` with profile `chronolog-replay-v1`, exact signed history, genesis
and declared CAS dependencies. Build and checkpoint signatures share the claim
envelope (`chronolog-attestation/v1`), but who may build a package and who may sign
a history checkpoint are separate trust decisions. Verify the pinned computation
independently before using a claimed output. A trusted builder is not automatically
a trusted checkpoint signer.

Derivation inputs are canonical CAS nodes with explicit child hashes in
`CasNode.links`. Arbitrary strings grant neither resource retention nor access.

## Stay inside deterministic fuel

Every consensus call runs in a fresh runtime under one fuel meter. QuickJS
execution, nested `ctx.query` calls, host bridges (charged per byte) and SQLite
work (VDBE steps and page reads) all draw from `GenesisLimits.maxFuel`; genesis
fills in a default when you leave it out. Running out rejects the operation
with `vm:fuel_exhausted` at the same point on every replica. Deep recursion
fails with `vm:stack_exhausted`, also deterministically. There is no wall-clock
timeout for consensus calls; a watchdog applies only to local reads
(`local: true`). Keep per-operation work bounded, page large queries, and test
the largest realistic input with `session.simulate()` before shipping.

Bound reads the same way. A query result crosses the VM boundary as one value of
at most 16,384 JSON nodes, so a query that returns a whole growing table fails
once it passes a few thousand rows. Return one page ordered by indexed columns,
with a keyset cursor (`WHERE (ts, id) < (?, ?) ORDER BY ts DESC, id DESC
LIMIT ?`) and a separate count, as the notes template's `notes` query does
(`{ limit, before }`, `{ count: true }`).

## Review a change on the page log

1. Inspect `tendril --page <slug> reducers inspect` and record the current
   module, imports, program hash and schema. Confirm the writer has bind or
   migration authority for the change. The inspection also lists sealed actions
   (a protected repository's program binding is sealed and cannot change).
2. On a template instance inspect `tendril page sync-template <slug> --dry-run`.
   Add `--std-modules` to that review if it includes pinned standard modules.
   For a custom program use the CLI's `reducers publish` workflow with its
   candidate checks enabled. Use an isolated copy for incompatible changes.
3. Preview command effects with `session.simulate({ updates })` on a client
   exposing simulation. Exercise an invalid input too. A simulation is a
   local candidate and can go stale. Verify the actual operation after signing.
4. Bindings, schema writes and UI publication can complete independently.
   Keep the old client working between steps. Compare the resulting state
   after reopening and confirm the same outcome on another device.

For example, before relying on process input guards, query the bound
`chronolog/proc-tree` with `{ query: 'describe', arguments: {} }`. Check for
`supportsExpectedProcess: true`. Require this capability before sending input.
Simulate a signal with `expectedProcess` containing
the observed `stateRoot` and `incarnation`. Repeat after the targeted PID
advances. The old observation should now produce `proc:state_moved`.

A page binding names its program by content address and only a holder of `bind`
replaces it; only a protected repository's binding can be sealed. Check the [update scope](../../guides/application-primitives.md#choose-the-update)
and the installed CLI's capabilities before taking an irreversible action.

## Separate admin migrations from personal user tables

- **Admin migrations (the topic's `migrate` command / `tendril sql migrate-file`):** Use `session.command('db:migrate', arguments)` with optimistic `expectedSchemaVersion` checks and atomic `policies` updates so tables and their write-RLS triggers change together.
- **User-owned dynamic tables (the topic's `exec` command in user mode):** When `allowUserDdl` is enabled on a `chronolog/sql` topic, any authorized writer can create, index, alter, and drop their own scratch or tracking tables—automatically tracked in `_rls_table_owners` so they can never alter or drop another party's table.

## Surface live schema changes reactively

Never hard-code assumptions that a table's columns are immutable forever. Subscribe to session changes and re-query `session.query('db:schema', null)` (or mount `shared/ui/schema-explorer.mjs`) so newly added columns, tables, and topic bindings appear immediately without losing local unsent drafts.

## Verify

1. Publish syntactically broken reducer JS with `tendril reducers publish <specifier> <file>` and verify it is refused with `reducer_dry_run_failed` without touching the live log.
2. Publish a valid new ES Module topic reducer live with `tendril reducers publish <specifier> <file>`, preview a write with `session.simulate()`, submit an operation to the new topic, and verify a second peer converges on the exact same state without any UI redeploy.
3. Run a live `ALTER TABLE` + RLS update through the `migrate` command, then have a non-admin writer create a personal table and confirm they cannot drop an admin-owned table.
4. Pack a reducer with an npm dependency, install it, and confirm a second peer replays it to the same state root. Rebuild it from its derivation and compare the package hash.
5. Submit an operation that loops without bound and confirm every replica rejects it with `vm:fuel_exhausted`; `session.simulate()` reports the same code first.
