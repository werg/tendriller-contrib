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
timestamps it; devices pull settled entries and reconcile the rest. Live signals
travel through the same service's signals socket. The host keeps no peer
discovery, invitation or relay service, and facts never travel over direct
links today. Agent wake adapters consume that session without adding another
application event log, cursor HTTP service or WebSocket command protocol.

The host stays blind on every path except opt-in hosted MCP. Hosted MCP is
host-trusted: the server generates each grant's wrap key and seals it under its
own OAuth signing key, so the host operator could unwrap a connected page's
keys. Guides must say so wherever they offer it.
