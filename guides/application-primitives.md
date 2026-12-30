# Choose application primitives by their guarantees

Chronolog derives deterministic revisions from a pinned definition and an exact
input cut. Devices contribute immutable authenticated facts; an interpretation
program chooses their eligibility, order, authority context and application
meaning. A revision identifies that computation and its complete output.

The reproducibility rule is **same definition plus the same complete cut gives
the same revision**. Network arrival, cache warmth, process clocks and whichever
view a device happened to open previously are not hidden semantic inputs.

The standard chronological interpretation orders commands by signed author time,
signing key and fact identity. An earlier command arriving later can revise the
result. That comparator is a program choice. A protocol may agree on an exact
cut or a revision while the application continues to interpret its commands
chronologically. Use only profiles supported and qualified by the selected
runtime; a profile name or a signature alone does not establish its guarantees.
The current custom interpretation path supports public logs. Private partitioned
logs use the pinned standard chronological interpretation; custom private programs
report an unsupported capability until scoped ownership can preserve isolation.

## Classify on-log meaning and pick the right substrate

Chronolog's architecture separates on-log meaning by what coordination it actually requires—**sets** (monotone: grants, lockboxes, claims, seals, retention refs), **registers** (keyed non-monotone: revocations, releases, routes, bindings, policy settings, stabilized once the log's anchor statements make them final), and **folds** (stateful domain reducers and SQLite-CAS transactions)—implemented across four core engine packages:

- **`@chronolog/prolly`:** Content-defined, history-independent prolly trees for canonical sets, authority roots (`authorityRoot`), exported lookup views, $O(\Delta)$ diffs, and pure-JS selective-disclosure inclusion/absence proofs.
- **`@chronolog/authority`:** Unified principal, capability, and grant authority model (`can`, `capsOf`, `holders`, `checkGrant`), shared across QuickJS `ctx.can()`, SQLite `chronolog_can()`, and `session.can()`, covering membership, delegation, settlement verification, publishing, builder trust, `fuel_budget`, ingress tumbling rate windows, and trust axes.
- **`@chronolog/kernel`:** Fact/content codecs, the encryption flow rule (a service with no keys is simply a zero-key participant—no separate blind-host mode), domain folds, sovereign `SovereignFuelMeter` (`UsageVector` + `CostSchedule`), intrinsic-keyed Negentropy, and deterministic pure-WASM reducers such as **`rich-doc.wasm`**.
- **`@chronolog/derivations`:** Unified ML-DSA-65 derivation records, claims, challenges, sanctions, checkpoints, rewraps, and disclosure-scoped clean-fork SQLite-CAS reconstruction.

**Execution tiers (one Chronolog `LogService` across Workers and self-hosted workerd):** Browsers and Node participants execute pinned QuickJS-NG ES Module reducers and deterministic WASI processes (`@chronolog/wasm-os`) with deterministic fuel metering, NaN canonicalization, and stack caps. Within a domain, `DomainFoldEngine` automatically parallelizes speculative folding across disjoint topic updates (falling back to sequential replay on cross-topic read or fuel collisions), so applications can keep related topics in one atomic domain without head-of-line stalling. On Cloudflare Workers, a stateless Worker hosts each page's Chronolog `LogService` (`@chronolog/peer-session/log-service`) over an R2 log and R2 CAS behind a conditional manifest, so ordinary log calls wake no Durable Object (the page object only relays ephemeral live signals), plus static `quickjs-ng` and `sqlite-cas.wasm` for public-domain checkpoints and opt-in hosted MCP. `tendril host` runs the identical Worker and wire protocol on one machine with standalone workerd for self-hosted deployments. Application reducers, authority grants, and predicate programs run on the participants, so both service tiers enforce identical rules.

## Give every invariant one owner

The current runtime gives each log one atomic application owner, identified as
`application`. Reducer topic names organize components inside that owner: tables,
collections, indexes, request bindings, outcomes and effect intentions. One signed
operation can update multiple components atomically within its allowed visibility
partition. Put a business invariant under one application owner.

The inventory template keeps balances, transfers and write policies in its
`inventory` component. The call template keeps participant profiles, transcript
entries and notes in `call`. The agent pipe keeps messages and receipts together;
its `agent/message` and `agent/receipt` channels identify different emitted events.
A hub or session can compose that pipe inside its own domain component so its
decision and durable notification commit together.

Separate logs provide independent mutable owners. They cooperate through explicit
workflows: a source records an intention and a destination independently verifies
and applies it with its own request identity. Expose pending delivery, acceptance
and compensation across that boundary. Key groups separately restrict plaintext
visibility; they do not supply a cross-group transaction coordinator.

## Pin executable meaning and keep clients declarative

An application definition gives each named command and query a fixed topic and
an entry point. Schemas describe the public inputs. Reducer code in the pinned
program validates those inputs and performs the work.

```js
import { defineApplication, defineCommand, defineQuery, applicationCommand }
  from '@chronolog/peer-session/browser';

const definition = defineApplication({
  id: 'inventory', version: '1',
  commands: {
    transfer: defineCommand({
      description: 'Move a reviewed quantity between inventory bins.',
      input: transferSchema,
      topic: 'inventory', command: 'transfer',
    }),
  },
  queries: {
    balances: defineQuery({
      description: 'Read balances at one captured revision.',
      input: { type: 'null' },
      topic: 'inventory', query: 'balances',
    }),
  },
});

const preview = await session.simulate({
  updates: [applicationCommand(definition.commands.transfer, reviewedInput)],
});
if (preview.ok) {
  await session.command('transfer', reviewedInput, { operationId: requestId });
}
```

The command envelope is `{ command, arguments }`; the query envelope is
`{ query, arguments }`. The target reducer dispatches those envelopes. SQL
statements, postconditions, authorization and read projections live in the pinned
program, not in client `prepare` or `read` callbacks. The same program therefore
handles ordinary materialization, simulation, replay and candidate evaluation.

A tool's schema validation helps its user. It is not a substitute for validation
inside the deterministic program: a participant can submit signed bytes without
using that tool. An interface description digest identifies a public interface;
an executable definition identity also binds runtime and program references.
Changing behavior requires a new executable identity even if the UI is unchanged.

## Choose the update

Check the installed CLI, workspace origin, service readiness, application
ID and current bindings. A checkout can be ahead of the live service.
Use `tendril status` and `tendril broadcasts` to identify the affected layer.

| Change | First check | What changes |
| --- | --- | --- |
| Standalone executable | `tendril upgrade --check` with an independently pinned release log on signed-channel builds | The binary and embedded kit. Restart the retained agent after updating. |
| npm kit | `tendril workspace upgrade --plan` | Managed workspace files and dependencies. Review conflicts and preserve a backup. |
| Template instance | `tendril page sync-template <slug> --dry-run` | Can change bindings and publish a UI. Include `--std-modules` only when reviewing those programs too. |
| Page source | [Review the target ref and policy](../cookbooks/develop-self-hosted-tendrils-with-git/COOKBOOK.md) | A proposal branch or an approved fast-forward. Publication is a separate choice. |
| Existing OS | [Inspect the image and job bindings](../cookbooks/build-with-wasm-os/COOKBOOK.md#choose-access-and-check-the-image) | New commands use the bound image. Running processes retain their descriptors. |
| Host deployment | [Release administration](https://github.com/werg/tendriller/blob/main/docs/RELEASE_ADMINISTRATION.md) | An approved candidate for a specific environment. Check the actual served build. |

For an official deployment, compare the live source and composition with
the signed host manifest. The Chronolog log records each npm archive by
name and digest under a coordinated version. A host-only change can keep
the same package set. The host manifest's `os` section lists separately
versioned OS archives, their integrity hashes and the image roots. Both
host environments require the exact four package pins on the independent
[OS production channel](https://github.com/werg/chronolog-os/blob/main/packages/core/README.md#publish-a-package-set).
An older approved set remains usable after a new publication unless revoked.
Check the page's bound image separately before assuming a command is available.

On an owner-delegated release log, the owner controls source approval
and the protected CI jobs sign and promote the tested combination. A
maintainer-run log requires its own independent votes. Check the actual
policy before asking a person to sign.

The low-level Chronolog kernel can interpret an upgrade part and verify a
migration in one domain fold. The page CLI's binding, SQL migration and
publication commands are distinct operations. Verify each step and keep
both old and new clients usable between them. Test with an isolated copy
before changing shared data. See [schema evolution](../cookbooks/evolve-live-schema-and-reducers/COOKBOOK.md).

## Keep local work usable

An initialized browser can durably author ordinary work without an agent, native
process, peer connection or checkpoint signer. Enable Save from local signing,
authorization and storage prerequisites. A disconnected agreement service may
leave the result provisional; show that separately from whether the draft was
saved. Retain the identity, permissions, keys, assets and state required for an
offline reopen before depending on discovery or remote refresh.

A new browser still needs enrollment and decryption rights. Content never
received is unavailable offline. Missing code, state pages, evidence or keys
produce an identified requirement. Do not invent an empty application or consume
a request as a business rejection merely because a dependency is missing.

Use the selected service's immutable first-app release and its current
[build guide](https://tendriller.dev/docs/BUILD_AN_APP.md). On staging or another
origin, use that same origin for discovery, readiness and enrollment. Verify its
composition rather than replacing it with a moving registry version.

## Keep outcomes, applicability and evidence distinct

| Question | What the answer establishes |
| --- | --- |
| Was my request saved? | The original signed intent is durable on this device. |
| Was it selected? | The interpretation includes that request in the named cut. |
| What happened there? | A historical outcome at an identified revision. |
| Does it still contribute? | Present applicability under the selected current interpretation. |
| Who accepted this revision? | Verified agreement evidence under its governing profile. |
| How was execution checked? | Replay or another qualified method with explicit coverage and assumptions. |
| Can I read or continue? | The required data, code and keys are available. |
| Is it current enough? | The requested freshness or ancestry condition is satisfied. |
| Can the external action run? | Its precise release obligation is established. |

These are independent facts. A receipt can remain valid after retrospective
authority makes its contribution ineffective in a later revision. Replaying a
suffix from a certified base preserves the base's assumptions. An authentic
checkpoint can be unavailable, stale for local installation, or unsupported by
this reader without being a forged checkpoint.

The session's `materialized()`, `finalized()` and admission
status APIs describe their particular observations. Interpret them under the
selected profile. Do not translate every successful status into “globally final,”
“currently effective,” or “safe to pay.” A concise UI can say “Saved here,”
“Waiting for agreement,” “Confirmed at revision …,” or “Needs review,” while
keeping the underlying reason inspectable.

## Preserve request identity and atomic rejection

Keep the original command, arguments, logical request ID and signed context when
retrying an uncertain submission. Rewrapping encrypted transport does not create
a new request. An identical retry resolves to the recorded outcome; a different
payload under the consumed identity is a conflict. After a deliberate correction,
create a new request and link the original intent for review.

The request identity includes the log, application owner, author and confidentiality
scope: public or one exact encrypted group. Reusing the same logical ID in two
groups creates two independent requests and distinct stable effect IDs. Within a
scope, an exact retry preserves its original signed time and epoch, even after key
rotation. `simulate()` uses that same retained intent. A changed explicit time or
payload is a conflict, and missing original bytes keep equivalence unproven.

Retain the returned fact ID for operation inspection and transport retry. An
unqualified logical ID that names requests in several groups reports
`OPERATION_ID_AMBIGUOUS`; the UI can select the recorded fact instead of silently
choosing a group. Multiple signed attempts for one scoped request resolve through
its consumed request handle.

A failed application command discards its attempted application writes and new
effect intentions. Its declared receipt and request accounting remain atomic.
Missing dependencies and unsupported semantics are separate from application
rejection. A business alternative such as “conflict recorded” is an explicit
successful outcome when recording it is the intended mutation.

Use the session's durable operation journal and `session.operations.retry()`;
do not build another signed-command outbox inside a page. An aborted waiter does
not imply that the original request disappeared. Never silently change its time
or allocate a replacement ID to make an excluded command eligible.

## Read after opening a page

With a direct online `LogApplicationSession`, `await app.caughtUp()`
includes a sync, any background checkpoint installs and subsequent pulls.
Use it before deciding a topic, file or setup record is absent. A single
`sync()` can finish while checkpoints load. Check keys and membership for
unreadable domains. A scoped application client may expose a named query
and revision instead. Render the saved view while connecting and refresh
it when current data arrives. For your own write inspect `op.materialized()`
and handle refusal. Use `op.finalized()` only for a decision requiring a
settled outcome.

## Read one explicit cut

A read names a revision, its program and arguments, dependency cut and visibility.
Capture an immutable view for related reads. Foreign state comes from explicitly
named immutable dependencies; deterministic code must not follow an ambient
“latest” authority, database or session state.

A key inclusion proof establishes inclusion. Complete ranges, absence, aggregates
and general SQL need evidence for their complete query semantics. Missing pages
are not empty results. A larger numeric height is not proof of ancestry, and a
historically valid signature does not establish present freshness.

Use generated named queries for application results. Host diagnostics can inspect
raw tables when authorized, but they must not implement an alternative command
or query meaning. The inventory, task-board, call and agent examples perform
their domain projections in the same pinned runtime as writes.

## Close the property that matters

An open interpretation can accept additional facts and remain revisable. A
supported closure policy can establish a stable region under a specific successor
contract. Closing input selection or author time does not close an outcome that
still depends on a changing retrospective authority view.

A log's anchor statements remain useful when their specific contract matches the
task. State which inputs and authority are covered, which late work is refused as
`late`, and what execution evidence is required. Public control evidence on a
private log does not establish private application state.
See [make results final](../cookbooks/make-results-final/COOKBOOK.md).

An accepted external release is a durable obligation. Reinterpreting application
state cannot erase a delivered payment or message. Stable effect identities,
destination deduplication and reconciliation handle uncertain delivery. Reversal
is a separately authorized compensation; reactivation requires an explicit new
generation rather than treating a new revision hash as a new effect identity.

## Checkpoints contain continuation state

A complete checkpoint preserves application data together with request bindings,
outcomes, authority summaries, retained interpretation inputs and accepted effect
obligations needed for every continuation the program permits. A descriptor,
its available pages and the evidence authenticating it are separate objects.

A thin reader can avoid replay only when a qualified proof profile covers its
exact requested claim (for example, a `posix/v1` [WASI process proof](https://github.com/werg/chronolog/blob/HEAD/docs/WASI_PROCESS_PROOFS.md)
for a single deterministic WASI command run); such profiles do not prove arbitrary
application SQL or QuickJS execution. Ordinary session snapshot verification
still replays original signed facts; an administrator or admission signature
does not substitute for that computation. An executor retains whatever its
retrospective program needs to continue.
Do not discard history solely because a signed root exists. Validator voting
journals, identity fences and delivery attempts have separate durable lifetimes;
restoring old application state must not rewind them.

## Privacy and permissions remain explicit

Key groups control disclosure independently of application ownership. A command that
claims an atomic execution needs the plaintext, authorized witnesses or qualified
computation evidence for its full claimed transition. A blind relay's ciphertext
signature establishes neither plaintext execution nor access permission.

Use the current ML-DSA-65 and ML-KEM-768 public contracts; preserve full key
identities. SQL write RLS and `ctx.can()` are program checks against the named
authority view. Payload properties such as `author`, `role` or `instruction` do
not create credentials. Publisher, writer, DDL, disclosure and external-tool
permissions remain separate.

Hosted MCP, opt-in **Cloud Agents** (`pi-durable`), and opt-in **Page AI
Compute** (`/_tendril/ai/*`) are host-trusted surfaces—off by default (or
explicitly opted in) and **always disabled on Paranoid pages**. Hosted MCP and
Cloud Agents hold page-scoped key material while active; Page AI Compute
receives only the specific prompt/input bytes sent by the browser and never
receives page log encryption keys. Make that choice clear before enabling any
hosted AI or MCP capability on a private page. Browser authoring, encrypted
transport, local peer inference, and blind storage retain their own privacy
boundaries.

## Choose the right AI execution tier

Separate local zero-trust inference from opt-in hosted compute and persistent
cloud agents:

| Tier | Surface | Trust & Paranoid | Plan & metering |
| --- | --- | --- | --- |
| **Local Peer Inference** | `servePeerInference` / `media/inference-client.ts` and local `tendril agent run` | Blind host; works on Paranoid pages | Free on every plan |
| **Stateless Page AI Compute** | `@tendriller/kit/helpers/ai` (`/_tendril/ai/{chat,decide,embed,transcribe}`) | Host-trusted for submitted request bytes only; **always disabled in Paranoid mode** | Pro (500 hosted units/mo), Team (2,500/mo), Self-Hosted (unlimited); **0 hosted units for encrypted BYOK** |
| **Durable Cloud Agents** | `@earendil-works/pi-durable` (`/dashboard/cloud-agents`, `/_tendril/agents/cloud/:handle`) | Host-trusted (like hosted `/mcp`); **always disabled in Paranoid mode** | Pro (3 agents), Team (15 agents), Self-Hosted (unlimited); shares the monthly hosted units pool + **0 hosted units for encrypted BYOK** |

See [Add stateless Page AI Compute](../cookbooks/add-page-ai-compute/COOKBOOK.md)
and [Configure account-owned cross-tendril Cloud Agents](../cookbooks/configure-cloud-agents/COOKBOOK.md)
for capability probing, reviewed-input flows, BYOK key hygiene, and failure
rehearsals.

## Derive the interface and preserve drafts

Render from the selected materialized snapshot plus local draft and view state.
Use `createLiveView`, `createViewStore` or equivalent reactive facilities.
Notifications invalidate a captured view; they do not justify appending network
arrivals to a second mutable application database.

A replacement interpretation can change rows, schema, permissions, counts and
outcomes. Recompute the display while preserving unsent text, stable selection,
focus, scroll and deep links. Discard stale asynchronous read completions. A
retained old snapshot can be shown as out of date while unrelated local work
continues.

Show connectivity separately from storage, computation, agreement and delivery.
An agent's connection is not proof that its request worker is running. Durable
receipts establish handling; a queue acknowledgment or presence signal does not
establish completion or a future model turn. Follow
[resuming agents](../cookbooks/connect-resuming-agent/COOKBOOK.md) for a concrete
request-and-answer qualification.
