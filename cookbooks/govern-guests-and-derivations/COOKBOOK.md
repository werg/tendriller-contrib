---
id: "govern-guests-and-derivations"
title: "Govern guest writes and execution claims separately"
summary: "Let members, signed-in visitors and anonymous visitors contribute with different rights; independently decide whose proof-backed execution claims can count."
group: "Keep work dependable"
choices: ["Members only, signed-in guests, or anonymous guests", "Writer-plus deciders or a narrower rule"]
evidence: "exercised"
related: ["choose-page-governance", "teams-and-cross-log-delegation", "build-with-wasm-os"]
sources: ["tendriller:docs/tutorial/templates/desktop/setup.mjs", "tendriller:scripts/test/desktop-domain.test.mjs", "chronolog:packages/peer-session/src/log-application.ts", "chronolog:packages/peer-session/src/datalog-authority.ts", "chronolog:packages/peer-session/src/log-guest-writes.test.ts", "chronolog:packages/verify/src/derivation-deciders.test.ts", "chronolog:packages/verify/src/guest-write-budget.test.ts", "tendriller:server/src/notary-log.ts"]
---

# Govern guest writes and execution claims separately

Decide first whether strangers should contribute at all. For a public page, `--access read` is for browsing, `--access write` enables signed-in guests, and `--access write-anonymous` allows anyone to contribute. Use private keys and admission for private members. Public data is not a private draft: say who can see it before someone writes.

| Actor | Source of standing | Reducer boundary |
| --- | --- | --- |
| Member | Admitted device and log role | Normal `ctx.can(...)` roles; explicit capability checks still apply. |
| Signed-in guest | Visitor key plus host sign-in attestation in the fact | Guest standing on opted-in topics; account bans, ingress limits and reducer policy apply. |
| Anonymous guest | Visitor signature with no attested account | Only where `anyone` is configured; key/log limits still apply. |

A guest is **not** a member, a `writer` or an administrator. A standard VFS, SQL or proc-tree command can accept kernel-admitted `tx.guest` writes while RLS, path ACLs and explicit admin checks still apply. A caller-provided `account`, role or display name is not a credential. Let a signed-in visitor hide their display name without treating that as anonymous admission. Start with one public topic and separate per-key, per-account and whole-log budgets; fact and content uploads share the budget. On the hosted Worker, the R2 transaction charges newly notarized guest facts and non-empty authenticated guest uploads. Retrying an already receipted fact does not consume another fact allowance. A ban stops future guest writes; a withdrawal refolds selected existing work and does not erase every cached copy.

For example, the Desktop demo preset lets guests with write access close
someone else's ordinary shared window for everyone. The initial window
manager state enables this in newly provisioned demo rooms. Pinned windows
still require an administrator and guests cannot close watch-only app windows.
Closing another person's window leaves their process running. The process
tree enforces signal permissions independently.

Keep guest access to exported views consistent. If a guest cannot read a
delegation roster, a request to prove a range of roster keys must also fail.

## Choose who counts as a decider

Use `derive: 'submitters'` on a page to sign each device's own submissions
without turning readers into publishers. In Chronolog the corresponding
publication setting is `derive.attest: 'own'`. Configure verification separately.
Reserve `attest: true` at session scope for devices that also publish replay results.

A replica's derive policy and the log's `derivation_deciders` rule are different. The former chooses execute/verify/trust behavior and quorum; the latter constrains which signatures can satisfy it. The default allows writer-plus members and no guests, including in wildcard-trust mode. Make guest deciders an explicit choice on a limited demo, not an accidental side effect of open writing.

On an administrator's `LogApplicationSession` for a **public** page:

```js
await app.setGuestWrites({ who: 'signed-in', topics: ['procs'] });
await app.setDerivationDeciders({ roles: ['writer'], guests: 'signed-in' });
// Back to default: writer-plus, no guests.
await app.setDerivationDeciders(null);
```

Tightening policy or banning an account invalidates an ineligible cached quorum, including on cold resume. Test a valid signed-in fact, a forged credential, and a signer that loses standing after a claim was cached. `setDerivationDeciders` does not permit publication, elevate a role, or substitute for replay on a high-assurance page.

## Run the checks

Test that a guest cannot redirect an existing editor by supplying a process topic in a window command. The manager derives the binding from the process update in the same fact.

From a checkout with the pinned sibling dependencies installed, run
`npm run test:recipes -- govern-guests-and-derivations`. See the [recipe check setup](../../guides/validation.md#run-the-checkpoint-backed-recipes) for the exact coverage and prerequisites.
