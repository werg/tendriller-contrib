---
id: upstream-templates-and-cross-log-updates
title: Upstream templates, agent-free upgrades, and cross-log awareness
summary: Follow a pinned home-bundle upstream with SHA-256-verified, agent-free fast-forward upgrades published on the page log, roll back from the log's own release history, review diverged updates on a preview branch, and learn of new releases through untrusted hints or direct polling.
group: "Build and evolve"
tags: ["templates", "upstream", "cross-log", "paranoid", "git", "preview-branches", "releases"]
choices: ["Fast-forward in-browser build reuse or an agent-assisted 3-way source merge reviewed on a preview branch", "Untrusted host wake-up hints or Paranoid direct client polling", "Pinned home bundle or a public Tendril page with explicitly trusted release signers"]
capabilities: ["Chronolog application session", "Self-hosted source topic"]
evidence: "explained"
related: ["boot-and-reconnect-private-pages", "run-a-peer-application"]
sources: ["tendriller:session/log-public-source.ts", "tendriller:session/upstream.ts", "tendriller:session/upstream-proof.ts", "tendriller:session/publication.ts", "tendriller:session/private-publication.ts", "tendriller:docs/tutorial/shared/helpers/upstream-upgrade.ts", "tendriller:server/src/upstream-hints.ts", "tendriller:server/src/log-service.ts", "tendriller:server/src/branch-delivery.ts", "tendriller:tools/cli/lib/cli.ts", "tendriller:contract/source-upstreams.ts", "tendriller:tools/cli/bin/git-remote-tendril.ts", "tendriller:scripts/publish-official-templates.ts", "tendriller:scripts/test/upstream-upgrades.test.ts", "tendriller:scripts/test/upstream-proof.test.ts", "tendriller:server/test/upstream-hints.public.test.ts", "tendriller:docs/PAGE_FORKS.md", "tendriller:tools/cli/lib/runtime-bundle.ts", "tendriller:session/log-public-reader.ts", "chronolog:docs/SHOWN.md"]
---

# Upstream Templates, Agent-Free Fast-Forward Upgrades & Cross-Log Awareness

A template creates an instance, and a named fork creates a separate page/log. Neither
automatically opts that page into upstream updates. A page can track an
explicit upstream, learn that it published a newer release, and
either adopt it in the browser or hand a merge to an agent. Every step that
decides what to install is verified on the device. A host hint only tells the
device to check sooner.

On builds with a pinned release channel, check `releaseChannel.stale`
before acting on `releaseChannel.active` in `tendril broadcasts`. A signed
advisory can prompt inspection. The kit entry
`shell/tendriller-kit/universal` covers the workspace tools. Check the
template's own upstream and pins separately. A matching file digest
alone cannot authorize publication to a page. Use a device with the
required rights on the destination log and verify the resulting release
there.

## What an upstream is today

A page records its upstream in `tendril.json` (`name`, `kind`, `url`, `branch`,
and the pins below, with `policy` set to `prompt`, `auto-ff` or `manual`). Two
kinds exist:

- **Home bundle (`kind: 'home-bundle'`).** The host's versioned
  `tendriller-home-bundle/v1` manifest at
  `<service>/_tendril/home-bundle/manifest.json`. This is fully supported: a Home
  with no explicit upstream tracks its host's bundle.
- **Another Tendril page (`kind: 'tendril'`).** A public page (`--access read` or
  higher) is read from its page log without signing in: the reader verifies the
  signed facts and anchor statements, reads the verified authority’s branch release register,
  and checks every file it fetches against the release's hashes. The release
  signer must be one the downstream trusts (`trustedSigners`, else
  `UPSTREAM_SIGNER_UNTRUSTED`). A branch with no release fails with
  `UPSTREAM_RELEASE_MISSING`, and a private page fails with `UPSTREAM_PRIVATE`
  (follow it through a workspace that holds it, or publish a public copy). The
  same public read serves `git clone tendril::<url>` of a page outside the
  workspace (`page_private` for a private one).

## Verification boundary

The standalone CLI has its own trust requirement. Set both
`TENDRIL_RELEASE_CHANNEL_LOG_ID` and `TENDRIL_RELEASE_CHANNEL_URL` or configure
`releaseChannel` in the workspace before running `tendril upgrade`. Even production
requires a quorum-signed platform entry. The manifest pin below applies only to page bundles.

- **Pin the release log.** Set `releaseChannel: { logId, logUrl }` on the
  Home upstream. Obtain the log ID independently and use the full HTTPS log
  endpoint. The watcher checks the manifest hash and content tree against
  `template/home` on `channel/production`. An invalid configured channel stops
  the update. A signed release still goes through local migration checks.
  When the host's manifest differs from the signed entry, only the signed entry
  counts: a page on the signed release is `up-to-date` (verified); a newer signed
  release the host does not serve yet is `blocked` with
  `blockedReason: 'release_not_served'` (the banner says it is on its way); a host
  serving this page's own build ahead of the channel leaves it `up-to-date` with
  `verified: false`, `awaitingSignedRelease: true` and the entry as `signedRelease`;
  any other manifest is `UPSTREAM_MANIFEST_HASH_MISMATCH`.
- **Pin the manifest directly.** `manifestHash` is the SHA-256 of the exact manifest bytes,
  obtained independently of the host. A claimed `bundleHash`, a service URL or an
  installed baseline is not a pin. Without a channel or `manifestHash`, inspection still works
  but returns `status: 'blocked'` with `blockedReason: 'artifact_pin_required'`,
  and nothing applies automatically.
- **Verify every file.** Each manifest file names its SHA-256. A missing manifest hash for a file is
  `UPSTREAM_MANIFEST_INVALID` and a wrong one `UPSTREAM_FILE_HASH_MISMATCH`;
  both stop the upgrade before anything is published. The manifest is capped at
  1 MiB.
- **Never go backwards.** A manifest older than the recorded `baseReleaseRev` is
  `UPSTREAM_DOWNGRADE_REFUSED`.
- **Files only.** A home-bundle lists files. A fast-forward replaces released
  files and never migrates topics: the page binds its programs on its own log.
  Change a reducer through the reviewed migration in
  [evolve live schemas and reducers](../evolve-live-schema-and-reducers/COOKBOOK.md).

`inspectUpstream` reports one of `none`, `up-to-date`, `fast-forward`, `diverged`
(local source commits exist) or `blocked`.
Only `fast-forward` offers the in-browser upgrade.

## 1. Track an upstream

A page that builds on another public page's source lists it in `tendril.json`:

```sh
tendril source upstreams my-app add https://template.example/
```

See [Building on other pages](https://github.com/werg/tendriller/blob/HEAD/docs/SELF_HOSTED_SOURCE.md#building-on-other-pages).
Its newer versions are source to merge (`diverged`), never a fast-forward.

A page that takes an upstream's built release, such as a Home, names it in its
published configuration, which a page made from a template or a release fork has already:

```json
{
  "params": {
    "upstream": {
      "name": "Home",
      "kind": "home-bundle",
      "url": "https://tendriller.example/_tendril/home-bundle/manifest.json",
      "branch": "main",
      "policy": "prompt"
    }
  }
}
```

A page upstream also takes `logId` to pin its log (otherwise it is read from the
page's address). An older `tendril.json` may hold this object in `upstream`. It
still counts, and the page's first source update turns it into a list.

## 2. Mount the in-browser upgrade banner

```js
import { mountUpstreamUpdateBanner } from '@tendriller/kit/helpers/upstream-upgrade';

const banner = mountUpstreamUpdateBanner(bannerSlot, {
  session,
  configuration,
  pageBaseUrl: location.href,
  slug: 'my-app',
  paranoid: Boolean(admissionState?.paranoid),
  // ask: true (default) opens the page chat with the update attached as the message's context
  // ({ label, data: { versionLabel, command, previewBranch } }); false hides the button;
  // a function ({ label, data, cliCmd, versionLabel }) => … routes it through your own channel.
});
```

- **Fast-forward.** **Update page** downloads each file, checks its SHA-256, keeps
  the instance's `configuration.json` and records the new baseline in
  `params.upstream`, then publishes.
  - A public page uploads the files the host does not hold yet to
    `_tendril/log/assets` (it lists hashes it has and receives the missing ones,
    at most 5 MiB per request), then states the release with `publishRelease`.
    That needs the `bind` capability and fails with
    `UPSTREAM_PUBLICATION_REJECTED` otherwise. The host serves the release once
    the log settles it. A release published this way carries no provenance claim.
  - A private page seals the files as its key group's private content
    (`privatePub.publish`); only group members read that release record.
- **Diverged.** **Ask agent to prepare update** opens the page chat about the update
  (or copying a plain request to the maintainer) and hands off to a 3-way source merge.
- **Manual pin.** Under developer settings the owner can paste the manifest's
  SHA-256, obtained independently, to verify and apply an unpinned upstream.

## 3. Roll back safely

Before it publishes, an upgrade captures the branch's current release and arms a
local watchdog (`tendril:upgrade-watchdog:<appId>`, 45-second lifetime). The page
marks itself healthy once it mounts without boot errors (the banner does this).
If the upgraded page hits a startup error inside that window,
`mountBootRollbackPrompt` offers a one-click revert to the captured release.

`mountRollbackControl` lists rollback targets from the log itself, newest first:

- a public branch's earlier releases, as the device folded the log's release
  register (`branches.history`; each change of the register is a revision, and a
  withdrawal is not one);
- a private page's earlier private releases, from the settled history of its
  group's encrypted releases topic (`privatePub.history`);
- the locally retained watchdog baseline.

A rollback is append-only. It states the earlier release's `treeRoot`, `entry` and
files again with `publishRelease` (a private page reopens and republishes it
through `privatePub.publish`); it never rewrites log history. A public rollback
works only while the host still holds that release's files: otherwise it fails
with `UPSTREAM_ROLLBACK_FILES_MISSING`, and the release must be published again
from its source.

## 4. Review a diverged update on a preview branch

Merge the template's newer source, then publish it to the `upgrade-upstream` branch for review:

```sh
tendril source upstreams my-app update --check    # only asks for newer versions
tendril source upstreams my-app update            # merges into the page's source; publishes nothing
tendril source publish my-app --ref main --branch upgrade-upstream
```

The commit pins the new version in `tendril.json`, so the page does not offer it again.
On a conflict the page's branch stays as it was, and the merge waits on the branch the
command names: resolve it there and push it on.

A private template cannot be listed. A page that holds a copy of one takes its newer
source with plain Git:

```sh
git clone tendril://my-app my-app && cd my-app
git remote add template tendril::https://<template address>
git fetch template
git switch -c upgrade-upstream
git merge template/main                         # resolve conflicts here
git push -o publish origin upgrade-upstream     # publishes P~upgrade-upstream/ for review
```

A private template must be a page the workspace holds. A private page's preview opens at `#~upgrade-upstream/`.
A home bundle is a list of files and not a Git repository: apply its changed
files on the preview branch instead. The banner's **Developer instructions**
name `tendril source upstreams <slug> update`, or `tendril source checkout <slug>` for a
Home.

Anyone who may read a branch may review it: the host's branch delivery applies the
page's `branch_policy` and routes (`tendril source branch access`), the same rule
as every other branch.

On an `upgrade-*` branch the page mounts a sticky preview bar with the offline
source diff:

- **Approve and land on `main`** restates the preview's release on `main`
  (a public page first checks that the host still holds its files), arms the rollback watchdog against
  the previous `main` release and advances the source `main` ref. The preview ref
  stays as a recovery point, and a partial source failure is reported rather than
  hidden.
- **Discard preview** withdraws the branch's release (`unpublishRelease`, or
  `privatePub.unpublish` for a private page) and deletes the preview source ref.

To check a merged branch before sharing it, push it without `-o publish` and run
`tendril source check <slug> --ref upgrade-upstream`, which builds the committed
source. Publish it with `tendril source publish <slug> --ref upgrade-upstream
--branch upgrade-upstream`, then `tendril page verify-build <slug> --branch
upgrade-upstream` checks the release against a rebuild. A signed build from a
public cache still needs the page publisher's approval. Rebuild locally if a
claim is disputed or the page requires an independent audit.

## 5. Learn of updates without trusting the host

`createUpstreamWatcher` (`@tendriller/core/upstream`) follows the page's upstream
release head in one of two modes: `hint-driven` or `poll`. A hint never supplies
accepted truth. It only wakes a verified check, and a check's result replaces the
last one only when its revision does not go back. A direct peer delivery can
supply the signed fact and its content before publication. Keep the release
verification step even when all referenced bytes are already local.

```js
import { createUpstreamWatcher } from '@tendriller/core/upstream';

const watcher = createUpstreamWatcher(session, {
  upstream,
  configuration,
  pageBaseUrl,
  paranoid,
  onState: state => render(state), // phase: 'checking' | 'current' | 'update-available'
});
// watcher.checkNow(), watcher.notifyHint(hint), watcher.stop()
```

Each check calls `inspectUpstream`, which verifies the release cryptographically
and never trusts a hint payload:

- **Not paranoid:** `hint-driven`. The watcher registers a host watch
  (`POST _tendril/upstream/watch`, owner or a managing agent, at most 8 per page)
  and reads `GET _tendril/upstream/hints` once on attach. The host resolves a hint
  only for a same-host upstream (its own home-bundle manifest, or a public
  page on the same host); other upstreams produce none, so rely on a check at
  open or the poll. A hint carries `latestRev`, `commitSha`, `treeRoot`,
  `bundleHash` and `version`. The host caches the latest hint per watch (Home's
  overview reads it too) and no longer pushes hints to open pages, so a page
  learns of one when it reads `hints` on attach or at its next check. Hints are
  wake-ups only.
- **Paranoid:** `poll` (every 5 minutes by default, `pollIntervalMs`). The host
  rejects watches (`403 paranoid_mode_no_host_watches`), `hints` answers
  `paranoid: true` with nothing, and the client checks the upstream directly.

Maintainers publish the official templates with
`scripts/publish-official-templates.ts`, which writes a pinned
`official-templates.json` (URL, 64-hex `logId`, branch, version, commit).

## Recovery and review

Failed update checks stay visible with **Check again**; they never imply that the
page is current. Unverified publisher information keeps the current page usable.
Manual digest entry is under developer settings and still requires an
independent trusted source. Preview copy explains that edits use the real shared
data before the person chooses to use that version. Developer commands remain
available in details.

Verify these failure paths before shipping an upgrade flow: a tampered file, a
manifest that does not match its pin, an older manifest, an upgrade from a
device without `bind`, a rollback after the host evicted the old files, a boot
failure inside the watchdog window, and a paranoid page that must never contact
the hint routes.
