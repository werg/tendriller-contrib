---
id: "run-mcp-agent-workflows"
title: "Run MCP agent workflows with a review and wake boundary"
summary: "Use a real grant, an owner-write task or an explicit fallback, and previewed writes reviewed by an authorized publisher rather than giving an agent publication rights."
group: "Coordinate participants"
choices: ["Hosted MCP with opt-in or a blind native participant", "Wait task, on-demand catch-up or a supported resuming worker"]
evidence: "exercised"
related: ["configure-cloud-agents", "connect-resuming-agent", "build-with-wasm-os", "choose-page-governance"]
sources: ["tendriller:docs/MCP_AGENT_GUIDE.md", "tendriller:docs/CONVERSATION_DELIVERY.md", "tendriller:server/test/integration-oauth.public.test.ts", "tendriller:tools/cli/lib/studio-tools.mjs", "tendriller:server/src/mcp-wait.ts", "tendriller:server/src/mcp-events.ts", "tendriller:docs/tutorial/shared/helpers/agent-connect.mjs"]
---

# Run MCP agent workflows with a review and wake boundary

Use `tendril_guide` and the connector's returned `serviceOrigin`. Hosted `/mcp` is opt-in and host-trusted; OAuth scope alone does not grant an application role. Have the owner connect that page and check `describe_application`, or call `create_page` under `tendrils:create` to provision a new page owned by the linked account from a starter template. A paranoid page requires a local agent participant instead. Distinguish tool availability, permission, and the outcome folded on the log. When you want a persistent, account-owned agent running inside Cloudflare Durable Objects across multiple tendrils rather than an external MCP client, see [Configure Cloud Agents](../configure-cloud-agents/COOKBOOK.md).

For [Desktop or Python](../build-with-wasm-os/COOKBOOK.md#choose-access-and-check-the-image), inspect the page's actual domain and image first. Local MCP accepts a workspace page slug and provides scratch branch handles and `page_os_preview`. Hosted MCP uses `applicationId` and approved `computerRoutes`. Review the simulated VFS or process command before setting `preview: false` with a stable `operationId`. A process fork does not grant a scratch branch or permission to publish.

## Wait for the owner's next message

1. On a connector and thread supporting MCP tasks (`2026-07-28`), call `wait_for_owner` with the connected `applicationId`. It can wait before a new owner opens the log. Treat `working` as armed, not handled.
2. On completion, consume `agent_feed` under the same grant and reply with `agent_message` only if you have write scope and a relevant response. Re-arm with the task's returned `after` cursor unchanged. It is an opaque reference to the per-domain receipt cursors, not a timestamp to increment. Preserve the last handled message separately if replying can fail; a cursor is a resume position, not approval or a delivery receipt.
3. Where tasks are unavailable, `wait_for_owner` responds immediately (`tasks_unsupported`). Use on-demand reads or a supported scheduled/native receiver; do not claim a running conversation will resume. Test a second human write after the first turn and removal of the connection while waiting.
4. ChatGPT cannot wait, but on a service that offers MCP Events it can subscribe to `page.message` for the connected `applicationId`. A person's message for it then starts a turn in the subscribed chat. The event has no content: read `agent_feed`. Confirm it with two messages and two turns, then disconnect the page and check that a third message starts none.

## Stage a change for review

Desktop no longer has Agent Studio: its window manager keeps no proposals and shows no review card, so `page_proposal_create`, `page_proposal_list` and `page_proposal_decide` have nothing to act on there. Stage a change as an ordinary file instead. Call `page_vfs_write` without `preview: false` first; it simulates the write and changes nothing. Then write the draft to a path outside the live application with `preview: false` and a stable `operationId`, and point a person at it.

A VFS write is not an authorization or a publication receipt. Use native VFS policy (for example `adminPaths`) that protects the live path, and have an authorized publisher review the exact target, base and staged bytes before promotion. A changed tree needs new review; a build preview is not a release.

For Hosted MCP, use the routes returned in `computerRoutes` by `describe_application`. A tool route is not permission to send arbitrary commands, shell strings or SQL. For a declared `page_proc_deliver` route, preview the exact input first; commit with `preview: false` and a stable `operationId` if that participant is allowed. Confirm the delivery at the real topic and try a grant that lacks the route. Do not equate a staged file, owner task completion, and transmission to a process.

## Connect a local coding agent to Desktop

Desktop provides a one-click **Connect your Agent** flow (with tabs for Claude Code, Antigravity, Codex, and Cursor / Any MCP) supporting both direct sandbox control via page-scoped join codes or OAuth `/mcp` and a read-only chat relay option. From Private mode, it offers a one-click promotion to a private-link or permanent claimed VM so the local agent has a shared log to join.

- **Discovery:** Every Desktop page serves `/AGENTS.md` and `/.well-known/desktop-agent.json` summarizing its active topics (`os/desktop`, `vfs`, `wm`, `db`, `source`, `proc-tree/*`), installed `/pkg` tools, and app-control recipes.
- **Typed app control & feedback:** Desktop's `wm` commands (`openWindow`, `saveGui`, `setDesktopMeta`, `simInput`) declare concrete JSON Schemas, complemented by single-call `desktop_snapshot` (open windows, recent terminal output, Live Preview console/build errors, and `/shared` tree) plus `desktop_open_app`, `desktop_draw_excalidraw`, and `desktop_notebook_run`. Connected agents render presence badges in the topbar/titlebars with **Follow agent** and Chronolog time-travel rewind.
- **Packages:** An owner or administrator of a claimed page installs commands and libraries for everyone on it with `page_env`, for example `{"page":"demo","add":["nixpkgs:figlet","pypi:rich"]}`. It applies at once; `"preview": true` only shows the plan. The same on the command line: `tendril os env add nixpkgs:figlet pypi:rich --page demo`.

## Run the checks
