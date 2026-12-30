---
id: "run-mcp-agent-workflows"
title: "Run MCP agent workflows with a review and wake boundary"
summary: "Use a real grant, an owner-write task or an explicit fallback, and previewed writes reviewed by an authorized publisher rather than giving an agent publication rights."
group: "Coordination and agents"
choices: ["Hosted MCP with opt-in or a blind native participant", "Wait task, on-demand catch-up or a supported resuming worker"]
evidence: "explained"
related: ["configure-cloud-agents", "connect-resuming-agent", "build-with-wasm-os", "choose-page-governance"]
sources: ["tendriller:docs/MCP_AGENT_GUIDE.md", "tendriller:docs/CONVERSATION_DELIVERY.md", "tendriller:server/test/integration-oauth.public.test.ts", "tendriller:tools/cli/lib/studio-tools.ts", "tendriller:server/src/mcp-wait.ts", "tendriller:server/src/mcp-events.ts", "tendriller:docs/tutorial/shared/helpers/agent-connect.ts"]
---

# Run MCP agent workflows with a review and wake boundary

Use `tendril_guide` and the connector's returned `serviceOrigin`. Hosted `/mcp` is opt-in and host-trusted; OAuth scope alone does not grant an application role. Have the owner connect that page and check `describe_application`, or call `create_page` under `tendrils:create` to provision a new page owned by the linked account. A paranoid page requires a local agent participant instead. Distinguish tool availability, permission, and the outcome folded on the log. When you want a persistent, account-owned agent running inside Cloudflare Durable Objects across multiple tendrils rather than an external MCP client, see [Configure Cloud Agents](../configure-cloud-agents/COOKBOOK.md).

For [Desktop or Python](../build-with-wasm-os/COOKBOOK.md#choose-access-and-check-the-image), inspect the page's actual domain and image first. Local MCP accepts a workspace page slug and provides scratch branch handles and `page_os_preview`. Hosted MCP uses `applicationId` and approved `computerRoutes`. Review the simulated VFS or process command before setting `preview: false` with a stable `operationId`. A process fork does not grant a scratch branch or permission to publish.

## Wait for the owner's next message

1. Call `wait_for_messages` with the connected `applicationId` (on connectors supporting MCP tasks `2026-07-28`, it arms a task; otherwise it long-polls directly). It can wait before a new owner opens the log. Treat `working` as armed, not handled.
2. On completion, consume `agent_feed` under the same grant and reply with `agent_message` only if you have write scope and a relevant response. Re-arm with the returned `after` cursor unchanged. It is an opaque reference to the per-domain receipt cursors, not a timestamp to increment. Preserve the last handled message separately if replying can fail; a cursor is a resume position, not approval or a delivery receipt.
3. Where MCP tasks are unavailable, `wait_for_messages` long-polls up to its timeout and returns the next cursor; re-call `wait_for_messages` or use a supported scheduled/native receiver (`tendril listen`), and do not claim an idle chat will resume on its own. Test a second human write after the first turn and removal of the connection while waiting.
4. ChatGPT cannot wait, but on a service that offers MCP Events it can subscribe to `page.message` for the connected `applicationId`. A person's message for it then starts a turn in the subscribed chat. The event has no content: read `agent_feed`. Confirm it with two messages and two turns, then disconnect the page and check that a third message starts none.

## Stage a change for review

Desktop no longer has Agent Studio: its window manager keeps no proposals and shows no review card, so `page_proposal_create`, `page_proposal_list` and `page_proposal_decide` have nothing to act on there. Stage a change as an ordinary file instead. Call `page_fs_write` (aliased as `page_vfs_write` in older docs) without `preview: false` first; it simulates the write and changes nothing. Then write the draft to a path outside the live application with `preview: false` and a stable `operationId`, and point a person at it.

A VFS write is not an authorization or a publication receipt. Use native VFS policy (for example `adminPaths`) that protects the live path, and have an authorized publisher review the exact target, base and staged bytes before promotion. A changed tree needs new review; a build preview is not a release.

For Hosted `/mcp`, `/_tendril/mcp`, and local `tendril mcp-stdio`, all three transports share one canonical tool registry where every tool strictly either reads or writes (use `describe_application` to inspect `computerRoutes` and capabilities):

| Capability | Canonical read / write tools |
| --- | --- |
| Filesystem | `page_fs_read` (`read`, `list`, `symbols`, `search`) and `page_fs_write` (`write`, `edit`, `rm`) |
| Notebook | `page_notebook_read` (`status`, `outputs`) and `page_notebook_run` (`run`, `continue`, `fork`) |
| Packages | `page_env_read` (installed list, `search`) and `page_env_write` (`add`, `remove`, `manifest`; Hosted supports `nixpkgs:`/`page:`, local stdio adds `pypi:`/`npm:`/local) |
| Account actions | `account_actions_read` and `account_action_run` |

A tool route is not permission to send arbitrary commands, shell strings or SQL. For a declared `page_proc_deliver` route, preview the exact input first; commit with `preview: false` and a stable `operationId` if that participant is allowed. Confirm the delivery at the real topic and try a grant that lacks the route. Do not equate a staged file, owner task completion, and transmission to a process.

### Access scope, client registration, and shell command tools

- **All my pages vs Only pages I pick:** Pages created with `create_page` over MCP are open to every assistant connected to the owner's account (including ones connected later). For other pages, the owner chooses **All my pages** or **Only pages I pick** at sign-in (changeable at `/oauth/connections` or in Home). Neither reaches Home, team pages, or Paranoid pages, and an assistant taken off a page stays off. `list_tendrils` reports `access` (`picked`, `made_by_assistant`, or `all_pages`), omitting `handle` and `publicKey` until the first call connects the assistant there; until a governing device finishes admitting it, calls answer `page_not_open_yet`.
- **Dynamic Client Registration (RFC 7591):** MCP clients that publish no Client ID Metadata Document (such as Gemini CLI, Copilot Studio, Mistral's apps, and older versions of Cursor) can register at `/oauth/register` (unverified badge on sign-in, exact callback matching, PKCE S256 required). Set `"clientRegistration": false` in `OAUTH_CONFIG_JSON` to disable it on a self-hosted server.
- **Shell command tools (`read`, `change`, `manage`):** Where the host deploys the `SHELL_RUNNER` Worker binding, `/mcp` lists `read`, `change`, and `manage` accepting a shell line with `tendril` as a command (for example `rg -l TODO /src | wc -l` or `tendril data query items | jq length`). Only `change` persists file writes and only `manage` handles destructive or access-granting commands. `tendril page check`, `tendril page publish`, `tendril page publish preview`, `tendril page rollback`, `tendril page start`, `tendril page releases`, `tendril page errors`, `tendril people list`, `tendril data export`, `tendril data simulate`, and `tendril data signal` run there; an assistant that may change a page may publish it (`may_publish`; earlier connections wait until allowed at `/oauth/connections`). Without `SHELL_RUNNER`, lines may hold `tendril` commands only.

### Claude custom connector (`/claude`) and reclaimable containers (`tendril duet`)

- **Claude custom connector:** Claude (web, desktop, mobile, Cowork) and Claude Code connect directly to `https://tendriller.dev/mcp` using built-in pinned OAuth client metadata (no manual client registration required). Point people to `<origin>/claude` to add the connector. Claude receives only the split read/write Hosted MCP tool names above.
- **Reclaimable containers (`tendril duet`):** When working inside a container whose filesystem may be reclaimed between sessions (such as Claude Duet), run `tendril duet [<slug>]` (with `--folder <lasting-copy>`) to restore the workspace on local disk, exclude heavy log stores from the lasting copy, and save updated workspace state back after each turn.

## Connect a local coding agent to Desktop

Desktop provides a one-click **Connect your Agent** flow (with tabs for Claude Code, Antigravity, Codex, and Cursor / Any MCP) supporting both direct sandbox control via page-scoped join codes or OAuth `/mcp` and a read-only chat relay option. From Private mode, it offers a one-click promotion to a private-link or permanent claimed VM so the local agent has a shared log to join.

- **Discovery:** Every Desktop page serves `/AGENTS.md` and `/.well-known/desktop-agent.json` summarizing its active topics (`os/desktop`, `vfs`, `wm`, `db`, `source`, `proc-tree/*`), installed `/pkg` tools, and app-control recipes.
- **Typed app control & feedback:** Desktop's `wm` commands (`openWindow`, `saveGui`, `setDesktopMeta`, `simInput`) declare concrete JSON Schemas, complemented by single-call `desktop_snapshot` (open windows, recent terminal output, Live Preview console/build errors, and `/shared` tree) plus `desktop_open_app`, `desktop_draw_excalidraw`, and `desktop_notebook_run`. Connected agents render presence badges in the topbar/titlebars with **Follow agent** and Chronolog time-travel rewind.
- **Packages:** An owner or administrator of a claimed page installs commands and libraries for everyone on it with `page_env_write` (for example `{"page":"demo","add":["nixpkgs:figlet","pypi:rich"]}`; Hosted `/mcp` handles `nixpkgs:` and `page:`, while local `tendril mcp-stdio` and CLI also handle `pypi:`/`npm:`). It applies at once; `"preview": true` only shows the plan. The same on the command line: `tendril os env add nixpkgs:figlet pypi:rich --page demo`.
