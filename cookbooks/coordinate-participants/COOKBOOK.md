---
id: coordinate-participants
title: Coordinate people, views and independent agents
summary: "Coordinate people, views and agent runs as an ordinary reducer on the page log: per-tab Workers, independently admitted signers, addressed requests, fenced claims and frozen contribution slots."
group: Coordinate people and tools
tags: ["collaboration", "agents", "claims", "finality", "participants"]
choices: ["Shared local owner or independently enrolled signer", "One executor or frozen contribution slots", "Durable outcome or disposable progress"]
capabilities: ["Chronolog application session"]
related: ["run-a-peer-application", "share-live-signals"]
evidence: explained
sources: ["tendriller:docs/MULTIPARTICIPANT.md", "tendriller:docs/STATE_MODELS.md", "chronolog:packages/materializer/src/std/programs/reducer.mjs", "chronolog:packages/materializer/src/std/programs/schema.mjs"]
---

# Coordinate people, views and independent agents

A reviewer opens a board on a laptop and an inspection view on a phone. Two
specialist agents review the same evidence independently. A second laptop tab
opens the discussion without taking over its draft or signing store. The person
can see who was asked, who is working, what each specialist contributed, and which
results informed the final decision. Closing the discussion does not cancel work.

Coordination is application state. Write it as a reducer bound to a topic of the
page log ([state models](https://github.com/werg/tendriller/blob/HEAD/docs/STATE_MODELS.md)),
so every replica derives the same requests, claims and results from the same signed
writes. Tendriller ships no task-coordination module or client for this
(`@tendriller/core/collaboration` is gone); this cookbook adds the review policy
and a reducer to adapt. Chronolog owns every signed write, coherent projection and
replica, and the page's `$admission` roles decide who may write. The cookbook adds
no session owner or retry queue.

## Choose identities deliberately

| Choice | Use it when | Consequence |
| --- | --- | --- |
| Attach another page or tool to the existing local owner | The clients intentionally use the same signing authority | Each attachment has a distinct endpoint/incarnation and independent waits; the signer and operation journal are shared |
| Enroll an independent agent profile | An agent needs separate authority, revocation or retention | The agent keeps its own signing identity, store, grants and process |
| Add a companion device | A person wants to continue from another device | Share application state through its own enrolled signer; choose draft copying and task handoff explicitly |

An endpoint is a routing and attribution boundary. Same-origin code using the
same signer is still in one trust boundary. A logical agent label does not grant
authority; use an authenticated binding or display it as unverified context.
Recipient addressing does not hide data from authorized history readers. A public
display needs a separately authorized projection or history.

Inside the reducer, identity comes from the transaction, never the payload. A
program sees the actual signer (`tx.author`), the write's intent id (`tx.opId`)
and the operation id the caller chose, which the page log signs into the write
as its command id (`tx.operationId`). Record those on every request, claim and
result. A device label, run name or document label in the payload is only what the
signer asserted. A reply references its original request and contribution slot; it
cannot become a fresh request because an observer received it.

## Model requests, claims and results

A small reducer shows the shape. The request freezes its contribution slots, a
claim takes one slot, and a result must name the claim it answers, so a late
earlier claim that wins the slot visibly supersedes it.

```js
import { defineReducer } from 'chronolog/reducer';

const id = { type: 'string', minLength: 1, maxLength: 64 };

export default defineReducer({
  initialState: { tasks: {} },
  commands: {
    request: {
      requiredCapability: 'writer',
      input: { type: 'object', required: ['taskId', 'slots'], additionalProperties: false,
        properties: { taskId: id, slots: { type: 'array', items: id, minItems: 1, maxItems: 32 } } },
      run(state, input, tx, ctx) {
        if (state.tasks[input.taskId]) ctx.reject('task_exists', input.taskId);
        const slots = Object.fromEntries(input.slots.map(slot => [slot, { claim: null, result: null }]));
        const task = { by: tx.author, requestOp: tx.opId, operation: tx.operationId, slots };
        return { state: { tasks: { ...state.tasks, [input.taskId]: task } } };
      },
    },
    claim: {
      requiredCapability: 'writer',
      input: { type: 'object', required: ['taskId', 'slot'], additionalProperties: false, properties: { taskId: id, slot: id } },
      run(state, input, tx, ctx) {
        const slot = state.tasks[input.taskId]?.slots[input.slot];
        if (!slot) ctx.reject('unknown_slot');
        if (slot.claim) ctx.reject('slot_claimed', slot.claim.by);
        const task = state.tasks[input.taskId];
        const claimed = { ...task, slots: { ...task.slots, [input.slot]: { ...slot, claim: { by: tx.author, op: tx.opId } } } };
        return { state: { tasks: { ...state.tasks, [input.taskId]: claimed } } };
      },
    },
    result: {
      requiredCapability: 'writer',
      input: { type: 'object', required: ['taskId', 'slot', 'claimOp', 'text'], additionalProperties: false,
        properties: { taskId: id, slot: id, claimOp: id, text: { type: 'string', maxLength: 4000 } } },
      run(state, input, tx, ctx) {
        const task = state.tasks[input.taskId];
        const slot = task?.slots[input.slot];
        if (!slot?.claim || slot.claim.by !== tx.author || slot.claim.op !== input.claimOp) ctx.reject('claim_superseded');
        const done = { ...slot, result: { by: tx.author, op: tx.opId, text: input.text } };
        return { state: { tasks: { ...state.tasks, [input.taskId]: { ...task, slots: { ...task.slots, [input.slot]: done } } } } };
      },
    },
  },
  queries: {
    task: { input: { type: 'object', required: ['taskId'], additionalProperties: false, properties: { taskId: id } },
      run: (state, args) => state.tasks[args.taskId] ?? null },
  },
});
```

Bind it as a topic reducer (`"reducers": { "tasks": "tasks.mjs" }` in `tendril.json`, or the
page's domain) and let the page Worker serve the definition. Page-log programs
ask only the grammar's capability words (`writer` here, or `administrator`; `scope:<name>`
is `capability:unknown`), so keep per-slot eligibility in the reducer's own state, for
example `eligibleSigners` on each slot, and check it against `tx.author`. Add a `finalize`
command that names the parent version and the exact accepted result ids when the
review ends; it records a domain synthesis, not a proof.

## Keep the first complete journey small

1. Open the board and the discussion as tabs of the same profile. Preserve a
   different view ID and draft for each document. Restore a draft deliberately
   after a new endpoint incarnation rather than reusing a live endpoint identity.
2. Choose one eligible recipient for an ordinary request. Show that recipient
   beside the send control and retain the operation reference before waiting.
3. For independent reviews, create one parent with a frozen set of contribution
   slots, and choose how it completes: all slots, the first accepted result, or an
   explicit manual synthesis.
4. Each assigned agent claims a slot before reversible local computation. It
   reports disposable progress as a signed stream for its run, not as durable state.
5. Accept a result only under the current claim and the context it was made
   against. Keep late and superseded evidence attributed without replacing accepted
   work.
6. Finalize against the current parent version and record the exact accepted
   contribution identities. Show failed and missing contributors visibly.
7. Reopen a view, inspect the same original operations and continue from the
   current projection. A late earlier write can revise claims and results; retain
   the original intent rather than silently creating another operation.

A claim describes one currently derived owner in a captured projection, **not
exclusive offline execution authority**. Two disconnected authors can both observe
accepted claims; after union and authored-time replay, one outcome may reject.
An earlier write can also remove a previously shown result, and neither stops CPU
work nor recalls an external effect a disconnected worker already dispatched.
Render coherent snapshots plus independent local drafts, never append arrivals into
a second UI state database. Ordinary Save waits only for durable local signing and
storage, and a successful write receipt is not proof that a result was accepted:
query the reducer's state.

A page-log write is final only once the log's anchor statements list it
(`op.finalized()`), which a normal write never waits for. Inspect its outcome and require
the application's release decision before an irreversible external effect. Give
the provider a stable idempotency key and reconcile an uncertain send instead of
dispatching it again (see [Make results final](../make-results-final/COOKBOOK.md)).

## Separate shared work from local presentation

The shared application holds requests, claims, contributions and final decisions.
The view store holds an unsent draft and indexed references to journaled work.
Each pending reference includes the application, actor, operation handle and
stable `opId` identity; one view removing a reviewed reference cannot remove
another view's reference. The operation journal remains the source of signed
proposals.

Keep retained history usable as it grows. Page task cards, messages and results
with bounded queries and a keyset cursor, and read every page of one browse from
one captured view, so a continuation belongs to one revision. When the shared
state changes while someone browses, hold the view and show a refresh notice
instead of skipping or repeating entries. Keep the selected task visible even when
it falls outside the current page, and keep local drafts and the focused
contribution control through a refresh. Complete accepted-result summaries keep
every slot's identity available for synthesis; a visible page of evidence never
redefines the accepted set or the frozen denominator.

An agent that discovers work reads the open tasks from a captured view, releases
that view before it claims, and does not retry a rejected claim until the shared
projection changes. A freed claim can then admit new work, and an unrelated
rejection cannot start a hot retry loop.

The participant surface groups people, signing devices, endpoints and agent runs.
Use labels such as “This view”, “Awaiting a claim” and “Saved on this device”. Show
the actual agent route: native loop, on-demand tool caller, event subscriber or
mounted inbox. An available socket does not prove that a model is running or that
an existing chat can be awakened. Technical references belong in expandable
details and copyable diagnostics.

Camera, microphone, speech, focus and navigation remain local. Other devices may
show a quiet shared update. Never translate one shared message into a broadcast
sensor or attention command. Local Stop means stop waiting unless the user
explicitly requests durable cancellation; cancellation requested and acknowledged
are distinct facts.

## Build and check it

Start from the current service starter's page Worker, browser profile and
admission helpers, and adapt the domain inputs, recipient selection and synthesis
policy to the task. Each same-profile tab keeps its own draft and attachment.
Independently enrolled reviewers (an agent with its own account and device keys)
use their own signer stores, and the page's device-admission flow authorizes the
viewer and each reviewer. Handoff and cancellation acknowledgment are explicit
commands in the reducer, and the UI never takes a second claim on behalf of an
observer.

Verify an actual request, claim, contribution and accepted result at both desktop
and phone widths. Also exercise two local drafts, exact retry after an uncertain
reply, independent reviewer enrollment, a late earlier claim that supersedes a
shown one, and both panels after reload. Use the Tendriller release checks for
host, browser and attachment qualification; a reducer sketch qualifies none of
them.
