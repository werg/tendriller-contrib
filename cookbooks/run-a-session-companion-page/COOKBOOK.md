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
sources: ["tendriller:docs/SESSION_PAGES.md", "tendriller:tools/cli/lib/companion.mjs", "tendriller:tools/cli/lib/session-leases.mjs", "tendriller:docs/tutorial/templates/session/template.json", "tendriller:docs/tutorial/shared/helpers/session-companion.mjs"]
---

# Run a companion page for an agentic session

A companion page lets the person follow a long agent session from any device and steer
it: what the agent is doing now, the plan and its burn-down, key points, a timeline,
charts, decisions waiting for them, and chat or voice back to the session.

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

## Choose the template

`tendril session templates` lists the workspace's session templates with their `choose`
hints. Start from `session` (everything) and switch to a variant when the conversation
has one focus: `session-chat` (mostly conversation), `session-monitor` (long runs:
machine metrics and charts first), `session-review` (approvals and artifacts first),
`session-brief` (status and tasks only). A repository that produces the same kind of
page often should add its own variant (see [produce pages from templates](../produce-pages-from-templates/COOKBOOK.md)).

```sh
tendril session start --template session --title "Fix the login redirect" --goal "Users can sign in again"
tendril session status "Reproducing the failure" --phase working
tendril session todo add "Reproduce" --estimate 1
tendril session end --summary "Merged #12"      # final status, archive (unless pinned), release lease
```

The session id comes from `--agent-session`, `CLAUDE_CODE_SESSION_ID`, `CODEX_THREAD_ID`,
`ANTIGRAVITY_CONVERSATION_ID`, or `TENDRIL_SESSION`; the slug and title come from the
session, so two sessions never share a page. Workspace discovery checks `--workspace` /
`TENDRIL_WORKSPACE`, nearest `tendriller.json`, nearest `.tendriller-workspace`, and the
machine default set via `tendril workspace default <dir>`.

## Lifecycle & shared on-demand client

Multiple concurrent coding sessions across repositories share one `tendril agent run`
client per workspace. If a standing daemon (e.g. systemd/launchd) is already running,
sessions reuse it and never stop it. Otherwise, the first `tendril session start`
acquires a session lease and spawns `tendril agent run --on-demand --idle-grace 60`.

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
