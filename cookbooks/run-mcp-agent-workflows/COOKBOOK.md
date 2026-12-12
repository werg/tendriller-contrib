---
id: "run-mcp-agent-workflows"
title: "Run MCP agent workflows with a review and wake boundary"
summary: "Use a real grant, an owner-write task or an explicit fallback, and proposal-based Studio changes rather than giving an agent publication rights."
group: "Coordinate participants"
choices: ["Hosted MCP with opt-in or a blind native participant", "Wait task, on-demand catch-up or a supported resuming worker"]
evidence: "exercised"
related: ["connect-resuming-agent", "build-with-wasm-os", "choose-page-governance"]
sources: ["tendriller:docs/MCP_AGENT_GUIDE.md", "tendriller:docs/CONVERSATION_DELIVERY.md", "tendriller:server/test/integration-oauth.public.test.ts", "tendriller:tools/cli/lib/studio-tools.mjs", "tendriller:docs/tutorial/templates/desktop/agent-studio.mjs", "tendriller:server/src/mcp-wait.ts", "tendriller-contrib:cookbooks/run-mcp-agent-workflows/checks/studio-proposal.check.mjs"]
---

# Run MCP agent workflows with a review and wake boundary

Use `tendril_guide` and the connector's returned `serviceOrigin`. Hosted `/mcp` is opt-in and host-trusted; OAuth scope alone does not grant an application role. Have the owner connect that page and check `describe_application`. A paranoid page requires a local agent participant instead. Distinguish tool availability, permission, and the outcome folded on the log.

## Wait for the owner's next message

1. On a connector and thread supporting MCP tasks (`2026-07-28`), call `wait_for_owner` with the connected `applicationId`. It can wait before a new owner opens the log. Treat `working` as armed, not handled.
2. On completion, consume `agent_feed` under the same grant and reply with `agent_message` only if you have write scope and a relevant response. Re-arm with the task's returned `after` cursor unchanged. It is an opaque reference to the per-domain receipt cursors, not a timestamp to increment. Preserve the last handled message separately if replying can fail; a cursor is a resume position, not approval or a delivery receipt.
3. Where tasks are unavailable, `wait_for_owner` responds immediately (`tasks_unsupported`). Use on-demand reads or a supported scheduled/native receiver; do not claim a running conversation will resume. Test a second human write after the first turn and removal of the connection while waiting.

## Review a change in Agent Studio

On Desktop, write a draft through `page_proposal_create` and inspect the resulting diff and isolated preview in Studio. Scope it to the intended page and build target. List with `page_proposal_list` or reject with `page_proposal_decide`. The check uses the real Desktop `wm`, VFS and Wasm compiler: creating and rejecting a proposal leaves the live file unchanged.

Do not use the CLI tool's `accept` result as an authorization or atomic publication receipt. In this pin the tool writes the staged target to VFS and then records the WM decision; a rejected WM decision cannot undo a VFS write. Use native VFS policy (for example `adminPaths`) that protects the live path, and have an authorized publisher review the exact target, base and staged bytes before promotion. A changed tree needs new review; a build preview is not a release.

For Hosted MCP, use the routes returned in `computerRoutes` by `describe_application`. A tool route is not permission to send arbitrary commands, shell strings or SQL. For a declared `page_proc_deliver` route, preview the exact input first; commit with `preview: false` and a stable `operationId` if that participant is allowed. Confirm the delivery at the real topic and try a grant that lacks the route. Do not equate Agent Studio proposal acceptance, owner task completion, and transmission to a process.

## Run the checks

From a checkout with the pinned sibling dependencies installed, run
`npm run test:recipes -- run-mcp-agent-workflows`. See the [recipe check setup](../../guides/validation.md#run-the-checkpoint-backed-recipes) for the exact coverage and prerequisites.
