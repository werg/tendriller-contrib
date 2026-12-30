# Page AI Compute deterministic checks

`npm test` runs `page-ai-flows.test.ts` locally with fake `createPageAi()`
fixtures.

## What this establishes

- `probePageAi` degrades honestly on `offline`, `disabled`, `paranoid_mode`,
  `caller_not_permitted`, and unknown unavailable reasons without throwing, and
  reports only the active tasks (`chat`, `decide`, `embed`, `audio`).
- `triageWithConfidence` partitions high-confidence `decide` answers from
  low-confidence items requiring human review.
- `embedBatchForHybridSearch` validates string inputs, splits batches at `<= 32`
  texts, enforces the 8,192-character text limit, and falls back to local
  deterministic embeddings with explicit `source: 'local-fallback'` metadata.
- `streamOrCompleteChat` collects the `delta` events of `ai.chatStream` (never
  `thinking` text), rejects on a stream error, and uses the JSON reply of
  `ai.chat()` where a client has no streaming method.
- `transcribeToReviewedDraft` rejects audio above 10 MiB before upload and
  returns an editable draft rather than auto-submitting a command.

## What requires a live host check

Account plan entitlements, D1 daily circuit-breaker atomicity, Workers AI
cost-proportional unit accounting, encrypted BYOK key unsealing, caller-policy
enforcement, and live Paranoid-mode refusal are verified in core's
`server/test/page-ai.public.test.ts` against the Worker runtime.
