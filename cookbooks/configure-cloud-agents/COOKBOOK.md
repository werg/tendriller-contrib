---
id: "configure-cloud-agents"
title: "Configure account-owned cross-tendril Cloud Agents"
summary: "Run durable @earendil-works/pi-durable agents in SQLite-backed Durable Objects with Workers AI or encrypted BYOK keys, scoped per-tendril capabilities and trigger policies, and idempotent /_tendril/agents/cloud/:handle turns."
group: "Coordination and agents"
tags: ["agents", "cloud-agents", "pi-durable", "byok", "workers-ai", "multi-tendril"]
choices: ["Local workspace agent (tendril agent run) vs hosted Cloud Agent vs stateless Page AI Compute", "Hosted Workers AI models vs encrypted BYOK provider keys", "Per-attachment capabilities and trigger policy (owner_only, members, public_demo)"]
capabilities: ["Chronolog application session"]
evidence: "exercised"
related: ["add-page-ai-compute", "run-mcp-agent-workflows", "connect-resuming-agent", "coordinate-participants", "choose-page-governance"]
sources: ["tendriller-contrib:cookbooks/configure-cloud-agents/snippets/cloud-agent-client.ts", "tendriller:docs/design/CLOUD_AGENTS.md", "tendriller:docs/AI_COMPUTE.md", "tendriller:server/src/cloud-agents/service.ts", "tendriller:server/src/cloud-agents/routes.ts", "tendriller:server/src/cloud-agents/models.ts", "tendriller:server/src/cloud-agents/extension.ts", "tendriller:server/src/mcp-participant.ts", "tendriller:server/src/cloud-agents/types.ts", "tendriller:server/test/cloud-agent.public.test.ts", "tendriller:docs/PRICING.md"]
---

# Configure account-owned cross-tendril Cloud Agents

Use **Cloud Agents** when you want an always-available, crash-resilient AI
teammate owned by your Tendriller account that remembers multi-turn
conversations and operates across **one or more attached tendrils** with
Chronolog SQL and commands, Git source, Chronolog OS files and notebooks, and
Desktop tools—without keeping a laptop or local `tendril agent run` daemon
online. It runs no program of a page: there is no terminal, build or test tool
(use a local agent for those).

Cloud Agents run on **`@earendil-works/pi-durable`** and
**`@earendil-works/pi-ai`** inside dedicated SQLite-backed Cloudflare Durable
Objects (`CloudAgent`) with hibernation, DO alarms for multi-step resumption,
automatic context compaction, and a dedicated post-quantum identity
(ML-DSA-65 signing key + ML-KEM-768 wrap key, private seeds sealed at rest with
AES-256-GCM). This architecture replaces legacy single-turn `@cloud` coding on
Qwen2.5.

## Choose Cloud Agents vs local agents vs Page AI Compute

| Option | Runs where | Trust & Paranoid boundary | Best fit |
| --- | --- | --- | --- |
| **Local workspace agent** (`tendril agent run`) | Your laptop or server | Blind host; works on Paranoid pages | Full local codebase access, zero-trust/Paranoid pages, unlimited free local runs |
| **Durable Cloud Agent** (`/dashboard/cloud-agents`, `/_tendril/agents/cloud/:handle`) | Account-owned `CloudAgent` Durable Object (`pi-durable`) | Host-trusted (like hosted `/mcp`); **always disabled on Paranoid pages** | Persistent multi-turn assistant spanning multiple tendrils even when your laptop is asleep |
| **Stateless Page AI Compute** (`/_tendril/ai/*`, `@tendriller/kit/helpers/ai`) | Stateless Worker inference call | Host-trusted for submitted input only (never holds log keys); **always disabled on Paranoid pages** | In-page extraction, `decide` classifiers, `sqlite-vec` embeddings, audio STT, vision chat |

Keep Cloud Agents strictly opt-in. Never promise that a Cloud Agent runs on a
Paranoid page—the page refuses invocation and every agent tool call with
`403 paranoid_mode` (`GET /_tendril/agents/cloud` returns
`{ available: false, reason: 'paranoid_mode', agents: [] }`). An attachment
record may still exist; it grants nothing while the page is Paranoid.

## Step 1: Choose hosted Workers AI or save an encrypted BYOK key

Cloud Agents support two provider modes out of the box:

1. **Hosted Cloudflare Workers AI (`workers-ai`, included in Pro/Team):**
   - `@cf/openai/gpt-oss-120b` *(default — 128k context, coding & native tool calling)*
   - `@cf/qwen/qwen3-30b-a3b-fp8` *(fast Qwen3 MoE coding & tool use)*
   - `@cf/zai-org/glm-4.7-flash` *(low-latency agentic tool calling)*
   - `@cf/deepseek-ai/deepseek-r1-distill-qwen-32b` *(step-by-step reasoning)*
   - `@cf/meta/llama-4-scout-17b-16e-instruct` *(fast Llama 4 multimodal/general)*
   - Or any valid `@cf/...` / `@hf/...` Workers AI model identifier.
2. **Encrypted BYOK Keys (`/api/account/llm-keys`, 0 hosted AI units):**
   - Providers: `anthropic`, `openai`, `google`, `openrouter`,
     `cloudflare-ai-gateway`, and `openai-compatible` (Groq, Fireworks,
     Together, DeepSeek, Moonshot/Kimi, or an HTTPS gateway).
   - Keys are sealed at rest in D1 (`account_llm_keys`) with AES-256-GCM
     (AAD bound to `llm-key:<accountId>:<provider>`), unsealed only in DO RAM
     during turns, and never returned to browsers (listings return only a
     masked `key_hint` like `sk-ant-…4f2a`).
   - Custom `baseUrl` values must use `https://` and a public DNS name. The
     host's SSRF guard refuses every IP address literal, single-label names,
     `localhost`, `.local` and `.internal`.

```js
// Owner dashboard or authenticated account API call (Pro/Team/Self-Hosted):
await fetch('/api/account/llm-keys', {
  method: 'POST',
  credentials: 'same-origin',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    provider: 'anthropic',
    apiKey: 'sk-ant-...',
    label: 'Workspace Claude key',
  }),
});
```

## Step 2: Create the Cloud Agent with a descriptive handle

Manage agents at **`/dashboard/cloud-agents`** or via `POST /api/account/cloud-agents`
(`GET/PATCH/DELETE /api/account/cloud-agents/:id`). Choose a descriptive,
speakable lowercase handle (`^[a-z][a-z0-9_-]{1,31}$`)—generic placeholders
(`agent`, `default`, `unnamed`, `personal-agent`, `system`, `owner`, `guest`,
`admin`, `all`, `everyone`, `here`) are rejected (`400 reserved_handle`).

```js
const { agent } = await fetch('/api/account/cloud-agents', {
  method: 'POST',
  credentials: 'same-origin',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    handle: 'release-pilot',
    bio: 'Cross-tendril build, SQL, and review engineer',
    provider: 'workers-ai',
    modelId: '@cf/openai/gpt-oss-120b',
    thinkingLevel: 'low',
    maxTurns: 12,
    dailyTurnCap: 50,
    instructions: 'Inspect state with describe_application and query_sql before proposing edits.',
  }),
}).then(r => r.json());
```

`maxTurns` (1–30, default 12) bounds tool-calling rounds per invocation, and
`dailyTurnCap` (1–5,000, default 50) caps turns per UTC day per agent.

## Step 3: Attach across tendrils with least-privilege capabilities

One Cloud Agent can attach to many tendrils at once
(`POST /api/account/cloud-agents/:id/attachments`, detach via
`DELETE /api/account/cloud-agents/:id/attachments/:pageId`). Each attachment
independently sets its **capabilities** and **trigger policy**:

| Setting | Options | Default & recommendation |
| --- | --- | --- |
| `capabilities` | `read`, `write`, `os`, `source`, `desktop`, `publish`, `createPages` | Defaults enable `read`, `write`, `os`, `source`, `desktop` and keep **`publish: false`** and **`createPages: false`**. Grant read-only (`write: false`) on sensitive audit pages and `createPages` only where explicitly needed. `publish` guards changes to what the page serves; keep it off (the current tool set offers none). |
| `triggerPolicy` | `members`, `owner_only`, `public_demo` | Use `owner_only` for personal ops or high-privilege agents; `members` (default) for team workspaces; `public_demo` only on open-read public showcase pages with conservative caps. |

The agent has your reach only when you ask it. For a member or visitor it works
on the page they ask from and on no other, writes or publishes only where their
own role there allows it too, and creates no pages. Their conversations are kept
apart from yours: read them with `visitors=1` on the history route.

Once attached, the agent receives these tools, each scoped to its attachments
and checked against that attachment's capabilities via internal DO-to-DO RPC:

- **Cross-tendril & account:** `list_attached_tendrils`, `create_page` (when `createPages` is enabled), `describe_application`, `agents_list`
- **Chronolog state & SQL:** `query_application`, `query_sql`, `call_application_command`, `read_application_events`, `page_tool_run`
- **Chat & coordination:** `agent_feed`, `agent_message`
- **Chronolog OS files & notebooks (`os`):** `page_fs_read`, `page_fs_write`, `page_notebook_read`, `page_notebook_run`, `page_proc_debug`, `page_env_read`, `page_env_write`
- **Chronolog Desktop (`desktop`):** `desktop_snapshot`, `desktop_open_app`, `desktop_draw_excalidraw`
- **Self-hosted Git source (`source`):** `source_refs`, `source_branches`, `source_tree`, `source_read`, `source_log`, `source_diff`, `source_commit`, `source_publication`
- **External OAuth:** `list_external_connections`

Nothing that runs a program of the page is offered (a shell, builds or tests):
only a device of the page's own runs those.

## Step 4: Invoke idempotently from a page (`/_tendril/agents/cloud/:handle`)

The [cloud-agent-client.ts](snippets/cloud-agent-client.ts) snippet provides
a runnable browser helper with offline-safe discovery, stable `requestId`
idempotency, conflict/pending handling, and reconnection recovery. Its
deterministic tests live in [cloud-agent-client.test.ts](checks/cloud-agent-client.test.ts).

```js
import { createCloudAgentClient } from './snippets/cloud-agent-client.ts';

const cloud = createCloudAgentClient();
const status = await cloud.list();
if (!status.available) {
  // Show honest unavailable state (offline, paranoid_mode, participant_required, no_cloud_agent_attached).
} else {
  const requestId = crypto.randomUUID();
  const turn = await cloud.invoke({
    handle: 'release-pilot',
    room: 'main',
    requestId,
    text: '@release-pilot Compare open issues across both attached tendrils.',
  });
  // If the connection drops before the HTTP reply returns, reconcile using the EXACT same requestId:
  // const recovered = await cloud.reconcile({ handle: 'release-pilot', requestId });
}
```

Retaining the original `requestId` across retries is critical:

- Re-sending the same `(agent, requestId)` with the same prompt returns the
  cached completed reply without re-invoking the model or double-billing.
- Re-using a `requestId` with a different prompt fails explicitly with
  `409 request_conflict`.
- If the turn is still executing inside the `CloudAgent` Durable Object, both
  `POST` and `GET ?requestId=...` return `409 request_pending` with
  `Retry-After` so the UI can poll `reconcile()` calmly instead of spawning a
  duplicate turn.

Owners can also run direct turns, inspect durable SQLite transcripts, or reset
a room conversation via the account API:
- `POST /api/account/cloud-agents/:id/prompt`
- `GET /api/account/cloud-agents/:id/history?pageId=...&room=main&limit=40`
- `POST /api/account/cloud-agents/:id/reset`

## Plans and cost-safe metering

Cloud Agents and [Page AI Compute](../add-page-ai-compute/COOKBOOK.md) share
one monthly hosted AI units pool (`usage_periods.cloud_agent_turns`), with
hosted units scaled proportionally so worst-case Workers AI COGS stays
`<= $0.008` per unit:

| Plan | Cloud Agents | Hosted AI units / mo (Workers AI) | BYOK provider keys | Opt-in PAYG overage |
| --- | --- | --- | --- | --- |
| **Free ($0)** | 0 *(public demo preview where enabled; local `tendril agent run` always free)* | 0 *(3/day on public demo pages)* | — | Off |
| **Pro ($12/mo · $120/yr)** | **3** agents | **500** units/mo | **Unlimited (0 hosted units)** | $2 / 100 units |
| **Team ($49/mo · $480/yr)** | **15** agents | **2,500** units/mo | **Unlimited (0 hosted units)** | $1.50 / 100 units |
| **Self-Hosted ($0 OSS)** | Unlimited | Unlimited (your CF AI) | Unlimited | None |

## Verify the failure boundaries

| Scenario | Expected observation |
| --- | --- |
| Page is in Paranoid mode | `GET /_tendril/agents/cloud` returns `{ available: false, reason: 'paranoid_mode', agents: [] }`; `POST` fails with `403 paranoid_mode`. |
| Unpermitted caller invokes an `owner_only` or `members` agent | `POST /_tendril/agents/cloud/:handle` returns `403 participant_required`; `GET` hides the restricted agent from non-permitted callers. |
| Agent attempts a tool on an unattached tendril | Tool returns `403 tendril_not_attached` and instructs the model to call `list_attached_tendrils`. |
| Network drops mid-turn and client retries with same `requestId` | Returns `409 request_pending` while running, then returns the exact cached completed result with zero duplicate model calls or extra unit charges. |
| Client sends a different prompt under an existing `requestId` | Rejected with `409 request_conflict`; original result is untouched. |
| Agent reaches `dailyTurnCap` | Returns `429 daily_turn_cap_exceeded`; owner can raise the cap or wait for UTC midnight. The same code is returned while three turns of the agent are already running. |
| Reserved handle (`agent`, `default`, `personal-agent`) submitted | Rejected with `400 reserved_handle`. |
| Private or HTTP BYOK `baseUrl` (`http://...`, `127.0.0.1`, `169.254.169.254`, `10.0.0.1`) submitted | Rejected with `400 invalid_base_url` before storage. |

See [checks/README.md](checks/README.md) for what the local deterministic
suite checks versus live Durable Object tests in `server/test/cloud-agent.public.test.ts`.
