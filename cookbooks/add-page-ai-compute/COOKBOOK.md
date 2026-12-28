---
id: "add-page-ai-compute"
title: "Add stateless Page AI Compute to a Tendril"
summary: "Use opt-in /_tendril/ai/* via @tendriller/kit/helpers/ai for structured JSON extraction, decision routing, image generation saved to Chronolog CAS, sqlite-vec embeddings, streaming chat, and speech transcription—with honest offline fallback, reviewed-input UX, and BYOK or cost-proportional Workers AI metering."
group: "Data and state"
tags: ["ai", "compute", "byok", "workers-ai", "sqlite-vec", "cas", "offline"]
choices: ["Local peer inference vs stateless Page AI Compute vs durable Cloud Agents", "Hosted Workers AI shared units vs encrypted BYOK keys (0 hosted units)", "Caller policy (owner_only, members, visitors) and daily circuit breaker"]
capabilities: ["application content", "durable commands"]
evidence: "exercised"
related: ["configure-cloud-agents", "build-local-hybrid-memory", "capture-reviewed-evidence", "store-lazy-peer-media", "choose-page-governance"]
sources: ["tendriller-contrib:cookbooks/add-page-ai-compute/snippets/page-ai-flows.ts", "tendriller:docs/tutorial/shared/helpers/ai.ts", "tendriller:docs/AI_COMPUTE.md", "tendriller:server/src/page-ai/service.ts", "tendriller:server/src/page-ai/compute.ts", "tendriller:server/src/page-ai/pricing.ts", "tendriller:server/src/page-ai/types.ts", "tendriller:server/test/page-ai.public.test.ts", "tendriller:docs/PRICING.md"]
---

# Add stateless Page AI Compute to a Tendril

Use stateless **Page AI Compute** (`/_tendril/ai/*`) when browser page code needs
single-shot AI primitives—structured JSON extraction, rubric or routing decisions,
image generation, dense vector embeddings for `sqlite-vec`, streaming chat, or
speech-to-text transcription—without running a local inference process or spinning
up a persistent agent conversation.

Page AI Compute is **opt-in per tendril** (off by default on every page) and
**always disabled on Paranoid pages**. Ordinary local authoring, reading, and
Chronolog sync never depend on it. Every UI built on top of `/_tendril/ai/*`
must degrade cleanly offline, keep AI output as an editable suggestion until the
person confirms, and commit accepted results through ordinary declared Chronolog
commands and `session.content`.

## Choose the right AI tier first

Tendriller offers three distinct AI execution tiers with different privacy,
lifetime, and cost boundaries:

| Tier | Best for | Privacy & Paranoid | Plan & metering |
| --- | --- | --- | --- |
| **Local Peer Inference** (`servePeerInference` / `media/inference-client.ts`) | Private-device or zero-trust inference using a participant's own machine or local Ollama/API keys | Blind host; works on Paranoid pages | Free forever on every plan (0 host units) |
| **Stateless Page AI Compute** (`/_tendril/ai/*`, `@tendriller/kit/helpers/ai`) | Single-shot JSON extraction, `decide` classifiers, image generation, `sqlite-vec` embeddings, audio STT, and stateless chat | Host-trusted for the submitted prompt/input bytes only (never receives log keys); **always off on Paranoid pages** | Pro (500 hosted units/mo), Team (2,500/mo), Self-Hosted (unlimited); **0 hosted units with encrypted BYOK keys** |
| **Durable Cloud Agents** (`pi-durable`, `/_tendril/agents/cloud/:handle`) | Multi-turn autonomous workflows with Chronolog SQL, Git source, Wasm OS terminal, and Desktop tools across tendrils | Host-trusted (like hosted `/mcp`); **always off on Paranoid pages** | Pro (3 agents), Team (15 agents), Self-Hosted (unlimited); shares the same monthly hosted AI units pool + **0 hosted units for BYOK** |

Choose **Local Peer Inference** when data must never cross the host or the page
runs in Paranoid mode. Choose **Stateless Page AI Compute** when the browser
itself wants fast, harness-independent AI helpers without a resident agent loop.
Choose **[Durable Cloud Agents](../configure-cloud-agents/COOKBOOK.md)** when an
agent must maintain multi-turn transcripts and invoke Chronolog tools across
one or more tendrils.

## Enable, scope, and cap Page AI Compute

Page AI Compute is configured per owned tendril at **`/dashboard/cloud-agents`**
or through the owner REST API (`PUT /api/account/page-ai/:pageId`,
`GET /api/account/page-ai`, `DELETE /api/account/page-ai/:pageId`). Where a host
exposes an owner-approved `account_action` (such as `page.ai.configure`), agents
may propose the change for one-click owner approval rather than silently
enabling compute.

```json
{
  "enabled": true,
  "provider": "workers-ai",
  "callerPolicy": "owner_only",
  "dailyUnitCap": 50,
  "allowModelOverride": true,
  "tasks": {
    "chat": true,
    "decide": true,
    "image": true,
    "embed": true,
    "audio": true
  }
}
```

Choose three settings deliberately before turning it on:

1. **Provider & BYOK fallback:** Select `workers-ai` (included in Pro/Team) or
   an account BYOK provider (`anthropic`, `openai`, `google`, `openrouter`,
   `cloudflare-ai-gateway`, `openai-compatible`) whose key is sealed at rest
   with AES-256-GCM at `/api/account/llm-keys`. BYOK calls consume **0 hosted
   AI units**. If your selected BYOK provider does not natively serve a
   non-chat task (for example, Anthropic for `image`, `embed`, or `audio`),
   Tendriller automatically routes that task to Cloudflare Workers AI using
   your hosted units pool (unless you disable that task in `tasks`).
2. **Caller policy:** Start at **`owner_only`** (the default). Widen to
   **`members`** for trusted team pages, and use **`visitors`** only on public
   pages paired with a tight `dailyUnitCap` and narrowed `tasks`.
3. **Daily circuit breaker (`dailyUnitCap`, 1–10,000, default 50):** Enforced
   atomically in D1 (`page_ai_usage_daily`) with pre-flight reservation and
   post-call reconciliation. Even BYOK calls count at least 1 unit against the
   daily cap so a broken client retry loop cannot burn an owner's API balance.

### Cost-proportional hosted metering

Hosted Workers AI calls draw from the account's shared monthly AI units pool
(Pro: **500 units/mo**, optional PAYG **$2 / 100 units**; Team: **2,500
units/mo**, optional PAYG **$1.50 / 100 units**; Free: **0**; Self-Hosted:
**unlimited**). Each billed unit caps Workers AI COGS at **`<= $0.008`**:

| Task | Default Workers AI model | Typical hosted units | BYOK options (0 hosted units) |
| --- | --- | --- | --- |
| `chat` / `json` / vision | `@cf/openai/gpt-oss-120b` | 1 unit (scales proportionally for huge contexts) | `claude-sonnet-4-6`, `gpt-5.4-mini`, `gemini-2.5-flash`, OpenRouter, custom HTTPS |
| `decide` | `@cf/zai-org/glm-4.7-flash` | 1 unit | Any BYOK chat provider |
| `image` | `@cf/black-forest-labs/flux-1-schnell` | 1 unit (`@cf/leonardo/lucid-origin`: 2 units) | OpenAI `gpt-image-1` or OpenAI-compatible |
| `embed` | `@cf/baai/bge-m3` (1024-dim; or `bge-small-en-v1.5` 384-dim) | 1 unit (1–32 texts, up to 8,192 chars each) | OpenAI `text-embedding-3-small`, OpenRouter, OpenAI-compatible |
| `audio` (`transcribe`) | `@cf/openai/whisper-large-v3-turbo` | 1 unit (up to 10 MiB payload) | OpenAI `gpt-4o-mini-transcribe` or OpenAI-compatible |

## Probe availability and degrade honestly offline

Import `createPageAi` from `@tendriller/kit/helpers/ai` and check `ai.status()`
before enabling AI controls. `ai.status()` calls `GET /_tendril/ai` and **never
throws on network failure**—offline browsers receive
`{ available: false, reason: 'offline' }`.

```js
import { createPageAi } from '@tendriller/kit/helpers/ai';
import { probePageAi } from './snippets/page-ai-flows.ts';

const ai = createPageAi();
const state = await probePageAi(ai);
if (!state.available) {
  // Keep manual editing, local search, and Chronolog Save fully usable.
  renderAiBanner(state.message);
}
```

Distinguish the returned `reason` cleanly in the UI rather than showing a generic
error:

- `offline`: "Working offline — local editing and Save remain available; AI helpers resume when reconnected."
- `disabled`: "Page AI Compute is off for this page. The owner can enable it at `/dashboard/cloud-agents`."
- `paranoid_mode`: "Paranoid mode is on — hosted AI compute is disabled by design. Use local editing or local peer inference."
- `caller_not_permitted`: "AI helpers on this page are restricted by the owner's caller policy."
- `premium_required` / `unclaimed_page`: Explain the plan/claim boundary and keep manual flows working.

## Runnable patterns for all five AI primitives

The [page-ai-flows.ts](snippets/page-ai-flows.ts) module packages five
adaptable client wrappers around `createPageAi()` with bounded sizes,
`AbortSignal` cancellation, honest draft separation, and fallback behavior. Its
deterministic unit suite lives in [page-ai-flows.test.ts](checks/page-ai-flows.test.ts).

### 1. Structured JSON extraction into a reviewed draft

Use `ai.json({ prompt, schema, system })` to extract structured fields from
pasted text; for an inline image, pass `messages` with an `image_url` part
holding a `data:image/...` URL instead of `prompt`. The parsed object is the
reply's `json` field. Never pipe raw model JSON straight into a Chronolog mutation without
showing the extracted fields to the person first:

```js
const extracted = await ai.json({
  system: 'Extract line items and totals from the receipt.',
  prompt: pastedReceiptText,
  schema: {
    type: 'object',
    properties: {
      merchant: { type: 'string' },
      totalCents: { type: 'integer' },
      currency: { type: 'string' },
    },
    required: ['merchant', 'totalCents'],
  },
});
// Populate an editable draft form; only submit session.command(..., { operationId })
// after the person reviews and clicks Save.
```

### 2. Decision and classifier routing (`ai.decide`)

Use `ai.decide` for structured `choice`, `bool`, or `score` triage—either a
single question (`{ input, question, options }`) or a multi-question map of up
to 16 keys. `triageWithConfidence` in [page-ai-flows.ts](snippets/page-ai-flows.ts)
splits confident suggestions from low-confidence items that require explicit
human selection:

```js
import { triageWithConfidence } from './snippets/page-ai-flows.ts';

const triage = await triageWithConfidence(ai, {
  input: reportText,
  minConfidence: 0.75,
  questions: {
    urgency: { type: 'choice', instructions: 'Classify urgency', options: ['low', 'normal', 'urgent'] },
    needsReply: { type: 'bool', instructions: 'Does the author expect a direct reply?' },
    clarity: { type: 'score', instructions: 'Rate report clarity 0–10', min: 0, max: 10 },
  },
});
// triage.accepted holds high-confidence suggestions; triage.needsReview lists uncertain keys.
```

### 3. Generate an image and commit it to Chronolog CAS

`ai.image()` returns `{ mimeType, imageBase64, dataUrl, width, height, unitsCharged }`.
Never store base64 image blobs inside a Chronolog command payload. Instead,
decode the bytes, stage them into the page log's immutable CAS with
`session.content.stage({ bytes, mediaType })` and `upload.write(index, chunk)`
(64 KiB per chunk, the last one shorter), preview the candidate, and let the
person choose **Keep** (commit + submit the compact `contentRef` through a
declared command) or **Discard** (`upload.discard()`).

```js
import { generateAndStageImage } from './snippets/page-ai-flows.ts';

const candidate = await generateAndStageImage(ai, session, {
  prompt: 'Minimalist botanical diagram of a sprouting tendril',
  width: 512,
  height: 512,
  steps: 4,
});
previewImg.src = candidate.previewDataUrl;

saveButton.onclick = async () => {
  const ref = await candidate.commit();
  await session.command('attachCover', { ref, prompt: candidate.prompt }, { operationId });
};
discardButton.onclick = () => candidate.discard();
```

See [Keep attachments available across devices](../store-lazy-peer-media/COOKBOOK.md)
for retention and lazy-fetch rules on the committed `contentRef`.

### 4. Dense embeddings for `sqlite-vec` hybrid search

`ai.embed(texts)` accepts 1–32 non-empty strings (at most 8,192 chars each) and
returns `{ dimensions, embeddings, model, provider, isByok, unitsCharged }`.
`embedBatchForHybridSearch` chunks larger arrays into `<= 32`-item batches and
falls back to a deterministic local embedder (such as `embedTextLocal` from
[local hybrid memory](../build-local-hybrid-memory/COOKBOOK.md)) whenever Page
AI is offline or capped, recording `source: 'page-ai'` vs `'local-fallback'` and
the `model` name beside every vector so mixed-model distances are never confused.

Always ensure the `vec0(embedding float[D])` table dimension matches the chosen
embedding model (or keep a separate vector table per model/dimension) and update
base rows, FTS5, and `vec0` inside one atomic `chronolog/sql` transaction.

### 5. Streaming chat and audio transcription

- **Streaming chat (`streamOrCompleteChat`):** `ai.chatStream(input, onEvent)`
  posts to `/_tendril/ai/chat` with `stream: true` and reports `start`,
  `thinking`, `delta` and `done` events; an `error` event rejects the call. Put
  only `delta` text into a local view buffer, and cancel with an
  `AbortController` on Stop or route change. Keep partial streamed output out of
  durable Chronolog state until the person explicitly saves or pins a result.
- **Audio transcription (`transcribeToReviewedDraft`):** Capture audio using
  bounded `MediaRecorder` limits (see [capture reviewed evidence](../capture-reviewed-evidence/COOKBOOK.md)),
  enforce the 10 MiB payload limit before posting, call `ai.transcribe(blob, { mimeType, language })`,
  and drop the transcript into an editable draft box so the person can correct
  misheard names or numbers before submitting.

## Verify the failure boundaries

| Scenario | Expected observation |
| --- | --- |
| Browser goes offline | `ai.status()` resolves `{ available: false, reason: 'offline' }` without throwing; local edits, local search, and Chronolog Save keep working. |
| Page AI Compute disabled on tendril | `GET /_tendril/ai` returns `{ available: false, reason: 'disabled' }`; `POST` returns `404 page_ai_disabled`. |
| Owner turns on Paranoid mode | `GET /_tendril/ai` immediately returns `{ available: false, reason: 'paranoid_mode' }`; `POST` returns `403 paranoid_mode`. |
| Non-owner calls an `owner_only` page | `GET /_tendril/ai` returns `{ available: false, reason: 'caller_not_permitted' }`; `POST` returns `403 caller_not_permitted`. |
| Daily circuit breaker reached | `POST` returns `429 page_ai_daily_cap_exceeded` with `resetsAt` and `Retry-After`; the page preserves unsent drafts and switches to manual/local fallback. |
| Monthly hosted AI units exhausted | `POST` returns `429 quota_exceeded` (`quota: 'cloud_agent_turns'`) with `localAlternative`; switching the page to a saved BYOK key resumes at 0 hosted units. |
| User discards a generated image | `candidate.discard()` discards staged CAS bytes; no command or orphan reference is written to the log. |
| Model returns malformed JSON | Host returns `502 invalid_json_output` and refunds the pre-flight daily reservation; UI keeps the person's input text for manual entry or retry. |
| User cancels mid-stream or navigates away | `AbortController.abort()` terminates the HTTP request; no partial tokens mutate durable state. |

See [checks/README.md](checks/README.md) for what the deterministic suite in this
cookbook verifies versus live host tests in `server/test/page-ai.public.test.ts`.
