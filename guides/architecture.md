# A collection of adaptable cookbooks

This collection is reusable reasoning, not a component or starter catalog. It
has no compatibility APIs, alternate-format readers or state migrations.

The canonical contribution is `cookbooks/<stable-id>/COOKBOOK.md`. Only `id`,
`title`, and `summary` are required metadata. A guide explains applicability,
consequential choices, an adaptable implementation plan, required guarantees,
and concrete verification scenarios. Related guides are reading links, never an
installation graph. Copying a snippet makes it application-owned source.

Contrib owns prose, small examples, deliberate trusted reference implementations,
editorial generation, and adaptation checks. Core owns the browser/service
contract and optional CLI, preview, host bridges, and collector software. The
default core has no application workflow installed and depends on no contrib
release. Checks may consume public core artifacts in one direction.

These responsibilities are design choices, not constraints on improving the
unreleased system. When a cookbook exposes a missing general guarantee or poor
developer experience, improve core and its public contract, then teach the
resulting API here. Repeated application queues, race repairs, or substitute
concurrency protocols are signals to reconsider the platform abstraction.
Application-specific decisions still belong to the application: a shared atomic
state operation, for example, does not decide a team's approval or access policy.

The [multi-participant reference](../cookbooks/coordinate-participants/COOKBOOK.md)
is the current composition for shared conversation and guarded agent work. It
models requests, claims and results as an ordinary reducer on the page log, which
records each write's signer and `opId`. Its review policy stays in Contrib. The
underlying ownership, identity, routing and operation-reference primitives stay in
the public packages; applications use those primitives for conversation and
task-board behavior.

A core improvement should include its behavior across the relevant browser,
service, SDK, and tools surfaces, meaningful failure tests, and an exact source
reference from the affected guides. Revise existing abstractions freely when a
coherent replacement gives authors a better model. A check certifies only the
revision it ran against.

Live measurements, reviewed capture, and private facilitation each carry their
guarantees across different application layouts. Metadata, reading catalog,
gallery, prompts, README, archives, and CI describe the same collection.

Publication integrity describes actual authored bytes; a cookbook's `sources`
are reading pointers, not a requirement to preserve source-byte equality. Keep
attribution and third-party notices; do not infer or grant a new license.

## Event delivery transport

An agent observes changes and reads coherent events through its owned Chronolog
application session, using the same contract as browser and native peers. The
session owns the operation journal, retained history and its log-service link. A
receiver adapter may turn a pending-work notice into a wake for the intended
conversation; cookbooks must explain that receiver and keep delivered and
handled checkpoints separate.

Tendriller hosts the page and supplies explicit lifecycle operations,
publication and the page's log service. Every write is a signed fact that the
device stores, folds provisionally and sends to the log service, which
timestamps it. Devices can also exchange facts, live signals and presence over
Chronolog’s direct peer links. The log service remains the durable record and
catch-up path for devices without a link. Agent wake adapters consume that session without adding another
application event log, cursor HTTP service or WebSocket command protocol.

The host stays blind on every path except opt-in **Hosted MCP**, opt-in
**Cloud Agents** (`pi-durable`), and opt-in **Page AI Compute**
(`/_tendril/ai/*`). Hosted MCP and Cloud Agents are host-trusted: the server
generates or seals their grant/agent keys under host key custody, so the host
operator could unwrap a connected page's keys. Stateless Page AI Compute never
receives page log keys, but does process the specific prompt/input bytes sent
by the browser. All three are disabled on Paranoid pages. Guides must say so
wherever they offer them.

## Three-tier AI execution model

Applications choose the smallest AI tier that fits their privacy and workflow
needs:

1. **Local Peer Inference & Local Agents** (`servePeerInference`, `tendril agent run`):
   runs on the user's own machine, keeps the host blind, works on Paranoid
   pages, and stays free on every plan.
2. **Stateless Page AI Compute** (`@tendriller/kit/helpers/ai`, `/_tendril/ai/*`):
   opt-in single-shot LLM JSON extraction, `decide` classifiers, image
   generation, `sqlite-vec` embeddings, and audio transcription backed by
   hosted Workers AI or encrypted account BYOK keys (0 hosted units). See
   [Add stateless Page AI Compute](../cookbooks/add-page-ai-compute/COOKBOOK.md).
3. **Durable Cloud Agents** (`@earendil-works/pi-durable`, `/dashboard/cloud-agents`):
   account-owned SQLite-backed Durable Object agents attached across multiple
   tendrils with scoped Chronolog OS file, SQL, Git source, and Desktop tools,
   per-tendril trigger policies, and Workers AI or encrypted BYOK keys. See
   [Configure Cloud Agents](../cookbooks/configure-cloud-agents/COOKBOOK.md).

## Unified workspace namespace and execution modes

For pages with a Chronolog OS sandbox, `wasi-chronolog-fs` mounts live replicated
topics directly into the guest POSIX filesystem (`/mnt` for `chronolog/vfs`,
`/src` for `chronolog/source`, `/db` for `chronolog/sql`, `/www` for
the published release, `/proc` for `chronolog/proc-tree`, and `/sys/topics/*`) so
shell tools, browsers, and agents share one coherent namespace. Alongside
durable shared logs, applications distinguish **Private Persisted** local
workspaces (retained across reloads on one device until explicitly claimed or
forked) from **Ephemeral Shared** real-time streams (peer-to-peer signals for
cursors, live previews, and high-frequency games that never bloat the durable
log).
