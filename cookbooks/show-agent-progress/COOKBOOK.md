---
id: "show-agent-progress"
title: "Show an agent's progress people can trust"
summary: "Model status, tasks, key points and events so a person can tell at a glance what an agent is doing, how much is left, and what needs them."
group: "Guide and coordinate work"
tags: ["agents", "progress", "burn-down", "status"]
choices: ["Replace the plan or edit single tasks", "Estimates or counts for the burn-down", "Key point, event, or neither"]
capabilities: ["session-pages"]
evidence: "exercised"
related: ["run-a-session-companion-page", "present-live-measurements"]
sources: ["tendriller:docs/tutorial/shared/helpers/session-companion.mjs", "tendriller:docs/tutorial/shared/ui/session-components.mjs", "tendriller:docs/tutorial/shared/ui/charts.mjs", "tendriller:docs/SESSION_PAGES.md"]
---

# Show an agent's progress people can trust

People check an agent's page in short glances. Each glance should answer: what is it
doing, is it stuck, how much is left, and does it need me?

## One status, always current

On a shared Project Hub, run `tendril hub join --handle NAME` before updating
status. Use the same handle with `tendril hub status --handle NAME "…"`. It
updates the active Hub session and reports an error if the session has not joined.

Keep one status line with a phase (`working`, `waiting`, `blocked`, `paused`, `done`)
and an optional detail and progress fraction. Update it whenever the activity changes,
not only at milestones: a status older than a few minutes reads as "stuck". Show its
age ("Updated 2 min ago") next to it.

```js
const companion = createCompanion(session);   // shared/helpers/session-companion.mjs
await companion.status('Running the auth tests', { phase: 'working', detail: 'Suite 3 of 4', progress: 0.5 });
```

## A plan with a burn-down

Write the plan as tasks with optional estimates. `todos.set([...])` replaces the plan
(tasks it omits are marked removed, never deleted, so history and the burn-down stay
honest); `todos.start|done|update` change single tasks. The burn-down plots remaining
estimate against total scope over time, so a growing plan is visible as a rising scope
line instead of a silently moving finish. Without estimates every task counts as one.

| Choice | Use when | Tradeoff |
| --- | --- | --- |
| Counts | Tasks are similar in size | A large task looks like a small one |
| Estimates | Sizes differ a lot | Estimates are guesses; show them as points, not hours |

## Key points, events, and structured domain data

A **key point** is something the person should remember (a finding, a decision made, a
risk, an open question); keep a handful. Attach `--severity P0|P1|P2`, `--file path`, or
`--meta JSON` so templates render crisp severity and file chips. An **event** is the
timeline (tests run, commits, deploys, warnings) and can be many. For domain-specific
summary blocks (such as a review `verdict` banner or a pass/fail `checks` matrix), write
structured JSON via `tendril session data set <key> <json>` (or `companion.data.set(key, value)`),
which `mountData` renders automatically (nested values as readable labelled fields, never
raw JSON) and hides when empty. A question's `options` become one-tap answers beside a
free-text reply; an approval shows Approve / Deny first with an optional note. Put links on events and
artifacts only as http(s) URLs; the components render anything else as text.

## Accessibility

Tasks are real checkboxes with labels; the burn-down and charts are SVG with a text
summary, a keyboard-operable readout and a data table; status changes announce politely.
Identity never relies on color alone (series names, line patterns, legends).

## Evidence

Exercised in the session template on the local release host and in the browser fixtures
`scripts/test/browser/session-template.test.mjs` (rendering, keyboard readout, dark mode,
390 px). The burn-down derivation is unit-tested in `scripts/test/session-companion.test.mjs`.
