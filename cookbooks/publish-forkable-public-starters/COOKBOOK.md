---
id: "publish-forkable-public-starters"
title: "Publish ready-to-go public Chronologs with real ephemeral Try-Before-You-Fork"
summary: "Host read-only public Tendrils carrying their own `source` topic and seed state so any visitor can try locally, launch a private 24-hour agent-ready ephemeral fork, or fork permanently into their own account."
group: "Keep work dependable"
tags: ["public", "starter", "fork", "ephemeral", "try", "self-hosted", "templates"]
choices: ["Instant browser-local tryout before sign-in vs real 24h private ephemeral fork", "Clean start, start with sample data, or follow upstream updates", "Read-only public starter vs live open-write public Tendril with Fork"]
capabilities: []
evidence: "explained"
related: ["develop-self-hosted-tendrils-with-git", "remix-and-snapshot-apps", "choose-page-governance", "produce-pages-from-templates"]
sources: ["tendriller:docs/SELF_HOSTED_SOURCE.md", "tendriller:docs/PAGE_BRANCHES.md", "tendriller:docs/tutorial/shared/ui/public-starter-bar.mjs", "tendriller:server/src/page-branches.ts", "tendriller:server/src/owner-pages.ts", "tendriller:server/src/router.ts"]
---

# Publish ready-to-go public Chronologs with real ephemeral Try-Before-You-Fork

Instead of distributing starter apps only as static GitHub repos, host each starter as a live read-only public Chronolog (`--authority open`, `openRead: true`, `openWrite: false`) with its `source` topic populated and an admin checkpoint sealed.

## Mount the starter & ephemeral bar

Import `mountPublicStarterBar` from `@tendriller/kit/starter-bar`:

```js
import { mountPublicStarterBar } from '@tendriller/kit/starter-bar';

mountPublicStarterBar({
  session,
  configuration,
  openRead: true,
  openWrite: false,
  onStartLocalSandbox: () => startInMemoryForkOverlay(),
  hasLocalSandboxEdits: () => localEditCount > 0,
});
```

## How the three visitor flows work

1. **Anonymous quick tryout (zero host allocation):** Clicking **Try locally** runs an isolated local fork inside the visitor's browser tab so bots cannot spin up host pages, while **Inspect source** opens the live `source` tree in-browser.
2. **Real 24-hour ephemeral hosted fork (`?ephemeral=1`):** Clicking **Try with agent (24h)** routes through `GET /fork?from=<pageId>&ephemeral=1` (1-hop sign-in return if signed out) or `POST /dashboard/t/:id/fork` with `{ ephemeral: true }`. This allocates a real private, encrypted Tendril under the visitor's own account with a 24h TTL (`ephemeralExpiresAt`), so the visitor can immediately connect Claude Code, Codex, or Hosted MCP without sharing state with strangers.
3. **Keep in place or fork permanently:** Inside an ephemeral fork, the bar displays the remaining countdown and a **Keep this Tendril** button (`POST _tendril/page/keep` or `POST /dashboard/t/:id/keep`), which promotes the page in place to a permanent resident Tendril with zero data migration. Permanent forks choose **Start with sample data**, **Clean start** (`topics: ['source']`), or **Follow upstream updates** (`mode: 'open'`).

## Live open-write public Tendrils

On public collaborative pages (`openWrite: true`), pass `openWrite: true` to `mountPublicStarterBar`: visitors collaborate directly in the shared public Chronolog while keeping a **Fork my own copy** and **Inspect source** action in the header.
