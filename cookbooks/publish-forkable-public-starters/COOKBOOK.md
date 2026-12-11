---
id: "publish-forkable-public-starters"
title: "Publish public starters with temporary forks"
summary: "Publish a read-only Tendril with editable source so visitors can try it locally, create a temporary private fork, or keep a permanent copy."
group: "Keep work dependable"
tags: ["public", "starter", "fork", "ephemeral", "try", "self-hosted", "templates"]
choices: ["Instant browser-local tryout before sign-in vs real 24h private ephemeral fork", "Clean start or start with the starter's data", "Read-only public starter vs live open-write public Tendril with Fork"]
capabilities: []
evidence: "explained"
related: ["develop-self-hosted-tendrils-with-git", "remix-and-snapshot-apps", "choose-page-governance", "produce-pages-from-templates"]
sources: ["tendriller:docs/SELF_HOSTED_SOURCE.md", "tendriller:docs/PAGE_FORKS.md", "tendriller:docs/tutorial/shared/helpers/forks-view.mjs", "tendriller:session/browser-forks.mjs", "tendriller:docs/tutorial/shared/ui/public-starter-bar.mjs", "tendriller:server/src/page-forks.ts", "tendriller:server/src/owner-pages.ts", "tendriller:server/src/lifetime.ts", "tendriller:session/log-forks.mjs", "tendriller:server/src/router.ts", "tendriller:tools/cli/lib/sandbox-build.mjs"]
---

# Publish public starters with temporary forks

Instead of distributing starter apps only as static GitHub repos, host each starter as a live read-only public page (`--access read` at init, or `tendril page access <slug> read` later: anyone reads, a signed-in stranger joins as a reader) with its `source` topic populated. The agent program publishes checkpoints as the page grows, so a visitor's browser starts from the latest one instead of replaying the history. A page created private stays encrypted: to open it to everyone, publish a public copy of it.

Publishing source on the starter's public log serves its built UI from the host. A standard
source build on a private fork defaults to encrypted publication.

With the [Wasm OS integration](https://github.com/werg/tendriller/pull/197),
check an eligible public starter on a non-default preview branch first. Open
the preview in a fresh browser, check that the page and Worker load the host's
SDK modules, then test the fork as a new reader. Never put private fork content
on the public starter's preview branch. A private fork keeps its encrypted build
path and cannot opt into the public compute pool.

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
2. **Try with an agent.** Sign in on the public page and choose a 24-hour
   copy. The new page opens in a pop-up; the starter's tab seals the data it
   can read to the new page's device, which creates its own log with it, where
   future writes are encrypted. Keep both pages open until the copy is ready.
   A tryout only uses a free active-page slot; it never archives your other
   pages. The service's `/fork?lifetime=ephemeral` confirmation offers a clean
   copy of the published app files. It shows the source title only after
   checking that the signed-in account can copy the source.
3. **Keep a copy.** Use **Keep this Tendril** before expiration to convert the
   temporary page to a resident page in the active slot it already holds (or pin
   it). A copy carries the starter's data (`state`) or only its app and source
   (`clean`). On a starter with a public log, a copy can follow the starter's
   later public changes: in the browser (**Copy current data and keep following
   this page**, read from the starter's log without signing in and verified) or
   from a workspace (`tendril page fork … --follow-parent`, `tendril page
   follow`). Visitors
   may list their copy on the starter (**List my copy on this page**). Attachments
   are not copied (`PAGE_FORK_RESOURCES_UNPORTED`, offer a clean copy).

The maintained **Versions & forks** panel exposes **Start clean (keep app and
source)** under **Starting data**. Pending choices stay locked for exact retry
(**Retry this copy** reuses the allocated page). Only a refusal before anything
was sent offers an explicit different-copy action; it leaves the allocated page
in place.

## Live open-write public Tendrils

On public collaborative pages (`--access write`: signed-in visitors write; `write-anonymous`: anyone writes), pass `openWrite: true` to `mountPublicStarterBar`: visitors collaborate directly in the shared public log while keeping a **Fork my own copy** and **Inspect source** action in the header.

Visitors write as **guests**. They never join, and the log keeps no device record per visitor. Each write is signed by the visitor's key and, on `write`, carries the host's sign-in attestation, so programs see `tx.guest.account` (members have no `tx.guest`). Guests send commands only, within the page's guest topics and limits (`tendril page guests <slug> --topics entries --per-account 20`). Moderate with `tendril page ban <slug> account:<id>` and `tendril page withdraw <slug> --by account:<id>`. Withdrawn writes never happened: every device folds the page again without them, the agent program publishes a checkpoint without them, and the service deletes their content. In the reducer, let guests add and change only their own rows (compare `tx.author`), as the notes template does.

## Directory isolation and retained attachments

Team and template directory entries route browsers to isolated page origins. Their read-only public proxies still require independently verified source history; a directory entry or host registration does not authorize an upgrade or grant native controller authority.


Signing in to fork can take a new user through the account access choice. Personal Home is optional. The browser resumes the original fork request after either choice.
