---
id: "publish-forkable-public-starters"
title: "Publish public starters with temporary forks"
summary: "Publish a read-only Tendril with editable source so visitors can try it locally, create a temporary private fork, or keep a permanent copy."
group: "Keep work dependable"
tags: ["public", "starter", "fork", "ephemeral", "try", "self-hosted", "templates"]
choices: ["Instant browser-local tryout before sign-in vs real 24h private ephemeral fork", "Clean start, start with sample data, or follow upstream updates", "Read-only public starter vs live open-write public Tendril with Fork"]
capabilities: []
evidence: "explained"
related: ["develop-self-hosted-tendrils-with-git", "remix-and-snapshot-apps", "choose-page-governance", "produce-pages-from-templates"]
sources: ["tendriller:docs/SELF_HOSTED_SOURCE.md", "tendriller:docs/PAGE_BRANCHES.md", "tendriller:docs/tutorial/shared/helpers/branches-view.mjs", "tendriller:session/browser-branches.mjs", "tendriller:docs/tutorial/shared/ui/public-starter-bar.mjs", "tendriller:server/src/page-branches.ts", "tendriller:server/src/owner-pages.ts", "tendriller:server/src/lifetime.ts", "tendriller:session/branches.mjs", "tendriller:server/src/router.ts", "tendriller:server/src/home-account-api.ts", "tendriller:server/src/accounts/keys.ts"]
---

# Publish public starters with temporary forks

Instead of distributing starter apps only as static GitHub repos, host each starter as a live read-only public Chronolog (`--authority open`, `openRead: true`, `openWrite: false`) with its `source` topic populated and an admin checkpoint sealed.

Publishing source on the starter's public log serves its built UI from the host. A standard
source build on a private fork defaults to encrypted publication.

## Mount the starter bar

Import `mountPublicStarterBar` from `@tendriller/kit/starter-bar`:

```js
import { mountPublicStarterBar } from '@tendriller/kit/starter-bar';

mountPublicStarterBar({
  session,
  configuration,
  openRead: true,
  openWrite: false,
  serviceOrigin,
  pageId,
  onStartLocalSandbox: () => startInMemoryForkOverlay(),
  hasLocalSandboxEdits: () => localEditCount > 0,
});
```

## How the three visitor flows work

1. **Try locally.** Supply an application-owned sandbox callback to offer a
   browser-only trial. **Inspect source** reads the page's Git source through
   `createSourceRepo`; public files come from the CAS mirror when the device has
   no local copy, verified against their Git SHAs.
2. **Try with an agent.** Sign in on the public page and choose a closed 24-hour
   fork. The browser transfers the selected source and state to the new owner's
   page, where future writes are encrypted. Keep both pages open until the
   transfer finishes. A tryout only uses a free active-page slot; it never
   archives your other pages. The service's `/fork?lifetime=ephemeral`
   confirmation offers a copy of the published app files. It shows the source
   title only after checking that the signed-in account can copy the source.
3. **Keep a copy.** Use **Keep this Tendril** before expiration to convert the
   temporary page to a resident page in the active slot it already holds (or pin
   it). A closed fork copies the starter's state (`state`) or keeps only the
   source and reducer bindings (`clean`).
   Following upstream requires an unencrypted log to accept public source
   application operations, and a peer must deliver those operations to the child.
   Git source is transferred through verified export/import with unchanged Git
   SHAs and destination content keys; further source changes use Git remotes.
   Private UI transfers retain exact retry identities. Hidden private reducer
   topics support closed state and clean forks; their names never enter a public
   follow allowlist.

The maintained **Forks and branches** panel exposes **Start clean (keep app and
source)** under **Starting data**. Receiving later parent changes requires a
state copy. Pending choices stay locked for exact retry, including after reload.
Only a fresh, proven preparation rejection offers an explicit different-copy
action; it leaves the allocated page in place. Uncertain transfers keep their
original request and cannot be replaced from that panel.

Signed-in navigation through the service root or the former dashboard entry
opens the account's canonical Home, provisioning it when needed. Keep starter
copying on the explicit fork flow and return the resulting page URL; do not make
the old dashboard HTML part of the transfer protocol. The existing allocation
routes and Home's account actions still converge on the same `allocateFork`.
In merge review, **Approve selected changes** approves the retained exact source
hashes; friendly wording does not broaden that selection or skip the preview.

## Live open-write public Tendrils

On public collaborative pages (`openWrite: true`), pass `openWrite: true` to `mountPublicStarterBar`: visitors collaborate directly in the shared public Chronolog while keeping a **Fork my own copy** and **Inspect source** action in the header.
