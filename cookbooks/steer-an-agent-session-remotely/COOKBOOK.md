---
id: "steer-an-agent-session-remotely"
title: "Steer a running agent session from its page"
summary: "Route chat, voice, quick actions and approvals from a session page into the running Claude Code, Codex or Antigravity session, and be honest about when they arrive."
group: "Coordinate people and tools"
tags: ["agents", "remote control", "Claude Code", "approvals", "voice"]
choices: ["Hooks, a background waiter, or a bridge", "Quick action or free text", "Approval before or after the step"]
capabilities: ["session-pages", "multi-agent-roster"]
evidence: "exercised"
related: ["run-a-session-companion-page", "coordinate-participants"]
sources: ["tendriller:docs/SESSION_PAGES.md", "tendriller:tools/cli/lib/companion.mjs", "tendriller:docs/CONVERSATION_DELIVERY.md", "tendriller:docs/tutorial/shared/helpers/agent-requests.mjs"]
---

# Steer a running agent session from its page

Page messages are ordinary signed operations on the agent request pipe (`agent/message`
with receipts and replies). Writing one is always local and immediate; when the running
session *reads* it depends on the host route. Say which route is active, and never
promise more than it does.

## Routes

| Host | Route | When a message arrives |
| --- | --- | --- |
| Claude Code | `tendril session hooks-config` merged into `.claude/settings.json` | At the next prompt or tool call (`UserPromptSubmit`, `PostToolUse` add context), and at turn end (`Stop` continues the turn once for new messages) |
| Claude Code, idle | `tendril session wait` as a background task | Wakes the session when a message arrives; re-arm it after each message |
| Codex | the codex-queue bridge with the verified steering route | See Tendriller `docs/CONVERSATION_DELIVERY.md` |
| Antigravity | the Antigravity bridge | Same request pipe |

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

Rehearsed against a real headless Claude Code session (`claude -p` with the hooks): a
message sent before the turn and one sent during a running tool were both delivered and
answered on the page. `Stop` continues a turn at most once per new message, and Claude Code
caps consecutive blocks. Idle wake holds only while the session is open and a waiter is
armed; a closed terminal receives nothing until it resumes. Unit tests:
`tools/cli/test/companion.test.mjs`.
