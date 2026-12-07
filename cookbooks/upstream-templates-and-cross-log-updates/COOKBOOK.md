---
id: upstream-templates-and-cross-log-updates
title: Upstream templates, agent-free upgrades, and cross-log awareness
summary: Propagate upstream templates via code-domain following, push-delivered export/import rules with hash-keyed prolly-tree selective-disclosure lookup proofs, ordered dependency cut activations, and agent-free fast-forward or 3-way preview upgrades.
group: Keep work dependable
tags: ["templates", "upstream", "derivations", "cross-log", "paranoid", "git", "preview-branches"]
choices: ["Fast-forward in-browser build reuse or agent-assisted 3-way Git merge into a preview branch", "Untrusted host wake-up hints or Paranoid direct client polling", "Direct fork from an official template or multi-hop org/team template propagation"]
capabilities: ["Chronolog application session", "Self-hosted source topic"]
evidence: exercised
related: ["publish-coherent-updates", "boot-and-reconnect-private-pages", "run-a-peer-application"]
sources: ["tendriller:server/src/application.ts", "tendriller:server/test/upstream-hints.public.test.ts", "tendriller:scripts/publish-official-templates.mjs", "tendriller:tools/cli/lib/cli.mjs", "tendriller:docs/design/UPSTREAM_TEMPLATES_AND_CROSS_LOG_AWARENESS.md", "tendriller:session/upstream.mjs", "tendriller:session/upstream-proof.mjs", "tendriller:scripts/test/upstream-proof.test.mjs", "tendriller:docs/tutorial/shared/helpers/upstream-upgrade.mjs", "tendriller:server/src/upstream-hints.ts", "tendriller:tools/cli/lib/upstream-merge.mjs", "chronolog:packages/peer-session/src/cross-log.ts", "tendriller:docs/design/REDESIGN.md", "chronolog:packages/prolly/src/proof.ts"]
---

# Upstream Templates, Agent-Free Fast-Forward Upgrades & Cross-Log Awareness

## Export/import rules, prolly-tree selective disclosure, and ordered cut activation

Cross-log awareness, authority delegation, and template upgrades unify into **sovereign export/import rules** evaluated at settled source positions:

- **Push-delivered exports and subscriptions:** The source decides disclosure (`can(Target, read, export(Name))`), and the target decides meaning by mapping imported relations, view results, or effects in its own Datalog rules. Targets subscribe to the export's tag so the `deliver` role pushes new source positions automatically (no manual `followObservation` or `followParent` bridge loop); Paranoid pages still refuse host watches and poll directly.
- **Hash-keyed prolly-tree selective-disclosure lookup proofs (`@chronolog/prolly`):** By default, imported relations and keyed lookup views verify against a claimed prolly-tree root using compact Merkle paths with per-entry leaf hashing, hash-keyed exact-match keys (`H(domain_sep || key)`), and blinded sibling hashes—verified in pure JS without SQLite WASM. Proving "Alice is a member" or "release `v2` is published" reveals zero adjacent plaintext keys, zero neighboring rows, and zero SQLite freeblocks. Targets trust the source's own `index` principals by default (adding no new trust party beyond the source's governance), or require M-of-N indexers, spot-check replay with challenges/sanctions, or full replay when the source permits disclosure.
- **Ordered dependency cut activation:** Every imported source position enters the target through an explicit ordered activation committed in the target settlement statement's `links`. Rules can bound staleness (for example, `maxLinkLagMs`) and facts can carry causal cross-log links ("after source@N"). Crucially, when a later source position arrives (such as a membership revocation or withdrawn export), it enters via a **subsequent activation** and governs **future** target commands and live views—it never retroactively rewrites an already-settled target prefix whose committed dependency was an earlier cut. If evidence for a committed dependency cut is missing, evaluation stays pending rather than substituting an older cut.
- **Upstream code-domain following:** Template subscriptions become fork-following of the upstream's **code domain** ("my binding for topic X follows upstream U's latest release", optionally gated by an approval rule or delay). An unmodified downstream page follows automatically in-browser; a diverged page receives an ephemeral domain fork with a 3-way source merge preview (`P~upgrade-upstream/` or `#~upgrade-upstream/`) before the owner chooses to adopt it.

## Verification boundary

A Tendril upstream requires an independently pinned `logId`. Its release descriptor carries original signed history and CAS dependencies; the generic operation-sequence verifier derives the exact `$publications` branch, tree, entry, files, and source reducer policy. A detached signature or host-provided bootstrap state cannot authorize an upgrade. The target retains and reconciles verified source observations before applying, so a valid older packet cannot override already-known later history. This supports public sources and public or private targets without a ZK prover.

The HTTP witness transport is bounded to 4,096 operations, 8,192 CAS nodes, and 16 MiB decoded bytes. Missing dependencies, unsupported source histories, and oversized witnesses block automatic application; use ordinary source synchronization instead. This is provisional knowledge, not proof that no disconnected participant holds a later source fact.

The official `home-bundle` artifact adapter separately requires `manifestHash`, the independently obtained SHA-256 of exact manifest bytes. A claimed `bundleHash`, service URL, or installed baseline is not an authenticity pin. Without that pin, inspection remains available but automatic application is blocked. Every downloaded file requires its pinned SHA-256.

## When to use this pattern

Use this when you ship a template (official Home/Hub templates, or an internal team template) to many downstream Tendrils and want:

- **Unmodified (or dry-run-verified additive-schema) downstream pages** to prompt their owner and upgrade **in-place inside the browser** — no local agent, no bundler — by independently replaying the pinned source publication and reusing its exact content-hashed files (re-encrypting in the browser Worker for private releases), with a 45-second **boot-failure rollback watchdog** and 1-click **append-only rollback** to any prior signed release.
- **Customized / diverged pages** to hand off cleanly to a coding agent that merges upstream into a **Published Branch View** (`P~upgrade-upstream/` or `#~upgrade-upstream/`), where a sticky **Upgrade Preview Bar** shows the offline source diff and lets the owner **Approve & land on `main`** or **Discard preview** in one click.
- **Generalized cross-log awareness** that never trusts the host: non-Paranoid forks and Homes automatically register watches and receive untrusted wake-up hints (`_tendril/upstream/hints` and live discovery WebSocket `upstream_hint` push frames, surfaced as **Updates** badges in Home). Genesis/control bootstrap never waits for optional upstream polling. Paranoid pages reject host watches & pushes (`403 paranoid_mode_no_host_watches`) and poll directly via `createCrossLogWatcher({ mode: 'poll' })`.

## 1. Track an upstream template in `tendril.json`

```sh
tendril source upstream my-app --set https://template-home.tendriller.site/ --branch main --policy prompt
tendril source upstream my-app --check
```

## 2. Mount the in-browser upgrade banner

```js
import { mountUpstreamUpdateBanner } from '@tendriller/kit/helpers/upstream-upgrade';

const banner = mountUpstreamUpdateBanner(bannerSlot, {
  session,
  configuration,
  slug: 'my-app',
  paranoid: Boolean(admissionState?.paranoid),
  onAskAgent: async ({ cliCmd, versionLabel }) => {
    await session.command('postMessage', {
      channel: 'main',
      body: `@agent Upstream **${versionLabel}** is ready — please run \`${cliCmd}\` and share \`[Preview](#~upgrade-upstream/overview)\`.`,
    });
  },
});
```

- When the page is unmodified (`fastForwardEligible: true`), clicking **Update page** downloads upstream's verified files, checks every SHA-256 digest, checks `$reducers.runtime` and `$seals`, signs the new `$publications` release (or re-encrypts in-Worker via `publishPrivateRelease`), and reloads cleanly without losing encrypted state or devices.
- When local commits exist (`status: 'diverged'`), clicking **Ask agent to prepare update** (or copying a plain-language request for the maintainer) hands off to a real 3-way Git merge.

## 3. Agent-assisted 3-way merge & multi-hop propagation

```sh
# Merge upstream into a preview branch and publish P~upgrade-upstream/ for live human review
tendril source merge-upstream my-app --preview-branch upgrade-upstream --publish-preview

# Audit a multi-hop Official -> Org Template -> Team Page graph across a workspace
tendril source propagate official-hub
```

## 4. Generalized cross-log awareness (`@chronolog/peer-session`)

Use `createCrossLogWatcher` directly for any cross-log observation or release-head follower:

```js
import { createCrossLogWatcher } from '@chronolog/peer-session/browser';

const watcher = createCrossLogWatcher({
  mode: paranoid ? 'poll' : 'hint-driven',
  sources: [{
    sourceId: 'upstream',
    kind: 'release-head',
    async check({ signal }) {
      // Cryptographic verification only — never trust a hint payload.
      return verifiedResult;
    },
  }],
});
```

## Recovery and review

Failed update checks stay visible with Check again; they never imply that the
page is current. Unverified publisher information keeps the current page usable.
Manual digest entry is under developer settings and still requires an independent
trusted source. Preview copy explains that edits use the real shared data before
the user chooses Use this version. Developer commands remain available in details.

## Upgrade and publishing contract checks

Reducer inspection passes an operation with `$reducers` updates to Chronolog’s
real `simulate()` API and checks its `outcome` and rejection details. A successful
registry simulation does not prove that every future application operation is
compatible; schema changes still need review and application-specific testing.
Inspection never changes the signed live registry.

The upstream CLI accepts `--set`, `--check`, `--log-id`, `--policy`, `--upstream`,
`--preview-branch`, `--dry-run` and boolean `--publish-preview`. Propagation reads
canonical workspace page records and needs no owner attachment for its scan.
Official publishing creates pages with `page new --template … --name … --authority
open --open-read true --open-write false` and publishes synced existing pages.
It reads `.tendriller/pages/<id>/page.json` using the workspace’s slug-to-ID map.

## Upgrade and restore guarantees

Browser fast-forward requires an unchanged complete reducer graph, including binding configuration, topic deletions, imports, packages and bundle. Registry simulation does not establish migration correctness. Publication and restore require accepted materialization and successful mirror upload; private restore uses normal encrypted publication and retention. Promotion retains the preview source ref as a recovery point and reports partial source-update failures.

Encrypted template releases retain their revision when the destination rotates keys. A later source update creates a new revision only when it changes the publication.
