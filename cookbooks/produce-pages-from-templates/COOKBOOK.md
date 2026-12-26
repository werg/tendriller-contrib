---
id: "produce-pages-from-templates"
title: "Produce pages in volume from templates"
summary: "Keep a per-repo template set, create thin instances in one call, add manifest-only variants, and roll template changes out to every instance."
group: "Build and evolve"
tags: ["templates", "pages", "volume", "upgrades"]
choices: ["Thin instance or copied source", "Variant or new template", "Sync every instance or one"]
capabilities: ["session-pages", "page-lifecycle"]
evidence: "explained"
sources: ["tendriller:tools/cli/lib/page-derivation.mjs", "tendriller:docs/tutorial/templates/home/dashboard.mjs", "tendriller:scripts/test/browser/home-template.test.mjs", "tendriller:tools/cli/lib/template-registry.mjs", "tendriller:tools/cli/lib/page-publish.mjs", "tendriller:docs/tutorial/shared/helpers/private-shell.mjs", "tendriller:docs/tutorial/shared/helpers/browser-os-setup.mjs", "tendriller:tools/cli/lib/page-config.mjs", "tendriller:contract/sdk-importmap.mjs", "tendriller:contract/sandbox-package.mjs", "tendriller:docs/SESSION_PAGES.md", "chronolog:docs/TEMPLATES.md", "tendriller:docs/tutorial/templates/home/tendril.json", "tendriller:docs/tutorial/templates/home/domain.mjs", "tendriller:docs/tutorial/templates/home/page.mjs", "tendriller:docs/tutorial/templates/home/first-run.mjs", "tendriller:server/src/steward.ts", "tendriller:docs/BUILD_AN_APP.md", "tendriller:tools/cli/lib/sandbox-build.mjs", "tendriller:docs/MEMBERSHIP.md"]
---

# Produce pages in volume from templates

When an agent makes the same kind of page again and again (one per session, per
customer, per incident), copying source into every page makes each one drift. Keep the
source once in **repo-scoped** `.tendriller/templates/<name>/` (highest precedence, committed
alongside your repository's code) or **workspace** `templates/<name>/` (falling back to the
**built-in** starter templates embedded in `@tendriller/kit` and the standalone SEA binary) and make pages thin
instances of it. Every connected page also chooses its own descriptive, distinct `--handle`
(`tendril page new <slug> --handle <name> --template <template>`).

For your first starter page, the thin-instance command creates and publishes the
page in one call. Open the returned `open_url` and use the owning workspace's agent
for first-time device admission.

When provisioning Home from a bundle, set both `OFFICIAL_RELEASE_CHANNEL_LOG_ID`
and `OFFICIAL_RELEASE_CHANNEL_LOG_URL` to pin subsequent updates of `template/home` to a
release log. Initial assets come from the host. Obtain the log ID independently. A partial configuration stops provisioning.

Before updating a workspace online, pin the release log independently. A new kit does not change a page’s template or authorize a reducer upgrade.

## Instance or copy

| | Thin instance (`tendril page new --template`) | Copied source (`npm run page:new`) |
| --- | --- | --- |
| `pages/<slug>/` holds | `instance.json`: template, version, digest, `templateRepo`, params | The whole source plus `origin.json` |
| Follows template changes | Yes, `tendril page sync-template` | No; edit it like any app |
| Use for | Pages produced in volume | One app you will customize |

`tendril page eject <slug>` turns an instance into copied source when one page must diverge.

After copying source in the tutorial workspace, use
`npm run deploy -- <slug> --init --access private` if the installed CLI lists
`page publish --init`. It initializes the page and publishes its configured
main build through the same owner session. Select the access setting for your
application. Inspect the prepared URL before handing it to the owner.

## Template libraries (global, personal & org)

Install verified templates from the official global catalog (`tendriller-contrib`, advertised in `/.well-known/tendriller.json`) or from an E2EE Personal or Org Home Tendril (`chronolog/source`):

```sh
tendril template sources [--repo .]
tendril template search [query] [--from global|account|org:<name>]
tendril template install <name> [--from global|account|org:<name>|tendril://<slug>] [--repo .]
tendril template update [<name>]
tendril home show
tendril template publish <name> --to account   # or --to org:<name>
```

For **Personal Home setup**, send the owner `https://tendriller.dev/home` (use the workspace service’s `/home` on other hosts). The service opens the signed-in account’s Home or guides the owner through setup. A page built from the Home template lacks the service reservation. Never use a template owner link, change the Home pointer or suggest replacement to fix a missing configuration file.

Each installed template records a `.template-source.json` lockfile so `tendril template update` never clobbers local edits unless `--force` is passed.

Updates follow the original library page ID, even after an account or organization changes its Home. Run install explicitly to select a different library. Interrupted updates retain the previous template and recover on retry.

Home's Templates tab reads manifests in batches of at most four, all pinned to
the commit selected by its tree query. Repeated tab selections share the pending
load. The list is published only after the load completes, in tree order even
when reads complete out of order; a failed load keeps its retry action.

## Manifests and variants

`template.json` declares typed params (`string`, `number`, `boolean`, `list` with `enum`),
page defaults (`name` with `{{param}}` placeholders, icon, theme color) and a `choose`
hint that tells agents when to pick it. A variant is a manifest that `extends` a base and
changes only defaults (`tendril template new triage --extends session [--repo .]`); it
builds from the base's source and resolves `extends` across repo, workspace, and built-in scopes. Use
`tendril template new code-review --from session --repo .` to scaffold a full bespoke repo
template and verify it visually at desktop and phone widths.

A repo template extending a template with presets can select an inherited preset. For example, `feature-run --preset review` applies the session review preset over the repo template.

## One build

A template's `tendril.json` declares its build, Worker options (`"worker"`),
sandbox (`"sandbox"`), publication policy (`"publication"`), standalone modules
(`"modules"`), and copied assets (`"copy"`) — no boilerplate `build.mjs`,
`publish.mjs`, or `worker.mjs` is required. Custom Worker RPC methods live in an
optional `worker-extensions.mjs` (also loaded after decrypt on encrypted
releases). Every instance builds inside its own Chronolog OS (`os/dev` +
`/pkg/tendril-build` on an ephemeral `preview: true` branch) and publishes either
a public release or a zero-esbuild two-layer encrypted release on private logs.
A legacy custom `buildPage` still publishes a public, trust-only release. When
publishing a specific source commit, the CLI runs that commit's build and
publish declaration.

With the [Wasm OS integration](https://github.com/werg/tendriller/blob/HEAD/docs/WASM_OS_INTEGRATION.md),
new Commons instances include a shell, the Oxc compiler and a Processes panel.
Try the panel at phone width and confirm that the selected PID survives a live
update. The owner must assign runnable descriptors before starting a process.
Upgrading the UI alone preserves the existing process binding.

A standalone public page with conventional entry points and no custom build
or publish script defaults to Oxc and the hosted SDK. Test the generated import
map on the destination host. To use the compatibility build, run
`tendril page build <slug> --sandbox=false`. Keep the template's declared build for instances
that depend on copied files, custom hooks or an encrypted release.

## Rolling out changes

For the official Home template, the staging and production cuts each
bind `template/home` to an exact tree and manifest hash. The service builds
and publishes the tree alongside the host candidate. Check the environment
and verified cut before applying it. Publishing a template library to Git
alone gives no channel approval. Review customized instances separately.

Inspect `tendril page sync-template <slug> --dry-run` for one instance.
Omit the slug only to review the whole workspace. Include `--std-modules`
in both review and application if the change includes pinned standard
modules. Running without `--dry-run` can rebind topics and republish the
instance. Check the current bindings first (`tendril reducers inspect`). An ejected copy needs
its own source changes. Pin the new executable code and declare its data migration
explicitly. Review the simulation against the exact captured state and confirm
that independent replay produces the intended result. No compatibility alias is
needed for a deliberately replaced command interface.

For declared key groups, sync also compares the reducer modules and bindings of
existing topics inside each group. When the agent lacks a group's key, a sealed
request carries the changes for a group administrator to apply.

Template sync works within the log's pinned runtime. The current
host semantics are `quickjs-ng@0.32.0-chronolog.4`; changing that manifest is a
semantic migration, not an ordinary import update. Use an explicitly supported
runtime migration or a reviewed new-log transfer, with matching hosts and peers.

## Evidence

Exercised on the local release host: instances created in about 3.3 to 5.4 seconds each
(publishing the page files dominates), three instances synced after a template change.
Unit tests: `tools/cli/test/templates.test.mjs`.

## Verified cross-log sharing

Templates that connect independent logs should configure explicit source exports and target observation relationships. Keep source disclosure separate from target roles. Home uses native device grants and target-approved group receive bridges; no per-page bearer secret supplies authority. Development roots from the retired Home custody format must be recreated and explicitly relinked. See [share verified information](https://github.com/werg/tendriller/blob/HEAD/docs/INFORMATION_SHARING.md).


An agent can deliver the prepared page link directly. When a new user opens it, first-run setup offers Personal Home or independent page access and returns them to the delivered page. Home loads the first-run screen from its published files. A normal Home visit loads the dashboard module into the same page. Returning to the agent’s link skips that download. An eligible owner can connect the delivered private Tendril from its own page.

When adapting the Home dashboard, keep the account deletion disclosure, typed confirmation and input focus intact during updates for the same account.

For new Home instances, the host prepares a setup shell and the owner browser creates the authority genesis. Organization setup requires explicit controller keys and threshold. Keep the template's private `homeAccess` directory in an agents-excluded access group; use owner membership for personal Home and administrator membership for organization Home. Store target bridge descriptors, never child secrets. Connecting a new target requires its administrator's approval and a separate explicit device grant before peerless admission.

For verifiable compute over pinned WASI runs, Chronolog supplies `posix/v1` [WASI process proofs](https://github.com/werg/chronolog/blob/HEAD/docs/WASI_PROCESS_PROOFS.md), verified automatically via `receipt-verifier-metered.wasm`. Their guest images and lowering are pinned; changing semantics requires a new pinned image and proof profile.


## Review invariants

New Home setup respects the account’s Paranoid default: it does not register upstream host watches when enabled. Reducer graph changes need a separately reviewed migration; file-only browser updates do not silently migrate application state.

For a template with confidential branches, publish once for each change to its files. The group rotation wraps the retained release key, preserving the selected branch revision even when the publisher is offline.


## Identify the private bundle builder

Inspect `tendriller-build.json` inside the unlocked encrypted application files. The release publisher identifies the compiler, version, protocol, and output digests. Private encrypted releases—paranoid or not—default to the pinned Wasm Oxc compiler (`tendril-build.wasm`), with native esbuild used only as a fallback when explicitly selected. Reopening the signed release does not require the viewer to repeat compilation. Keep the receipt and its private paths out of public configuration. This bundle receipt identifies the build; the page log's settlement votes authenticate a log entry, not its compiler or output.
