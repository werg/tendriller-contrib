---
id: "seal-rules-and-enforce-invariants"
title: "Seal immutable rules, enforce topic invariants, and preview edits with simulate()"
summary: "Write self-describing reducers with defineReducer, keep shared invariants under one application owner and validate complete candidate state, lock finalized rules forever with kernel-enforced $seals, verify WebAuthn P-256 proofs, and dry-run mutations with session.simulate()."
group: "Keep work dependable"
tags: ["seals", "immutability", "invariants", "admission", "reducers", "simulate", "webauthn"]
choices: ["Mutable $reducers vs selective kernel-enforced $seals (frozen / append-only)", "Topic authorization and candidate postconditions vs explicit workflows between independent owners", "ML-DSA-65 device signers vs external WebAuthn P-256 (crypto@4) proofs"]
capabilities: []
evidence: "explained"
related: ["evolve-live-schema-and-reducers", "choose-page-governance", "make-results-final"]
sources: ["chronolog:docs/CRDT_CONTRACT.md", "chronolog:packages/materializer/src/quickjs-sandbox.ts", "chronolog:docs/POST_QUANTUM_CRYPTOGRAPHY.md", "chronolog:docs/AUTHORITY_MODEL.md", "chronolog:packages/peer-session/src/datalog-authority.ts"]
---

# Seal immutable rules, enforce topic invariants, and preview edits with `simulate()`

In an evolving local-first app, you want freedom to iterate early—and ironclad guarantees once rules, payout curves, or audit trails are finalized. Chronolog pairs five deterministic VM primitives so you never have to choose between an all-or-nothing frozen log and fragile ad-hoc checks.

**Page log scope.** Use `tendril --page <slug> seals inspect` to inspect page bindings. The path-seal examples below require a runtime exposing those kernel controls. Ordinary page sessions do not provide a generic `session.seal()` command. For a protected source topic, use [repository review](../develop-self-hosted-tendrils-with-git/COOKBOOK.md) and check the specific binding separately. A permanent seal can prevent future fixes.

## 1. Author self-describing reducers with `defineReducer`, `ctx.can()`, and `ctx.reject()`

Use `defineReducer` from `chronolog/reducer` to get automatic JSON-schema validation, monotonic capability/scope checks on top of fail-closed `$admission.authorize()`, and auto-generated `describe()` schemas for MCP and CLI tools. Inputs (`state`, `tx`, `ctx.config`, `ctx.topic()`) are deep-frozen per invocation, and `ctx.reject(code, detail)` cleanly separates intentional domain rejections from unexpected `reducer:crash` exceptions:

```js
import { defineReducer } from 'chronolog/reducer';

export default defineReducer({
  initialState: { entries: [] },
  commands: {
    append: {
      requiredCapability: 'writer',
      input: {
        type: 'object',
        required: ['note'],
        properties: { note: { type: 'string', minLength: 1 } },
        additionalProperties: false,
      },
      run(state, input, tx, ctx) {
        if (!ctx.can('scope:journal:write', tx.author) && !ctx.can('administrator')) {
          ctx.reject('scope_required', 'journal:write scope is required');
        }
        return {
          state: { entries: [...state.entries, { id: tx.opId, note: input.note, at: tx.authorTimestampMs }] },
          events: [{ topic: 'journal.appended', payload: { id: tx.opId } }],
        };
      },
    },
  },
  queries: {
    entries: { input: { type: 'null' }, run: state => state.entries },
  },
});
```

The `scope:journal:write` check needs a log whose `$admission` grants scopes. A page log has none, so there `ctx.can('scope:...')` fails as `capability:unknown`: gate on the roles instead.

## 2. Give semantic invariants one application owner

The current runtime gives one log an atomic application owner; reducer topics
are components inside it. When every treasury disbursement must produce an audit
entry, keep both under that owner. A signed operation can update their visible
components atomically, and pinned postconditions check the complete candidate
state. Rejection discards all attempted writes and new effect intentions while
retaining the request's declared outcome.

Independent logs use explicit reservations and receipted workflows, with visible
intermediate states and compensation. Shared keys do not create distributed
atomicity. Private operations remain confined to their authorized key group.
Foreign reads name immutable dependency views; deterministic execution must not
consult an ambient latest database or authority value.

## 3. Lock finalized rules irreversibly with kernel-enforced `$seals`

Instead of freezing all of `$reducers` at genesis, lock only what must never change using `$seals` (`chronolog/seals` `monotonicSeals`). `TopicKernel` enforces monotonicity and seal checks directly before every commit (even on conflict handlers):
- **Pin individual topic reducers (+ transitive imports):** `reducers[topic] = true` locks that topic's resolved module CAS hash, export name, config, and builtins forever while leaving other topics evolvable. Bind a topic with `closedImports: true` on a direct `cas:sha256-…` package ref (on a page log every binding names its module by content address, so `tendril reducers publish ... --pack` is closed already) so sealing it does not freeze unrelated ambient `$reducers.imports` entries.
- **Lock JSON subtrees as `frozen` or `append-only`:** `paths[topic][dotPath] = 'frozen' | 'append-only'` prevents mutation or truncation of critical state—for example locking `$admission.schedule` as `append-only` while keeping `$admission.members` mutable, or freezing a tournament's rules table before play begins.
- **Gate reducer upgrades on verifiable specs (`$seals.specs`):** Install or monotonically tighten a spec seal (`command: 'sealSpec'` with explicit arguments, on a page log there is no CLI or MCP command to install one: `tendril seals spec` and MCP `seals_spec_set` are gone until spec seals are authority facts) requiring every activation or upgrade of a topic's reducer to carry attested verification evidence (`prop-suite`, `lean-cert`, `tla-model`, or `external-audit`) matching the exact binding identity, engine, and obligations. Use `governance: 'sealed'` with pinned `verifierKeys` and `onRefuted: 'freeze'` for constitutional guarantees (automatically locking `$builders` and `$seals` reducers), and audit active topic verifications off the fast path with `session.auditTopicVerifications()` (the stdio `verifications_audit` tool is gone and hosted `audit_verifications` answers `mcp_tool_unported` on a page log).

```js
// Irreversibly pin the 'ledger' reducer and lock $admission.schedule to append-only
await (await session.seal({
  reducers: ['ledger'],
  paths: [
    { topic: '$admission', path: 'schedule', mode: 'append-only' },
    { topic: 'config', path: 'payoutCurve', mode: 'frozen' },
  ],
})).materialized();
```

By default, sealing any JSON path on topic `T` also seals `reducers[T]` so an admin cannot bypass a path lock by swapping the reducer (override explicitly with `allowMutableReducer: true` only when intended). Sealing an open-imports reducer freezes the whole import map it resolves through; sealing a `closedImports: true` package binding or a builtin-only standard module (`chronolog/builders`, `chronolog/seals`, `chronolog/admission`) leaves unrelated `$reducers.imports` evolvable. Inspect all active pins, paths, spec seals, and audit findings with `tendril seals inspect` (on a page log: the sealed actions and each topic's program hash, read from `log.bindings`), `seals_inspect` (stdio MCP), or `inspect_seals` (hosted MCP). Once your seal configuration itself is complete, you can even seal `$seals` itself.

- **Per-topic trusted-authority upgrades (`$builders.topicPolicies` + `attestedReducers`):** Configure `topicPolicies` on `$builders` (on a page log there is no `tendril builders` command until builder claims are Datalog relations). A listed topic or wildcard defaults to `allowAdminBypass: false`, which requires authority attestations even for administrator submissions and blocks topic deletion. Pair it with `$seals.reducers.$reducers = true` and an append-only or frozen path seal on `$builders.topicPolicies`. The updated kernel also pins inherited builder defaults for existing authority-only entries and prevents newly appended exact entries from shadowing an existing wildcard. Set fields explicitly in each protected entry when global defaults need to remain editable.

On a private log, public `$seals.paths` may name only `$*` topics (`seal:private_path_public`), so the host never learns application paths. `session.seal()` routes an application path seal automatically to the encrypted `chronolog.seals.<group>` topic of that topic's key group, where the kernel enforces it inside the group's partition (`seal:private_path_foreign_group` for a topic of another group). Read them with `session.privateSeals(group)`; `session.seals()` shows the public ones. Reducer pins stay public because topic names in `$reducers` are already public.

Seals govern one log. A signed branch origin can choose different initial state
and seals for its new identity without changing the parent's rules or gaining
parent authority. When reviewed changes return through `includeHistory`, the
parent's reducers, seals and semantic verification still run. All selected source
targets and importer permissions must pass the pre-inclusion view; reducers and
state predicates then evolve sequentially in one atomic destination partition.
A rejection rolls the whole inclusion back. Freeze a proposal's source hashes
and preview it against the actual destination rules before approval.

## 4. Verify WebAuthn P-256 passkeys and HMAC proofs inside reducers (`crypto@4`)

`chronolog:crypto` (`crypto@4`) exposes deterministic SHA-256, HMAC-SHA256 (`hmacSha256(keyHex, messageBytes)`), strict ML-DSA-65 verification (`verifyMLDSA65(publicKeyHex, messageBytes, signatureHex)`) and `verifyP256(publicKeyHex, messageBytes, signatureHex, 'der' | 'compact')` inside QuickJS-NG reducers. Name the signature format explicitly: WebAuthn assertions are DER, raw 64-byte signatures are `compact`. These helpers are deterministic across browsers, Node and blind hosts.
ML-DSA verification uses the fixed FIPS context `chronolog/ML-DSA-65/v1`;
application messages must still bind their purpose, log, subject and expiry.
Public keys contain 1,952 bytes and signatures 3,309 bytes, so their hex
encodings are 3,904 and 6,618 characters respectively. Use the complete key
for authorization, including SQL `actor()`, without truncation.

`verifyP256` is only an explicit external WebAuthn helper. It is not a
post-quantum identity algorithm; a policy authorizing exclusively from that
proof retains a classical trust anchor. Validate WebAuthn origin, RP ID,
challenge, flags and replay constraints as part of the application policy.
Changing the signature helper does not establish those checks.

## 5. Preview mutations safely with `session.simulate()`

Before signing a risky migration, complex topic command, or user form submission, run `session.simulate({ updates })` (`tendril simulate <topic> <json>` does the same on a page log, folding the writes into a fork of the owner's local state and signing and storing nothing). It runs the exact `$admission.authorize()`, reducer, SQL RLS, `$seals`, and `$admission.verify()` pipeline against live state without signing or writing anything to the log:

```js
import { applicationCommand } from '@chronolog/peer-session/browser';

const preview = await session.simulate({
  updates: [applicationCommand(definition.commands.transfer, { from: 'ops', to: 'vendor', amount: 500 })],
});
if (!preview.ok) {
  showValidationError(preview.rejectionCode, preview.rejectionDetail);
}
```

## Verify

1. Call `session.simulate()` with an invalid payload and confirm it returns `{ ok: false, rejectionCode }` with zero new operations stored.
2. Seal a topic reducer and an `append-only` JSON path with `session.seal()`, then verify attempts to swap the reducer (or any transitive `$reducers.imports` helper), weaken the seal, or truncate the path are rejected by `TopicKernel` with `seal:reducer_locked` / `seal:path_frozen`.
3. Attempt a command that violates an invariant between two components in one log; confirm every attempted application write and new intention is rolled back.

## Verified cross-log sharing

Pinned projection semantics and strict replay ancestry protect cross-log assumptions. A target reducer reads ctx.observe only after kernel verification; a caller-supplied verified flag is not evidence. Source export withdrawal revokes reliance but cannot retract data already disclosed to another participant. See share verified information.

Sequence verification pins the guest images, source identity and requested program. An administrator-signed state root or caller-supplied verifier cannot substitute for the complete sequence-authentication and computation proof chain. See programmable sequence proofs.

Lost-device removal records any outstanding group rotation in signed key state. Replay enforces the minimum write epoch while the next authorized group holder is offline.

Provisional snapshot presentation never replaces the authoritative kernel used to
enforce seals and postconditions. A preview is not a successful-operation receipt;
see [responsive boot](../boot-and-reconnect-private-pages/COOKBOOK.md#verification-stays-on-the-device).
