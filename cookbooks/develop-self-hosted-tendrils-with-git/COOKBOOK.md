---
id: "develop-self-hosted-tendrils-with-git"
title: "Develop self-hosted Tendrils with Git, two-way GitHub mirror, or MCP source tools"
summary: "Keep a Tendril's own editable source inside its `chronolog/source` topic with `@tendriller/kit` and `tendril.json`, develop with `git-remote-tendril` or git-less MCP `source_*` tools, map Chronolog forks as Git remotes, and mirror supported Git histories with GitHub."
group: "Build and evolve"
tags: ["source", "git", "github", "mirror", "mcp", "kit", "self-hosted", "forks"]
choices: ["Local coding agent with git-remote-tendril or git-less MCP source tools", "Standalone Tendril repo with tendril.json + @tendriller/kit or workspace template instance", "Optional two-way GitHub mirror"]
capabilities: []
evidence: "explained"
related: ["produce-pages-from-templates", "remix-and-snapshot-apps", "publish-coherent-updates", "evolve-live-schema-and-reducers"]
sources: ["tendriller:docs/SELF_HOSTED_SOURCE.md", "tendriller:session/source.mjs", "tendriller:tools/cli/lib/source-git.mjs", "tendriller:tools/cli/bin/git-remote-tendril.mjs", "tendriller:server/src/mcp-participant.ts", "chronolog:packages/materializer/src/std/source.ts", "chronolog:packages/records/src/git-source.ts"]
---

# Develop self-hosted Tendrils with Git, two-way GitHub mirror, or MCP source tools

Every Tendril created with `createPageGenesis` binds the built-in `source` topic (`chronolog/source:sourceRepo`) by default. On private Tendrils, the source topic is encrypted. Public commits and their files are readable. The source tools check known sensitive filenames such as `.env*`, `.tendriller/`, `wrap-key.json`, `*.pem` and `*.key` before pushing. Review public diffs for secrets in ordinary files too.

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

`@tendriller/tools` installs `git-remote-tendril` beside `tendril`. Each updated ref carries its commits and a fast-forward guard in one Chronolog operation. The tested round trip preserves Git SHA-1 hashes, merge parents, executable modes and symlinks. Use an empty directory for `source checkout`, or use `source remotes` to configure a checkout you already have.

```sh
tendril source checkout notes ./work/notes
# or: git clone tendril://page/notes ./work/notes

cd ./work/notes
git commit -am "Refine search layout"
git push origin main
tendril source publish notes ./work/notes --message "Publish search layout"
```

- **Chronolog forks as Git remotes:** `tendril source checkout` configures `origin` (`tendril://page/<slug>`) and `upstream` (the parent Tendril when forked). Pull upstream improvements with `git fetch upstream && git merge upstream/main`.
- **Two-way GitHub mirror:** `tendril source mirror notes --github org/notes --direction both` moves supported commits in either direction by fast-forward. A commit whose reconstructed hash differs stops the import.
- **Offline concurrent pushes:** If two offline publishers push to the same ref, the earlier canonical push wins and the later push rejects atomically with `non_fast_forward`. Run `git pull --rebase` (or `git merge`) and push again.

## Git-less / remote agent workflow (MCP `source_*` tools)

Remote or sandboxed agents without local `git` use the exact same commit graph via Hosted MCP or local `tendril mcp-stdio`:

1. `source_tree` and `source_read` to inspect files and current `published` provenance.
2. `source_diff` and `source_log` to inspect unpublished drift.
3. `source_commit` with `{ patch: { 'page.mjs': '...', 'old.mjs': null }, message, dryRunReducerPath: 'domain.mjs', operationId }` to dry-run any changed reducer in QuickJS and commit atomically with bit-identical Git SHA-1 fidelity.
