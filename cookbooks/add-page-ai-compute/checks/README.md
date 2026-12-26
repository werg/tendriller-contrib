# Page AI Compute deterministic checks

`npm test` runs `page-ai-flows.test.mjs` locally with fake `createPageAi()` and
`session.content.stage` fixtures.

## What this establishes

- `probePageAi` degrades honestly on `offline`, `disabled`, `paranoid_mode`, and
  `caller_not_permitted` without throwing.
- `triageWithConfidence` partitions high-confidence `decide` answers from
  low-confidence items requiring human review.
- `generateAndStageImage` chunks decoded bytes at `<= 64 KiB`, discards staged
  bytes cleanly on cancel, and commits exact bytes only on explicit confirmation.
- `embedBatchForHybridSearch` splits batches at `<= 32` texts, enforces the
  8,192-character text limit, and falls back to local deterministic embeddings
  with explicit `source: 'local-fallback'` metadata.
- `streamOrCompleteChat` consumes SSE `text/event-stream` deltas when exposed by
  the host/kit and falls back cleanly to standard JSON `ai.chat()`.
- `transcribeToReviewedDraft` rejects audio above 10 MiB before upload and
  returns an editable draft rather than auto-submitting a command.

## What requires a live host check

Account plan entitlements, D1 daily circuit-breaker atomicity, Workers AI
cost-proportional unit accounting, encrypted BYOK key unsealing, caller-policy
enforcement, and live Paranoid-mode refusal are verified in core's
`server/test/page-ai.public.test.ts` against the Worker runtime.
