---
id: "safeguard-invariants-and-preview-edits"
title: "Safeguard topic invariants and preview edits with simulate()"
summary: "Write self-describing reducers with defineReducer, keep shared invariants under one application owner and validate complete candidate state, verify WebAuthn P-256 proofs, and dry-run mutations with session.simulate()."
group: "Data and state"
tags: ["invariants", "admission", "reducers", "simulate", "webauthn"]
choices: ["Topic authorization and candidate postconditions vs explicit workflows between independent owners", "ML-DSA-65 device signers vs external WebAuthn P-256 (crypto@6) proofs"]
capabilities: []
evidence: "explained"
related: ["evolve-live-schema-and-reducers", "choose-page-governance", "make-results-final"]
sources: ["chronolog:docs/CRDT_CONTRACT.md", "chronolog:packages/materializer/src/quickjs-sandbox.ts", "chronolog:docs/POST_QUANTUM_CRYPTOGRAPHY.md", "chronolog:docs/AUTHORITY_MODEL.md", "chronolog:packages/peer-session/src/datalog-authority.ts"]
---

# Safeguard topic invariants and preview edits with `simulate()`

In an evolving local-first app, you want freedom to iterate early and firm guarantees once rules, payout curves or audit trails matter. Chronolog pairs deterministic VM primitives so you never have to choose between an all-or-nothing frozen log and fragile ad-hoc checks: self-describing reducers, one application owner for shared invariants, deterministic proof verification and a dry run before signing.

**Page log scope.** Path seals (frozen or append-only JSON subtrees) are not on the page log. A binding names its module by content address and only a holder of `bind` changes it, and `tendril reducers inspect` shows its program hash and any sealed action. Only a protected repository's program binding and an effects program (`bindLogEffects`) are sealed. Review changes to a protected topic: a protected source topic uses [repository review](../develop-self-hosted-tendrils-with-git/COOKBOOK.md) and its binding is checked separately.

## 1. Author self-describing reducers with `defineReducer`, `ctx.can()`, and `ctx.reject()`

Use `defineReducer` from `chronolog/reducer` to get automatic JSON-schema validation, monotonic capability checks (the log's authority has already refused any author who may not write), and auto-generated `describe()` schemas for MCP and CLI tools. Inputs (`state`, `tx`, `ctx.config`, `ctx.topic()`) are deep-frozen per invocation, and `ctx.reject(code, detail)` cleanly separates intentional domain rejections from unexpected `reducer:crash` exceptions:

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
        if (input.note.length > 500 && !ctx.can('administrator')) {
          ctx.reject('note_too_long', 'only an administrator appends a note over 500 characters');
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

`ctx.can('scope:...')` is not a capability on a page log and fails as `capability:unknown`: gate on the roles (`writer`, `administrator`) as above, and keep finer rights in the program's own state.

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

## 3. Verify WebAuthn P-256 passkeys and HMAC proofs inside reducers (`crypto@6`)

`chronolog:crypto` (`crypto@6`) exposes deterministic SHA-256, HMAC-SHA256 (`hmacSha256(keyHex, messageBytes)`), strict ML-DSA-65 verification (`verifyMLDSA65(publicKeyHex, messageBytes, signatureHex)`) and `verifyP256(publicKeyHex, messageBytes, signatureHex, 'der' | 'compact')` inside QuickJS-NG reducers. Name the signature format explicitly: WebAuthn assertions are DER, raw 64-byte signatures are `compact`. These helpers are deterministic across browsers, Node and hosts that hold only public keys.
ML-DSA verification uses the fixed FIPS context `chronolog/ML-DSA-65/v1`;
application messages must still bind their purpose, log, subject and expiry.
Keep **64-hex (32-byte) principal IDs** (`tx.author`, SQL `actor()`, `session.id`)
distinct from raw wire keys: `verifyMLDSA65` requires the complete 1,952-byte
(3,904-hex) ML-DSA-65 public key and 3,309-byte (6,618-hex) signature without
truncation, while reducer and SQL authorization compare the 64-hex principal ID
derived from that key.

`verifyP256` is only an explicit external WebAuthn helper. It is not a
post-quantum identity algorithm; a policy authorizing exclusively from that
proof retains a classical trust anchor. Validate WebAuthn origin, RP ID,
challenge, flags and replay constraints as part of the application policy.
Changing the signature helper does not establish those checks.

## 4. Preview mutations safely with `session.simulate()`

Before signing a risky migration, complex topic command, or user form submission, run `session.simulate({ updates })` (`tendril simulate <topic> <json>` does the same on a page log, folding the writes into a fork of the owner's local state and signing and storing nothing). It runs the exact `$admission.authorize()`, reducer, SQL RLS and `$admission.verify()` pipeline against live state without signing or writing anything to the log:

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
2. Attempt a command that violates an invariant between two components in one log; confirm every attempted application write and new intention is rolled back.

## Verified cross-log sharing

Pinned projection semantics and strict state-root checks protect cross-log assumptions. A sender proves rows from a source log with `app.show(...)` and attaches them to a target write; a target reducer reads `tx.shown` only after kernel verification against the declared `setSource` rule—a caller-supplied verified flag is not evidence. Source withdrawal revokes reliance but cannot retract data already disclosed to another participant. See [showing state across logs](https://github.com/werg/chronolog/blob/HEAD/docs/SHOWN.md) and [share verified information](https://github.com/werg/tendriller/blob/HEAD/docs/INFORMATION_SHARING.md).

For verifiable compute, a `posix/v1` [WASI process proof](https://github.com/werg/chronolog/blob/HEAD/docs/WASI_PROCESS_PROOFS.md) pins the guest image, inputs and command run. An administrator-signed state root or caller-supplied verifier cannot substitute for checking the proof receipt itself.

Lost-device removal records any outstanding group rotation in signed key state. Replay enforces the minimum write epoch while the next authorized group holder is offline.

Provisional snapshot presentation never replaces the authoritative kernel used to
enforce postconditions. A preview is not a successful-operation receipt;
see [responsive boot](../boot-and-reconnect-private-pages/COOKBOOK.md#verification-stays-on-the-device).
