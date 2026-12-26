---
id: "build-local-hybrid-memory"
title: "Build local-first encrypted AI memory and hybrid search"
summary: "Combine chronolog-db FTS5 full-text search, sqlite-vec vector similarity, and write RLS inside Merkle-paged CAS for zero-infrastructure offline semantic search."
group: "Make sense of information"
tags: ["search", "memory", "sqlite-vec", "fts5", "ai", "sql"]
choices: ["Deterministic local embeddings vs Page AI Compute embeddings vs local-agent enrichment", "Hybrid RRF fusion vs keyword-only or semantic-only ranking", "Author-owned RLS vs shared collaborative memory grants"]
capabilities: []
evidence: "explained"
related: ["add-page-ai-compute", "choose-data-model", "run-a-peer-application"]
sources: ["tendriller:docs/STATE_MODELS.md"]
---

# Build local-first encrypted AI memory and hybrid search

With Chronolog's `chronolog-db` (`sqlite-cas.wasm` compiled with both **FTS5** and **`sqlite-vec`**), an application or AI assistant does not need a hosted vector database or separate search cluster. Full-text indexes (`CREATE VIRTUAL TABLE ... USING fts5(...)`) and vector indexes (`CREATE VIRTUAL TABLE ... USING vec0(embedding float[D])`) live inside the exact same encrypted, 4 KiB Merkle-paged CAS database that browsers, local agents and opt-in Hosted MCP sync through the page's log service and replay to the same state.

## Choose an embedding strategy honestly

1. **Deterministic local hashing embeddings (`embedTextLocal`):** The starter helper `shared/helpers/hybrid-memory.mjs` produces L2-normalized word-token + character-trigram vectors with zero external APIs, zero model downloads, and bit-exact determinism across browsers, Node, and Cloudflare Workers. Works offline and in Paranoid mode.
2. **Opt-in stateless Page AI Compute (`ai.embed` via `/_tendril/ai/embed`):** On Pro, Team, or Self-Hosted non-Paranoid pages with Page AI enabled, browsers can call `createPageAi().embed(texts)` (`@cf/baai/bge-m3` 1024-dim, `@cf/baai/bge-small-en-v1.5` 384-dim, or BYOK OpenAI `text-embedding-3-small` at 0 hosted units) in batches of up to 32 strings and fall back to `embedTextLocal` whenever offline or capped. See [Add stateless Page AI Compute](../add-page-ai-compute/COOKBOOK.md).
3. **Agent or local-model enrichment (`upsertEmbedding`):** When higher-precision semantic recall matters on a Paranoid page or without hosted compute, let a local agent (Ollama, OpenAI, or browser WebGPU model) compute semantic vectors and write them back via a normal signed transaction. Keep the `embed_model` column visible so people know which notes are locally indexed vs model-enriched, and keep each `vec0` table matched to one vector dimension.

## Keep FTS5, `sqlite-vec`, and base tables atomic

Always update `memories`, `memories_fts`, and `memories_vec` in the same `chronolog/sql` transaction so an interrupted write or late-arriving operation never leaves stale search entries behind. Assign a deterministic `row_seq` column to join `vec0`'s integer `rowid` back to your stable string `id`, and delete any prior `memories_vec` row before inserting on upsert.

## Fuse rankings with Reciprocal Rank Fusion (RRF)

Combine BM25 lexical hits (`bm25(memories_fts)`) and `sqlite-vec` nearest-neighbor distances with RRF (`1 / (60 + lexRank) + 1 / (60 + vecRank)`). Quote user search tokens safely before passing them to `MATCH` so punctuation or operators never throw SQLite syntax errors, and offer an explicit mode selector (**Hybrid**, **Keyword**, **Semantic**) so users can inspect why a result matched. Always `LIMIT` each ranked list (top-k) and the fused result: a query result is one VM value of at most 16,384 JSON nodes, so returning every memory fails once the collection grows past a few thousand rows.

## Protect memory integrity with `chronolog/rls`

Install Postgres-style write RLS triggers (`NEW.author = actor()`, `OLD.author = actor() OR EXISTS (SELECT 1 FROM memory_grants WHERE grantee = actor())`) so every contributor or specialist agent can add memories without overwriting someone else's notes unless explicitly granted.

## Verify

1. Initialize the `knowledge` starter template and insert several notes offline.
2. Verify hybrid, keyword-only, and semantic-only queries return deterministic rankings, and that punctuation-heavy queries (`c++: "foo-bar"*`) never error.
3. Have a second non-granted writer attempt to edit or delete the first author's memory and confirm `rls_denied:memories:update` / `rls_denied:memories:delete`.
4. Replay the same operations in out-of-order author-time sequence across two independent peers and verify identical `dbRoot` hashes.
