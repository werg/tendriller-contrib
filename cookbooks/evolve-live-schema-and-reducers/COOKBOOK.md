---
id: "evolve-live-schema-and-reducers"
title: "Evolve live schemas, RLS rules, and ES Module reducers without redeploys"
summary: "Author declarative reducers with defineReducer, package them deterministically with @chronolog/pack, stay inside deterministic fuel, dry-run and simulate before signing, hot-publish to $reducers, and lock finished rules with $seals."
group: "Keep work dependable"
tags: ["schema", "reducers", "sql", "rls", "evolution", "seals", "simulate", "packages", "determinism", "wasm"]
choices: ["Admin SQL migrations vs non-admin user-owned dynamic tables", "Single ES Module imports vs chronolog-pkg/v1 packages built by @chronolog/pack", "Hot-evolving $reducers vs selective kernel-enforced $seals", "Pre-flight session.simulate() and dryRunReducerModule before signing"]
capabilities: []
evidence: "explained"
related: ["choose-data-model", "run-a-peer-application", "publish-coherent-updates", "seal-rules-and-enforce-invariants"]
sources: ["tendriller:docs/STATE_MODELS.md", "chronolog:docs/PACKAGES_AND_DERIVATIONS.md", "chronolog:packages/materializer/src/wasm-sandbox.ts", "chronolog:AGENTS.md", "chronolog:docs/TEMPLATES.md", "chronolog:docs/VERIFICATION.md", "chronolog:packages/peer-session/src/definition.ts"]
---

# Evolve live schemas, RLS rules, and ES Module reducers without redeploys

In Chronolog, application logic and database schema live directly inside the log. Administrators and authorized agents can add columns, create tables, update Postgres-style write RLS predicates, or bind brand-new hash-pinned ES Module reducers in `$reducers` via ordinary signed operations. Every connected browser, local agent, and opt-in Hosted MCP Worker picks up the evolution deterministically at the command position selected by the pinned interpretation. The standard program uses signed chronological order.

## Author clean reducers with `defineReducer`, `ctx.can()`, and `ctx.reject()`

Prefer `defineReducer` (`chronolog/reducer`) for small, bounded JSON/KV topics and `defineSqlReducer` (`chronolog/sqlite-helpers`) or `chronolog/sql` for SQL topics. Put any collection that grows in SQLite: a topic's JSON state crosses the VM boundary whole and is re-hashed on every op, so copying a growing collection per op slows every write and every replay.
- Inputs (`state`, `tx`, `ctx.config`, `ctx.topic()`) are deep-frozen per invocation so accidental mutation cannot leak.
- Check capabilities monotonically via `ctx.can('writer')` (and `ctx.can('scope:<name>', tx.author)` on a log whose `$admission` grants scopes; a page log has none, so `scope:<name>` fails there as `capability:unknown`) on top of fail-closed `$admission.authorize()`.
- Reject domain-invalid requests cleanly with `ctx.reject('code', 'detail')` so callers distinguish intentional business rejections from unexpected `reducer:crash` bugs.

## Package larger reducers deterministically

A single ES Module source in `imports` is enough for small reducers. For
multi-file code, npm dependencies or WASM, build a `chronolog-pkg/v1` package
with `@chronolog/pack` (`packReducers()`, `packNpmTarball()`). It bundles with
esbuild, runs a determinism linter, detects the minimal `builtins`, and emits
the package, a `chronolog-drv/v2` build derivation and `chronolog.lock.json`.
Pass the result to `createLogGenesis({ bundle })` or `packages`, or install it
live with `session.installPackage(...)`. From the CLI,
`tendril reducers publish <spec> <file> --pack` does the same; add `--verify` to
run Tier-0 bounded QuickJS property/fuzz checks (`packReducers({ verify: true })`)
before publishing (failing immediately on crashes or determinism violations and
uploading the verification derivation into CAS), and `--closed-imports` to bind
the topic directly to its content-addressed package with `closedImports: true`.

- A package resolves relative imports only inside itself and bare imports only
  through its own `dependencies`. It may import a `chronolog:*` builtin only
  when both `$reducers` and the package's `builtins` allow it.
- The derivation link records how the package was built. Replay never needs the
  build sources, and anyone can rebuild and compare the output hash.
- Pure WASM runs through `chronolog:wasm` or a `runtime: 'wasm-pure'` reducer.
  Modules are instrumented for fuel with a call depth cap of 1024, must declare a
  maximum memory, have NaNs canonicalized, and may not use SIMD, threads or
  non-`chronolog` imports. Rejected modules fail with `vm:module_rejected`.

Replay checkpoints use the same derivation abstraction as builds:
`chronolog-drv/v2` with profile `chronolog-replay-v1`, exact signed history, genesis
and declared CAS dependencies. Build and checkpoint signatures share the computation
attestation envelope, but `$builders` and `$admission` retain different trust
policies. Verify the pinned computation independently before using a claimed output. A trusted builder is not automatically a trusted history signer.

Structured derivation inputs are canonical CAS nodes with explicit child hashes
in `CasNode.links`. Replay history (`chronolog-history/v4`) shares unchanged
256-way buckets and keeps original signed bodies in separate binary nodes.
Execution state (`chronolog-exec/v4`) stages only dirty buckets at commit points;
its receipt and handle lookups do not require the old signed stream. Reducers
still receive their normal logical values. Arbitrary strings grant neither
resource retention nor access.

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

## Always dry-run candidate reducers and simulate edits first

- **Dry-run module upgrades:** Before publishing any custom ES Module to `$reducers`, run `dryRunReducerModule` (from `shared/helpers/live-evolution.mjs`) or `dryRunReducerUpgrade` (`@chronolog/peer-session/kernel`) in an ephemeral in-memory QuickJS-NG + SQLite-CAS sandbox to verify syntax, exports, imports, and sample execution.
- **Simulate live transactions:** Use `session.simulate({ updates })` (`tendril simulate <topic> <json>` does the same on a page log) to preview any command, migration, or RLS policy change against live state—including `$seals` and `$admission.verify()`—without signing or mutating the log.

## Lock finished rules selectively with kernel-enforced `$seals`

Instead of freezing all of `$reducers` forever at genesis, you can iterate freely during early rollout and then lock individual topics or subtrees permanently via `$seals` (`session.seal({ reducers: ['ledger'], paths: [{ topic: '$admission', path: 'schedule', mode: 'append-only' }] })`). Sealing a topic's reducer freezes the whole import map it resolves through, so a sealed topic keeps its exact code. To keep upgrading other topics after that, bind them to direct `cas:sha256-…` refs in `$reducers.topics`. For authority-only upgrades where not even local administrators can install unsigned code on selected topics, configure `$builders.topicPolicies` (`allowAdminBypass: false`) and seal `$reducers` + `$builders.topicPolicies`. See [Seal immutable rules, verify cross-topic invariants, and preview edits with `simulate()`](../seal-rules-and-enforce-invariants/COOKBOOK.md).

## Track outer-shell SemVer vs. deterministic core & standard modules

- **Outer shell vs. deterministic core:** Inspect `CHRONOLOG_RUNTIME_INFO` (`{ version, protocol, runtime }`). An outer-shell version does not establish semantic compatibility. Executable programs and their deterministic runtime are explicitly pinned; if a log declares an unsupported `$reducers.runtime` manifest, `TopicKernel` fails fast with `UNSUPPORTED_REDUCER_RUNTIME` instead of diverging.
- **Advisory minimum client version:** Administrators can set `$admission.minClientVersion` (`tendril page min-client-version <slug> <semver|--clear>`) to recommend an outer-shell upgrade without blocking older clients (`status.clientUpgradeRecommended`).
- **Standard-module & seal-aware diffs:** `planReducerSync({ current, seals, includeStandardModules: true, ... })` (and `tendril page sync-template --std-modules`) reports the seals that block planned changes in `blockedBySeals`. An ordinary reducer seal pins the whole ambient import map. A `closedImports: true` binding or recognized builtin-only standard module leaves unrelated imports editable.

## Separate admin migrations from personal user tables

- **Admin migrations (`evolveSqlSchema` / `tendril sql migrate-file`):** Use `session.command('db:migrate', arguments)` with optimistic `expectedSchemaVersion` checks and atomic `policies` updates so tables and their write-RLS triggers change together.
- **User-owned dynamic tables (`runPersonalDdl`):** When `allowUserDdl` is enabled on a `chronolog/sql` topic, any authorized writer can create, index, alter, and drop their own scratch or tracking tables—automatically tracked in `_rls_table_owners` so they can never alter or drop another party's table.

## Surface live schema changes reactively

Never hard-code assumptions that a table's columns are immutable forever. Subscribe to session changes and re-query `session.query('db:schema', null)` (or mount `shared/ui/schema-explorer.mjs`) so newly added columns, tables, and `$reducers` bindings appear immediately without losing local unsent drafts.

## Verify

1. Pass syntactically broken reducer JS into `dryRunReducerModule` and verify it throws `REDUCER_DRYRUN_FAILED` without touching the live log.
2. Publish a valid new ES Module topic reducer live via `publishReducerModule` (or `tendril reducers publish`), preview a write with `session.simulate()`, submit an operation to the new topic, and verify a second peer converges on the exact same state without any UI redeploy.
3. Run a live `ALTER TABLE` + RLS update via `evolveSqlSchema`, then have a non-admin writer create a personal table and confirm they cannot drop an admin-owned table.
4. Pack a reducer with an npm dependency, install it, and confirm a second peer replays it to the same state root. Rebuild it from its derivation and compare the package hash.
5. Submit an operation that loops without bound and confirm every replica rejects it with `vm:fuel_exhausted`; `session.simulate()` reports the same code first.
