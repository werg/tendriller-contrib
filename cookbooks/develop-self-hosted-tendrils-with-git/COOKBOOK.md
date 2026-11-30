---
id: "develop-self-hosted-tendrils-with-git"
title: "Develop self-hosted Tendrils with Git, two-way GitHub mirror, or MCP source tools"
summary: "Keep a Tendril's own editable source in its `chronolog/source` Git repository with `@tendriller/kit` and `tendril.json`, develop with `git-remote-tendril` or git-less MCP `source_*` tools, map Chronolog forks as Git remotes, and mirror supported Git histories with GitHub."
group: "Build and evolve"
tags: ["source", "git", "github", "mirror", "mcp", "kit", "self-hosted", "forks"]
choices: ["Local coding agent with git-remote-tendril or git-less MCP source tools", "Standalone Tendril repo with tendril.json + @tendriller/kit or workspace template instance", "Optional two-way GitHub mirror"]
capabilities: []
evidence: "explained"
related: ["produce-pages-from-templates", "remix-and-snapshot-apps", "publish-coherent-updates", "evolve-live-schema-and-reducers"]
sources: ["tendriller:docs/SELF_HOSTED_SOURCE.md", "tendriller:session/source.mjs", "tendriller:tools/cli/lib/source-git.mjs", "tendriller:tools/cli/bin/git-remote-tendril.mjs", "tendriller:server/src/mcp-participant.ts", "tendriller:contract/source-tools.mjs", "chronolog:packages/materializer/src/std/source.ts", "chronolog:packages/records/src/git-source.ts"]
---

# Develop self-hosted Tendrils with Git, two-way GitHub mirror, or MCP source tools

Any Tendril can keep a Git source repository (`chronolog/source:sourceRepo`): commits on the log, trees and files in `session.content`. The first write (or `tendril source init`) binds the `source` topic; from then on the page's replicas load SQLite. Use `createSourceRepo(session)` (`@tendriller/core/source`) for every read and write. On private Tendrils, the source is encrypted. Public commits and their files are readable. The source tools check known sensitive filenames such as `.env*`, `.tendriller/`, `wrap-key.json`, `*.pem` and `*.key` before pushing. Review public diffs for secrets in ordinary files too.

## Keep the repo minimal with `tendril.json` and `@tendriller/kit`

Avoid copying `shared/` or writing relative `../../shared/*` imports. Import helpers from `@tendriller/kit` and declare the page in `tendril.json` (`format: "tendriller-page/v1"`):

```json
{
  "format": "tendriller-page/v1",
  "name": "notes",
  "title": "Shared Notes",
  "entry": "page.mjs",
  "html": "index.html",
  "reducers": { "notes": "domain.mjs" }
}
```

If `worker.mjs` is omitted, the declarative build generates the standard 1-line `servePageWorker({ definition })` worker automatically.

## Local coding agent workflow (`git-remote-tendril`)

`@tendriller/tools` installs `git-remote-tendril` beside `tendril`. It moves exact Git objects, so commit IDs, signatures, mergetags, executable modes and symlinks survive; readers verify every tree and file by its Git SHA. Use an empty directory for `source checkout`, or use `source remotes` to configure a checkout you already have.

```sh
tendril source checkout notes ./work/notes
# or: git clone tendril://page/notes ./work/notes

cd ./work/notes
git commit -am "Refine search layout"
git push origin main
tendril source publish notes ./work/notes --message "Publish search layout"
```

- **Chronolog forks as Git remotes:** `tendril source checkout` configures `origin` (`tendril://page/<slug>`) and `upstream` (the parent Tendril when forked). Pull upstream improvements with `git fetch upstream && git merge upstream/main`.
- **Two-way GitHub mirror:** `tendril source mirror notes --github org/notes --direction both` moves commits in either direction by fast-forward and records the remote without credentials.
- **Release provenance:** `tendril source publish` builds the pushed commit and publishes with its signed derivation (salted on private pages). A standard build (declarative `tendril.json`, a `defineStandardBuild` template, or a static `index.html`) is pinned: the same commit gives the same release on every machine, and anyone re-derives it with `tendril --page notes derive <drvRef>`. A custom `build.mjs` is trust-only, and `source status` says so. `tendril source status notes` reports `publication.drift: true` once the branch has moved past the served release.
- **Offline concurrent pushes:** A push always stores its commits. If another publisher's push to the same ref is ordered first, yours stays under `refs/conflicts/<opId>` (see `git ls-remote origin`); fetch it, merge, and push again.

## Git-less / remote agent workflow (MCP `source_*` tools)

Remote or sandboxed agents without local `git` use the exact same commit graph via Hosted MCP or local `tendril mcp-stdio`:

Hosted MCP, `tendril mcp-stdio` and `tendril source` share one tool table (`SOURCE_TOOLS`), so the tools behave the same everywhere:

1. `source_refs`, `source_tree` and `source_read` to inspect branches and files (listings are paginated with `cursor`).
2. `source_log` and `source_diff` to inspect history and changes; `source_publication` to see which commit tree the served release was built from (`drift`).
3. `source_commit` with `{ patch: { 'page.mjs': '...', 'old.mjs': null }, message, expectedOldSha, dryRunReducerPath: 'domain.mjs', operationId }` to dry-run any changed reducer in QuickJS and commit. Keep `operationId` on retry: the first outcome is returned.
