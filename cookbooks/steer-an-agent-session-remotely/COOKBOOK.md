---
id: "steer-an-agent-session-remotely"
title: "Steer a running agent session from its page"
summary: "Route chat, voice, quick actions and approvals from a session page into the running Claude Code, Codex or Antigravity session, and be honest about when they arrive."
group: "Coordinate people and tools"
tags: ["agents", "remote control", "Claude Code", "Codex", "Antigravity", "approvals", "voice"]
choices: ["Hooks, a background waiter, or a bridge", "Quick action or free text", "Approval before or after the step"]
capabilities: ["session-pages", "multi-agent-roster"]
evidence: "exercised"
related: ["run-a-session-companion-page", "coordinate-participants"]
sources: ["tendriller:docs/SESSION_PAGES.md", "tendriller:tools/cli/lib/companion.mjs", "tendriller:tools/cli/lib/session-leases.mjs", "tendriller:docs/CONVERSATION_DELIVERY.md", "tendriller:docs/tutorial/shared/helpers/agent-requests.mjs"]
---

# Steer a running agent session from its page

Page messages are ordinary signed operations on the agent request pipe (`agent/message`
with receipts and replies). Writing one is always local and immediate; when the running
session *reads* it depends on the host route. Say which route is active, and never
promise more than it does.

## Portable per-repo setup

Install fail-open hooks for all three harnesses in any Git repository with one command:

```sh
tendril workspace default ~/agent                         # once per machine
tendril session install --harness all --portable          # once per repo (safe to commit)
```

Hooks fail open (`exit 0`, zero output) for contributors without Tendriller configured.

## Routes

| Host | Route | When a message arrives |
| --- | --- | --- |
| Claude Code | `.claude/settings.json` (`tendril session install --harness claude --portable`) | At prompt/tool boundaries (`UserPromptSubmit`, `PostToolUse` 10 s throttle) and turn end (`Stop` blocks once via `stop_hook_active`) |
| Codex CLI (0.172+) | `.codex/hooks.json` (`tendril session install --harness codex --portable`) | At prompt/tool boundaries (`UserPromptSubmit`, `PostToolUse` 10 s throttle) and turn end (`Stop` blocks once via `stop_hook_active`); repo must be trusted in `~/.codex/config.toml` |
| Antigravity (1.5+) | `.agents/hooks.json` (`tendril session install --harness antigravity --portable`) | Before each model invocation (`PreInvocation` via `injectSteps`, 8 s throttle after invocation 0) and turn end (`Stop` continues once via `continuationActive`) |
| Any harness, idle | `tendril session wait` as a non-daemon background task (`IsDaemon: false` in Antigravity) | Wakes the session when a message arrives and holds a PID-bound waiter lease; re-arm after each message |
| External bridges | `consumers/codex-queue.mjs` / `consumers/antigravity-bridge.mjs` | Unattended queues / `agentapi` steering; see Tendriller `docs/CONVERSATION_DELIVERY.md` |

With none of these, messages wait in `tendril session inbox` until the agent looks.
The page's presence pill says "Agent listening" only while a waiter or the agent program
announces presence.

## Quick actions and decisions

Quick actions (What are you doing?, Pause, Stop) are chat messages with a `control`
kind: requests the agent reads at its next step, not a kill switch. Approvals and
questions are rows the agent creates (`tendril session approval|ask`); the person's answer
writes the decision and a message in one operation, and the reducer refuses decisions by
agents, so an agent cannot approve its own request. Ask before the risky step, then wait.

## Answer where the person asked

Reply with `tendril session reply --to <id> "…"` so the answer appears under the message
and its delivery state becomes "Answered".

## Evidence and limits

Rehearsed live against installed Claude Code (`claude -p`), Codex (`codex exec`), and
Antigravity (`agy -p`) with portable hooks and an isolated local Tendriller host: all
three harnesses fired their native lifecycle hooks (`SessionStart`, `UserPromptSubmit`/
`PreInvocation`, `Stop`, and `SessionEnd` on Claude/Codex), and `--on-demand` daemons
auto-started on `session start` and exited cleanly once all leases were released. `Stop`
continues a turn at most once per new message (`stop_hook_active` / `continuationActive`).
Idle wake holds only while the session is open and a waiter is armed; a closed terminal
receives nothing until it resumes. Unit tests: `tools/cli/test/companion.test.mjs`,
`tools/cli/test/session-leases.test.mjs`.
