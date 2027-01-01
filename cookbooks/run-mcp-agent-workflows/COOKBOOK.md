---
id: "run-mcp-agent-workflows"
title: "Run MCP agent workflows with a review and wake boundary"
summary: "Use a real grant, an owner-write task or an explicit fallback, and previewed writes reviewed by an authorized publisher rather than giving an agent publication rights."
group: "Coordination and agents"
choices: ["Hosted MCP with opt-in or a blind native participant", "Wait task, on-demand catch-up or a supported resuming worker"]
evidence: "explained"
related: ["configure-cloud-agents", "connect-resuming-agent", "build-with-wasm-os", "choose-page-governance"]
sources: ["tendriller:docs/MCP_AGENT_GUIDE.md", "tendriller:docs/CONVERSATION_DELIVERY.md", "tendriller:server/test/integration-oauth.public.test.ts", "tendriller:server/src/mcp-wait.ts", "tendriller:server/src/mcp-events.ts", "tendriller:docs/tutorial/shared/helpers/agent-connect.ts"]
---

# Run MCP agent workflows with a review and wake boundary

Use `tendril_guide` and the connector's returned `serviceOrigin`. Hosted `/mcp` is opt-in and host-trusted; OAuth scope alone does not grant an application role. Have the owner connect that page and inspect it with `tendril page show`, or run `tendril page new` through `change` under `tendrils:create` to provision a new page owned by the linked account. A paranoid page requires a local agent participant instead. Distinguish tool availability, permission, and the outcome folded on the log. When you want a persistent, account-owned agent running inside Cloudflare Durable Objects across multiple tendrils rather than an external MCP client, see [Configure Cloud Agents](../configure-cloud-agents/COOKBOOK.md).

For [Desktop or Python](../build-with-wasm-os/COOKBOOK.md#choose-access-and-check-the-image), inspect the page's actual domain and image first (`tendril page show`). Local `tendril mcp-stdio`, a page's `/_tendril/mcp`, and Hosted `/mcp` all use the same command-line tools (`read`, `change`, `manage`) plus `wait_for_messages`, `tendril_guide`, and `tendril_feedback`. Preview mutations with `read` or `tendril data simulate` before running them under `change` with a stable `operationId`. A process fork does not grant a scratch branch or permission to publish.

## Wait for the owner's next message

1. Call `wait_for_messages` with the connected page ID (on connectors supporting MCP tasks `2026-07-28`, it arms a task; otherwise it long-polls directly). It can wait before a new owner opens the log. Treat `working` as armed, not handled.
2. On completion, consume `tendril chat read` (via `read`) under the same grant and reply with `tendril chat send` (via `change`) only if you have write scope and a relevant response. Re-arm with the returned `after` cursor unchanged. It is an opaque reference to the per-domain receipt cursors, not a timestamp to increment. Preserve the last handled message separately if replying can fail; a cursor is a resume position, not approval or a delivery receipt.
3. Where MCP tasks are unavailable, `wait_for_messages` long-polls up to its timeout and returns the next cursor; re-call `wait_for_messages` or use a supported scheduled/native receiver (`tendril listen`), and do not claim an idle chat will resume on its own. Test a second human write after the first turn and removal of the connection while waiting.
4. ChatGPT cannot wait, but on a service that offers MCP Events it can subscribe to `page.message` for the connected page. A person's message for it then starts a turn in the subscribed chat. The event has no content: read `tendril chat read`. Confirm it with two messages and two turns, then disconnect the page and check that a third message starts none.

## Stage a change for review

Desktop no longer has Agent Studio: its window manager keeps no proposals and shows no review card. Stage a change as an ordinary file or source branch instead. Simulate or inspect the change with `read` first, then write the draft to a path outside the live application or a preview branch (`tendril page publish preview`) with `change` and a stable `operationId`, and point a person at it.

A VFS write is not an authorization or a publication receipt. Use native VFS policy (for example `adminPaths`) that protects the live path, and have an authorized publisher review the exact target, base and staged bytes before promotion. A changed tree needs new review; a build preview is not a release.

All three MCP transports — Hosted `/mcp`, `/_tendril/mcp`, and local `tendril mcp-stdio` — share one minimal shell-command tool surface (`tendril help` lists every subcommand):

| Tool | Purpose |
| --- | --- |
| `read` | Read-only shell line (`tendril page connected`, `tendril page show`, `tendril data query`, `tendril data sql`, `tendril source read`, `tendril page check`, `tendril chat read`, `rg`, `jq`, etc.). Persists no changes. |
| `change` | Mutating shell line (`tendril page new`, `tendril source commit`, `tendril page publish`, `tendril data run`, `tendril chat send`, `tendril os env add`, file edits). |
| `manage` | Destructive or access-granting actions (account/agent management, membership, deletion; omitted for page visitors). |
| `wait_for_messages` | Arm an MCP task or long-poll for incoming messages on a page. |
| `tendril_guide` / `tendril_feedback` | Read maintained topic guides (`build`, `wasm_os`, `delivery`, etc.) and file DX/bug reports. |

Where the host deploys the `SHELL_RUNNER` Worker binding, `read`, `change`, and `manage` accept full shell pipelines combining `tendril` with OS utilities (for example `rg -l TODO /src | wc -l` or `tendril data query items | jq length`). Without `SHELL_RUNNER`, lines may hold `tendril` commands only.

### Access scope and client registration

- **All my pages vs Only pages I pick:** Pages created with `tendril page new` over MCP are open to every assistant connected to the owner's account (including ones connected later). For other pages, the owner chooses **All my pages** or **Only pages I pick** at sign-in (changeable at `/oauth/connections` or in Home). Neither reaches Home, team pages, or Paranoid pages, and an assistant taken off a page stays off. `tendril page connected` reports `access` (`picked`, `made_by_assistant`, or `all_pages`), omitting `handle` and `publicKey` until the first call connects the assistant there; until a governing device finishes admitting it, calls answer `page_not_open_yet`.
- **Dynamic Client Registration (RFC 7591):** MCP clients that publish no Client ID Metadata Document (such as Gemini CLI, Copilot Studio, Mistral's apps, and older versions of Cursor) can register at `/oauth/register` (unverified badge on sign-in, exact callback matching, PKCE S256 required). Set `"clientRegistration": false` in `OAUTH_CONFIG_JSON` to disable it on a self-hosted server.
- **Publish permission:** An assistant that may change a page may publish it (`tendril page publish`, `tendril page publish preview`, `tendril page rollback`, `tendril page releases`, `tendril page errors`, `tendril people list`, `tendril data export`, `tendril data simulate`, `tendril data signal`).

### Claude custom connector (`/claude`) and reclaimable containers

- **Claude custom connector:** Claude (web, desktop, mobile, Cowork) and Claude Code connect directly to `https://tendriller.dev/mcp` using built-in pinned OAuth client metadata (no manual client registration required). Point people to `<origin>/claude` to add the connector.
- **Reclaimable containers:** When working inside a container whose filesystem may be reclaimed between sessions (such as Claude Duet), run `tendril session start <slug>` to set a page up or take it up, and `tendril listen <slug> --timeout 0` in a later turn or a new container. Both restore the workspace from its lasting copy (`--folder`) onto local disk first, keep heavy log stores out of that copy, and save it again after later commands.

## Connect a local coding agent to Desktop

Desktop provides a one-click **Connect your Agent** flow (with tabs for Claude Code, Antigravity, Codex, and Cursor / Any MCP) supporting both direct sandbox control via page-scoped join codes or OAuth `/mcp` and a read-only chat relay option. From Private mode, it offers a one-click promotion to a private-link or permanent claimed VM so the local agent has a shared log to join.

- **Discovery:** Every Desktop page serves `/AGENTS.md` and `/.well-known/desktop-agent.json` summarizing its active topics (`os/desktop`, `vfs`, `wm`, `db`, `source`, `proc-tree/*`), installed `/pkg` tools (including `/pkg/tendril`), and app-control recipes.
- **Typed app control & feedback:** Desktop's `wm` commands (`openWindow`, `saveGui`, `setDesktopMeta`, `simInput`) declare concrete JSON Schemas reachable via `tendril data run` and `tendril data query`. Connected agents render presence badges in the topbar/titlebars with **Follow agent** and Chronolog time-travel rewind.
- **Packages:** An owner or administrator of a claimed page installs commands and libraries for everyone on it with `tendril os env add nixpkgs:figlet pypi:rich --page <slug>` (Hosted `/mcp` handles `nixpkgs:` and `page:`, while local `tendril mcp-stdio` and CLI also handle `pypi:`/`npm:`). It applies at once.
