---
id: "produce-pages-from-templates"
title: "Produce pages in volume from templates"
summary: "Keep a per-repo template set, create thin instances in one call, add manifest-only variants, and roll template changes out to every instance."
group: "Keep work dependable"
tags: ["templates", "pages", "volume", "upgrades"]
choices: ["Thin instance or copied source", "Variant or new template", "Sync every instance or one"]
capabilities: ["session-pages", "page-lifecycle"]
evidence: "exercised"
related: ["run-a-session-companion-page"]
sources: ["tendriller:tools/cli/lib/templates.mjs", "tendriller:docs/tutorial/shared/page-build.mjs", "tendriller:docs/SESSION_PAGES.md", "chronolog:docs/TEMPLATES.md"]
---

# Produce pages in volume from templates

When an agent makes the same kind of page again and again (one per session, per
customer, per incident), copying source into every page makes each one drift. Keep the
source once in `templates/<name>/` and make pages thin instances of it.

## Instance or copy

| | Thin instance (`tendril page new --template`) | Copied source (`npm run page:new`) |
| --- | --- | --- |
| `pages/<slug>/` holds | `instance.json`: template, version, digest, params | The whole source plus `origin.json` |
| Follows template changes | Yes, `tendril page sync-template` | No; edit it like any app |
| Use for | Pages produced in volume | One app you will customize |

`tendril page eject <slug>` turns an instance into copied source when one page must diverge.

## Manifests and variants

`template.json` declares typed params (`string`, `number`, `boolean`, `list` with `enum`),
page defaults (`name` with `{{param}}` placeholders, icon, theme color) and a `choose`
hint that tells agents when to pick it. A variant is a manifest that `extends` a base and
changes only defaults (`tendril template new triage --extends session-review`); it builds
from the base's source.

## One build

A template's `build.mjs` declares its build rather than coding it:
`export const pageBuild = defineStandardBuild({ label, configuration?, modules?, copy? })`
(kit `page-build.mjs`; `modules` lists folders of standalone hot-swappable modules such as
`facets`). Every instance then builds with Tendriller's one pinned page build: `tendril page
build` writes the same bytes `tendril source publish` derives, and anyone can re-derive a
release from the published source. Standard bundled builds are required for encrypted
publication and restricted publication groups. A custom `buildPage` publishes a public,
trust-only release. When publishing a specific source commit, the CLI runs that commit's
build and publish scripts.

## Rolling out changes

`tendril page sync-template --dry-run` lists instances whose template digest changed;
without `--dry-run` it rebuilds and republishes them and, through the running agent
program, upgrades unsealed `$reducers` imports whose CAS hash changed after a dry run
(skipping topics and pinned imports locked by `$seals` and reporting them in
`blockedBySeals`; pass `--std-modules` to also diff and upgrade pinned `chronolog/*`
standard modules). Keep reducer changes compatible with rows earlier versions wrote: add
tables, columns and actions, never reinterpret stored data.

An ordinary reducer seal blocks edits to the whole ambient import map. A sealed
`closedImports: true` binding or recognized builtin-only standard module allows unrelated
import edits. Template sync works within the log's pinned runtime. Moving from the legacy
`quickjs-ng@0.32.0` identifier to `quickjs-ng@0.32.0-chronolog.1` requires migrating trusted
state into a new log and updating hosts and peers together.

## Evidence

Exercised on the local release host: instances created in about 3.3 to 5.4 seconds each
(publishing the page files dominates), three instances synced after a template change.
Unit tests: `tools/cli/test/templates.test.mjs`.
