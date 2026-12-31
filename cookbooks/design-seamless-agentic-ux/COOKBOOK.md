---
id: "design-seamless-agentic-ux"
title: "Design seamless agentic DX and UX with status protocols, command palettes, mentions and attention queues"
summary: "Adopt OSC 7501/7577 terminal status and resume protocols, universal ⌘K command palettes and interactive pickers, @ entity mentions, local read marks, self-documenting API introspection, and multi-harness skill management without weakening Chronolog's local-first or cryptographic boundaries."
group: "Coordination and agents"
choices: ["OSC 7501/7577 terminal status & opt-in resume", "⌘K palette prompts (`promptInput`/`promptPick`) vs flat chat asks", "Local read marks & Priority Attention vs log-backed receipts"]
evidence: "explained"
related: ["run-mcp-agent-workflows", "build-with-wasm-os", "coordinate-participants", "produce-pages-from-templates"]
sources: ["tendriller:docs/AGENTIC_DX.md", "tendriller:docs/tutorial/shared/helpers/terminal-osc.ts", "tendriller:docs/tutorial/shared/helpers/attention.ts", "tendriller:docs/tutorial/shared/ui/palette.ts", "tendriller:docs/tutorial/shared/ui/mention-composer.ts"]
---

# Design seamless agentic DX and UX with status protocols, command palettes, mentions and attention queues

Great agentic environments keep humans oriented across many concurrent tasks without forcing
screen-scraping, manual URL hunting, or noisy log writes. Combine Tendriller's post-quantum
local-first Chronolog state with structured terminal protocols, keyboard-first UI primitives,
and introspectable CLI tooling.

## 1. Report structured program status (`OSC 7501`) and opt-in resume hints (`OSC 7577`)

Instead of parsing terminal titles or scraping ANSI grids, use the open **Program Status
Protocol (OSC 7501)** and **Program Resume Protocol (OSC 7577)**:

- **Inside Chronolog Desktop and Wasm OS:** `@tendriller/kit/helpers/terminal-osc`,
  `@tendriller/kit/helpers/terminal-program`, and `@chronolog/wasm-os/terminal-protocols` parse
  `OSC 7501` (`idle`, `working`, `done`, `blocked:kind=permission|question|auth`, `error`,
  `clear`), enforce hierarchical `id` clearing (`build/test`) and `OSC 133;A` prompt-start
  cleanup, and surface semantic badges on window titlebars, taskbar tabs, and the `⌘K` palette.
- **Trust boundary for resume (`OSC 7577`):** Never auto-execute an unreviewed resume command
  from terminal output. Gate resume hints behind an explicit user click (or an opt-in trusted
  program allowlist via `isResumeTrusted`).
- **Outer host terminals:** `tendril session` and `tendril hub` emit `OSC 7501` sequences to
  TTY stdout automatically (disable with `TENDRIL_OSC_STATUS=0` or
  `tendril config set oscStatus false`), so Rex, Ghostty, and Chronolog Desktop live-track
  Tendriller agents out of the box.

## 2. Use `⌘K` Command Palettes and structured interactive prompts (`@tendriller/kit/ui/palette`)

Mount `createCommandPalette` on multi-view apps (Desktop, Project Hub, Session pages) so every
agent, plan, tool, channel, window, and attention item is one `⌘K` / `Ctrl+K` away on desktop
and one tap away as a bottom sheet on 390 px mobile viewports.

When an agent needs a structured answer rather than free-form chat:

- Use `promptInput` for single-line text input (branch names, release tags, search terms).
- Use `promptPick` for fuzzy-filterable single- or multi-select lists (with icons, subtitles,
  detail badges, pre-selected items, and `⌘↩` confirm).
- Over the shared `agent/message` topic, carry `{ prompt: { mode: 'input' | 'pick', ... } }`
  inside `agentMessage.data` alongside a backward-compatible `ask` object so existing bound
  reducers and older clients stay 100% compatible while upgraded UIs render rich pickers.

## 3. Attach `@` and `#` entity mentions (`@tendriller/kit/ui/mention-composer`)

Attach `attachMentionPicker` to chat composers so typing `@` or `#` autocompletes active agents
(`@handle`), plans (`@plan:<slug>`), repo tools (`@tool:<id>`), widgets (`@widget:<id>`),
worktrees (`@worktree:<branch>`), Desktop windows (`@win:<id>`), shared files (`@file:<path>`),
and channels (`#<room>`). Store extracted `MentionRef[]` inside `agentMessage.data.mentions` so
agents receive unambiguous entity IDs and Markdown renders clickable intra-SPA deep links.

## 4. Keep read marks local and prioritize human attention (`@tendriller/kit/helpers/attention`)

Ordinary reading should never append log facts. Track per-channel and per-window read marks
locally with `createReadMarks`, and feed blocked terminals, pending approvals/asks, unread
mentions, orphaned worktrees, and completed tasks into `rankAttentionItems` +
`summarizeAttention`. Pair browser topbar pills with `tendril attention [--json]` in the CLI.

## 5. Self-documenting APIs, multi-harness skills, hierarchical config, and QR handoff

- **Introspect, never guess:** Use `tendril api list | describe | call` (backed by
  `PAGE_TOOLS` and `@chronolog/peer-session`'s `introspectApplication`) with inline JSON,
  `@file`, or `-` stdin.
- **Programmatic terminal control:** Use `tendril os capture | send | wait` (and MCP
  `desktop_terminal_capture` / `desktop_terminal_send`) instead of brittle scrollback scraping.
- **Zero-drift skills & config:** Use `tendril skill setup | status | remove | show` across
  Claude Code, Codex, Antigravity, OpenCode, Pi, and Cursor; manage defaults with
  `tendril config show | set | unset` (`user → workspace → repo → local → env`); and hand off
  any session, hub, invite, or tunnel to a phone in two seconds with `tendril qr` or `--qr`.
