---
id: "run-a-session-companion-page"
title: "Run a companion page for an agentic session"
summary: "Decide when a long agent session gets its own page, pick a session template, keep it current from the CLI or helpers, and archive it with ref-counted daemon shutdown when the session ends."
group: "Guide and coordinate work"
tags: ["agents", "sessions", "templates", "progress"]
choices: ["No page, a session page, or a variant", "CLI updates or createCompanion in code", "Archive at session end or keep (pin)", "Standing daemon or ref-counted --on-demand client"]
capabilities: ["session-pages", "page-lifecycle"]
evidence: "exercised"
related: ["show-agent-progress", "steer-an-agent-session-remotely", "produce-pages-from-templates", "monitor-a-run-from-the-session-page"]
sources: ["tendriller:docs/PROJECT_HUB.md", "tendriller:docs/SESSION_PAGES.md", "tendriller:tools/cli/lib/hub.mjs", "tendriller:tools/cli/lib/companion.mjs", "tendriller:tools/cli/lib/session-leases.mjs", "tendriller:docs/tutorial/templates/project-hub/template.json", "tendriller:docs/tutorial/templates/session/template.json", "tendriller:docs/tutorial/shared/helpers/project-hub.mjs", "tendriller:docs/tutorial/shared/helpers/session-companion.mjs"]
---

# Run a Project Command Center or session companion page

For coding repositories, the primary recommended pattern is **one central Project Command Center (`project-hub`) per project or multi-repo codebase** (`tendril hub init` / `tendril hub join`), where every running agent across Claude Code, Codex, Antigravity, and multiple machines connects under its own `@handle`, shares one FTS5 SQLite database, communicates over named Markdown channels (`#main`, `#session-*`, `#review-*`, collapsed `#agents`) with selective `@handle` wakeups, syncs Git worktrees (flagging orphans), links rendered Markdown plans, publishes custom visualizations, and runs human-authorized host actions (`tendril hub runner`). Standalone per-session companion pages (`tendril session start`) remain available for isolated tasks.

Both **automatic/hooked** and **user-triggered on-request** workflows are supported on equal footing: teams can commit portable fail-open hooks or skip hooks entirely and join only when asked via `tendril hub join --handle <distinct-handle>` (or `tendril session start --handle <distinct-handle>`).

The starter includes `project-hub`. To launch a session from the Hub, start
`tendril hub runner` on the machine with the checkout and select it in the launch form.
Follow the request through **Overview → Launch requests**. **Session connected** means
the launched harness checked in with `tendril hub join`.

Open the `open_url` from `tendril hub init` and sign in as the workspace owner. Running
the command again in the same project reopens the existing Hub. In the Hub's
**Active coding agents** list, open the joined session's chat to verify the connection.

To install an executable Repo Tool, run `tendril hub tool sync` with a page publisher.
For Copy Editor, choose the checkout runner before applying a batch. If the original
copy has changed, refresh the preview and review the current text.

When composing a custom Hub view, use `hubView` for plan previews, the latest 100
activity events, and up to 50 archived sessions; fetch full plans and more history
through their dedicated queries. Each `hubView` or `hubHistory` result includes
complete ML-DSA-65 public keys once in its `identities` array. Resolve `authorRef`,
`publicKeyRef`, `requestedByRef`, and `decidedByRef` with
`resolveHubIdentity(snapshot, ref)` from `@tendriller/kit/helpers/project-hub`.
Keep each reference with its own snapshot or history page; compare the resolved
full keys across results.

Activity summaries also expose `authorFingerprint`, a SHA-256 digest of the
complete authenticated key, for display and correlation. The complete author
remains available through `authorRef`; signed events, verified agent aliases and
authorization checks retain the full key.

## Decide whether the session gets a page

| Situation | Page? |
| --- | --- |
| A one-off question or a single quick edit | No (and zero daemon started). Answer in the conversation. |
| Real implementation work starts (several steps, minutes or longer) | Yes, once, at the start. |
| The person asks for one | Yes, whatever the size. |
| The session resumes after a restart | Reuse it: `tendril session start` resumes the page recorded for the session id. |

Give the person the URL as soon as it exists. Creation is one call (create, genesis,
build, publish, plus auto-starting the shared `--on-demand` client if needed); on the
local release host it took about 3.3 to 5.4 seconds, most of it publishing the page's files.

## Choose the template & a distinct agent handle

Every connected page requires its own descriptive, distinct `--handle` (generic placeholders
like `personal-agent` or `agent` are rejected with `409 agent_handle_required`). One shared
`tendril agent run` serves every page under its per-page handle.

`tendril session templates` lists **repo-scoped** templates in `.tendriller/templates/` first
(`scope: "repo"`), followed by workspace templates in `templates/`, with their `choose` hints.
Before wiring hooks into a new repo, run a short **grill-me** pass to design 2–3 bespoke repo
templates (`tendril template new code-review --from session --repo .`) and verify them visually
at desktop and phone widths. Otherwise start from `session` (everything) or a preset:
`--preset chat`, `--preset monitor`, `--preset review`, `--preset brief`.

```sh
tendril session start --handle auth-fixer --template session --title "Fix the login redirect" --goal "Users can sign in again"
tendril session status "Reproducing the failure" --phase working
tendril session todo add "Reproduce" --estimate 1
tendril session point "Cookie dropped on 302" --kind finding --severity P1 --file server/src/auth.ts
tendril session data set verdict '{"status":"changes_requested","summary":"1 P1 auth bug found"}'
tendril session end --summary "Merged #12"      # final status, archive (unless pinned), release lease
```

The session id comes from `--agent-session`, `CLAUDE_CODE_SESSION_ID`, `CODEX_THREAD_ID`,
`ANTIGRAVITY_CONVERSATION_ID`, or `TENDRIL_SESSION`; the slug and title come from the
session, so two sessions never share a page. Workspace discovery checks `--workspace` /
`TENDRIL_WORKSPACE`, nearest `tendriller.json`, nearest `.tendriller-workspace`, and the
machine default set via `tendril workspace default <dir>`.

For a private local Hub pointer, run `hub connect` from the Git checkout. The command verifies that Git ignores the pointer before writing the page ID.

## Lifecycle & shared on-demand client

Multiple concurrent coding sessions across repositories share one `tendril agent run`
client per workspace. If a standing daemon (e.g. systemd/launchd) is already running,
sessions reuse it and never stop it. Otherwise, the first `tendril session start`
acquires a session lease and spawns `tendril agent run --on-demand --idle-grace 60`.
If the executable cannot start, the CLI handles the startup error and releases
the spawn lock so a later command can retry.

End every session with `tendril session end`: it writes a final status, archives the page
so it stops counting toward the active-page limit, marks the session ended locally (so
subsequent `Stop` hooks do not re-acquire a lease), and releases the lease immediately.
Once zero active leases remain, the `--on-demand` client exits cleanly after its grace
period (inspect leases anytime with `tendril session leases`). Claude Code and Codex also
run `session end` automatically via their `SessionEnd` hook; Antigravity has no
`SessionEnd` hook, so explicit `tendril session end` plus idle TTL expiry keep the client
clean. The data stays on the host and on every device; `tendril page restore` brings it
back. A page the person pinned is never archived. Do not pin pages yourself; pinning is
how the person says "keep this".

## Evidence and limits

Exercised on the local release host with the starter templates: start, status, todos,
burn-down, metrics, decisions, and chat at desktop and 390 px widths in light and dark
mode, offline authoring and reload, `tendril session end`, ref-counted `--on-demand`
startup/shutdown, and live portable hook smoke runs on Claude Code, Codex, and Antigravity.
Browser fixtures: `scripts/test/browser/session-template.test.mjs`; reducer:
`scripts/test/session-companion.test.mjs`; leases & hooks:
`tools/cli/test/companion.test.mjs`, `tools/cli/test/session-leases.test.mjs`.
