---
id: "develop-self-hosted-tendrils-with-git"
title: "Develop self-hosted Tendrils with Git, two-way GitHub mirror, or MCP source tools"
summary: "Keep a Tendril's own editable source in its `chronolog/source` Git repository with `@tendriller/kit` and `tendril.json`, develop with `git-remote-tendril` or git-less MCP `source_*` tools, map Chronolog forks as Git remotes, and mirror supported Git histories with GitHub."
group: "Build and evolve"
tags: ["source", "git", "github", "mirror", "mcp", "kit", "self-hosted", "forks"]
choices: ["Local coding agent with git-remote-tendril or git-less MCP source tools", "Standalone Tendril repo with tendril.json + @tendriller/kit or workspace template instance", "Optional two-way GitHub mirror"]
capabilities: []
evidence: "explained"
related: ["produce-pages-from-templates", "remix-and-snapshot-apps", "evolve-live-schema-and-reducers"]
sources: ["tendriller:docs/PROTECTED_MERGES.md", "tendriller:session/log-public-source.mjs", "tendriller:docs/SELF_HOSTED_SOURCE.md", "tendriller:contract/source.mjs", "tendriller:tools/cli/lib/source-git.mjs", "tendriller:tools/cli/bin/git-remote-tendril.mjs", "tendriller:server/src/mcp-participant.ts", "tendriller:contract/source-tools.mjs", "chronolog:packages/materializer/src/std/programs/source.mjs", "chronolog:packages/records/src/git-source.ts", "chronolog:packages/materializer/src/wasi-chronolog-fs.ts", "tendriller:docs/WASM_OS_INTEGRATION.md", "tendriller:tools/cli/lib/sandbox-build.mjs", "tendriller:session/log-public-reader.mjs"]
---

# Develop self-hosted Tendrils with Git, two-way GitHub mirror, or MCP source tools

Any Tendril can keep a Git source repository (`chronolog/source:sourceRepo`): commits on the log, trees and files in `session.content`. The first write (or `tendril source init`) binds the `source` topic; from then on the page's replicas load SQLite. Use `createSourceRepo(session)` (`@tendriller/core/source`) for every read and write. On private Tendrils, the source is encrypted. Public commits and their files are readable. The source tools check known sensitive filenames such as `.env*`, `.tendriller/`, `wrap-key.json`, `*.pem` and `*.key` before pushing. Review public diffs for secrets in ordinary files too.

For a protected main branch, push a separate branch first. For example, on a
Home page named `work`, an administrator can give the administration interface
its own repository alongside the page's ordinary `source` repository.

```sh
tendril source init work --repo repo.admin
git remote add review tendril://work/repo.admin
git push review HEAD:refs/heads/proposal
```

Check that the installed Home panel and the bound source program both
support offline recovery enrollment. Older installations can lack this
workflow. Before sealing a repository, verify recovery on a disposable
repository using the same versions.

Enroll the approval server, owner device and a separate offline recovery
public key in Home → Repositories before opening the repository to writers.
Keep the offline private key away from the workspace. To rotate keys, use
**Recover or rotate keys** on an admitted administrator device and verify
the request on the offline signer. Select the proposal, inspect its changes
and confirm the fast-forward with a passkey. Direct pushes and force pushes
to a protected main fail. A different repository, a changed proposal or a
changed target needs a new review. The log still controls page publication
separately. Repositories in one domain share its membership.

On an unprotected branch, `git push -o propose origin main` additionally
writes `refs/proposals/main`. That option advances the branch before creating
the proposal ref, so use a separate branch for pre-merge review.
On an unprotected release log, `git push -o stage=staging origin main` reads the committed
`.chronolog/release.json` (`chronolog-release-manifest/v1` with an array of
`entries`). Production requires approvals. Keep page publication separate.
The Git helper rejects `-o ci` when it has no runner.

For a generated service release, use the reviewed manifest bytes and the original source commit. The resulting candidate is a separate artifact. Committing it back to the source would change the commit it names.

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

If `worker.mjs` is omitted, the declarative build uses `tendril.json`'s `"worker"` configuration (and optional `worker-extensions.mjs`) to run `servePageWorker` automatically — including post-decrypt extension loading on encrypted releases. On both public and private pages, the page's Chronolog OS mounts `source` read-write at `/src` (decrypting and convergently sealing private source blobs automatically on private domains) and builds in-log via `/pkg/tendril-build`.

## Local coding agent workflow (`git-remote-tendril` & `tendril git`)

`@tendriller/tools` installs `git-remote-tendril` beside `tendril` (and `tendril git <args...>` prepends it to `PATH` automatically). The standalone Node SEA binary (`tendril-<os>-<arch>`) also bundles `git-remote-tendril` as a multi-call entrypoint (`ln -s tendril git-remote-tendril`, or via `tendril git <args...>`). It speaks `gitremote-helpers(7)` (`fetch`, `push`, and `option` for `dry-run`, `cas`, `cloning`, `progress`, `verbosity`, and `push-option`), moving exact Git objects incrementally so commit IDs, annotated tags, signatures, mergetags, executable modes and symlinks survive; readers verify every tree and file by its Git SHA. Use an empty directory for `source checkout`, or use `source remotes` to configure a checkout you already have.

```sh
git clone tendril://notes ./work/notes         # or: tendril source checkout notes ./work/notes
# A public page (--access read or higher) also clones read-only without signing in: the helper
# reads its page log as a visitor, verifying receipts after an eligible owner/admin checkpoint:
# git clone tendril::https://abc.pages.tendriller.dev/ ./public-copy

cd ./work/notes
git commit -am "Refine search layout"
# Only for unprotected main and an authorized publication.
# For protected main push HEAD:refs/heads/proposal and request Home review.
git push --dry-run origin main
git push -o publish origin main                # push and publish in one step
# Or publish a verified commit explicitly (default branch or named Published Branch View):
tendril source publish notes --ref supervisor --branch supervisor --publication public --message "Publish supervisor view"
```

- **Chronolog forks as Git remotes:** `tendril source checkout` configures `origin` (`tendril://<slug>`) and `upstream` (the parent Tendril's real URL with `remote.upstream.vcs = tendril`) plus `tendril.workspace` so clones work outside the workspace directory. Pull upstream improvements with `git fetch upstream && git merge upstream/main`.
- **Published Branch Views (`P~<branch>/`) & Prepare-and-Invite by email:** Publish different Git branches over the **same** Chronolog state with `tendril source publish notes --ref supervisor --branch supervisor --publication public`. For `git push -o publish origin supervisor`, declare `publication: 'public'` in the build. Issue an email-bound auto-admitting invite routed on the page log (`tendril page invite notes --email boss@acme.com --role writer --branch supervisor [--restricted --hidden]`, which routes the invite and restricts the branch in one authority fact) and optionally lock the branch before the invitee signs up (`tendril source branch-policy notes supervisor --read restricted --read-links invite:<inviteId> --hidden`). Branch read rules (`branch_policy`) and participant routes (`route`: `account:<id>`, `pk:<device key, 3,904 hex>` (the whole key, unlike a key group's `pk:<fingerprint>`), `invite:<inviteId>`, `link:<linkId>`, `default`) are page log authority facts that only an administrator sets; whoever holds the log's `bind` capability publishes every branch, and the host serves each branch by its read rule. Open any branch explicitly at `P~<branch>/` or let root `P` route each participant automatically.
- **Branches for an org team:** `tendril source branch-policy notes eng --read restricted --read-groups github-team:acme/eng --hidden` serves `eng` only to members whose host attestation names the group. Nobody can claim a group: the host attests the verified groups the page names, and when someone joins or leaves, an online administrator (browser or `tendril agent run`) submits the refreshed attestation automatically. A departure waits for that refresh (seconds after a GitHub webhook, up to the 30-minute org sync otherwise), so keep data that must be hidden at once in a key group, not only behind a branch.
- **Two-way GitHub mirror:** `tendril source mirror notes --github org/notes --direction both [--all]` moves commits in either direction by fast-forward (refusing divergence with `non_fast_forward`) and records the remote without credentials.
- **Release provenance:** `tendril source publish` builds the verified Git commit (refusing dirty directories unless `--from-dir` is passed) and publishes it. On the page log a release does not name a derivation yet, so `source status` reports `publication.reason: 'no_derivation'` and no drift, and the CLI has no `tendril derive` or `tendril builders`; the provenance below returns with derivations on the log. Elsewhere it publishes with its signed derivation (salted on private pages). A standard build (declarative `tendril.json` or a static `index.html`) is pinned: the same commit gives the same release on every machine, and anyone re-derives it from the derivation reference. A custom `build.mjs` is trust-only, and `source status` says so. `tendril source status notes` reports `publication.drift: true` once the branch has moved past the served release.
- **Who may push, and how much:** A push needs the page log's `writer` capability (writers, key couriers, admins and owners); only the first push, which binds the `source` topic, needs `bind` (owners and admins). Forcing the default branch needs `administrator`, and publishing a branch needs `bind`. One write stores at most 64 commits or tags, a bound that keeps it inside a page-log write's fuel, so `git push` sends longer histories in chunks of 64 and only the last chunk moves the ref.
- **Offline concurrent pushes:** A push always stores its commits. If another writer's push to the same ref is ordered first, yours stays under `refs/conflicts/<branch>/<opId>` (auto-fetched into `origin/conflicts/*`); fetch it, merge, and push again. `--force-with-lease` never moves a ref past a stale lease: like a losing concurrent push, such a push keeps its commits under `refs/conflicts/<branch>/<opId>` (a lease that held when pushed can be broken by an earlier push that arrives later).

## Review an exact public build before sharing it

With the matching [Wasm OS and Tendriller updates](https://github.com/werg/tendriller/pull/197), a conventional public `page.mjs` entry and standard Worker build with Oxc Wasm and the SDK served by the page host. Keep your review tied to an immutable commit.

1. On local MCP, call `page_build` with the page and the source ref. Keep its `commitSha` and `treeRoot`.
2. Review that commit. To share it with collaborators, pass both pins and a non-default branch to `page_preview`. The publisher checks the output tree before signing. If it changes, review the new build.
3. For a build created inside the shared OS, run `chronolog preview /mnt/app --branch review`. Inspect the file list and hashes with `page_os_preview` or the Commons review panel. Pass the reviewed tree root back to that tool or confirm publication in Commons. The shell only stages the request.

Keep private pages on the encrypted publication path. A separate branch of a public page shares the log and may expose its assets publicly.

## Edit page source directly inside Chronolog OS (`/src`)

On pages running Chronolog OS (such as Desktop), `wasi-chronolog-fs` mounts the `source` repository live at `/src` alongside `/mnt`, `/db`, `/www`, `/proc`, and `/sys`. People and agents can search (`/pkg/rg`), edit, and inspect the page's own source in the shell, File Explorer (`/src` mount), or Live Preview (`/src` mode), committing changes atomically back into `chronolog/source` (no-op commits with unchanged trees are skipped). Multi-file pushes via `tendril source push` or `createSourceRepo(session).commit({ files })` preload unchanged base subtrees and upload new blobs/trees with bounded concurrency so full Desktop UI updates sync in seconds.

## Git-less / remote agent workflow (MCP `source_*` tools)

Remote or sandboxed agents without local `git` use the exact same commit graph via `tendril source export|push|publish` (also bundled in the standalone SEA binary) or local `tendril mcp-stdio`:

`tendril mcp-stdio`, `tendril source` and hosted MCP share one tool table (`SOURCE_TOOLS`), so the tools behave the same everywhere. Every new page log has a `source` topic, bound on the first push by a device that may bind (an administrator or a manage-granted agent); a page log created before it has none (`source_unavailable`). Once the topic is bound, hosted MCP pushes wherever its account is a writer of the page (`writer_required` otherwise); until then the connection also needs `bind`:

1. `source_refs`, `source_branches`, `source_tree` and `source_read` to inspect branches, published branch policies/routes, and files (listings are paginated with `cursor`); `source_branch_policy` and `source_route` change a branch's policy and who lands on it.
2. `source_log` and `source_diff` to inspect history and changes; `source_publication` (with optional `branch`) to see which commit tree a branch's served release was built from (`drift`).
3. `source_commit` with `{ patch: { 'page.mjs': '...', 'old.mjs': null }, message, expectedOldSha, dryRunReducerPath: 'domain.mjs', operationId }` to dry-run any changed reducer in QuickJS and commit; `source_delete_ref` and `source_default_branch` to manage refs and the default branch. Keep `operationId` on retry: the first outcome is returned. The page log signs it into the write as its command id (letters, digits and `_.:#-`, at most 96 characters, which leaves room for a push's chunk suffixes), so a retry is one request even when it is signed again later or from another device of the author, and a retried push or ref deletion changes nothing.

An encrypted branch keeps its selected release revision through a group rotation. Publish a new commit when the application changes. Rotation alone does not require another Git push.
