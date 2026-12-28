// Adaptable browser helpers wrapping `@tendriller/kit/helpers/ai` (`createPageAi`).
// Keeps AI output as reviewable local drafts, stages generated images into Chronolog
// CAS in bounded 64 KiB chunks, batches embeddings for sqlite-vec, and degrades
// cleanly offline or when Page AI Compute is disabled / in Paranoid mode.
import type { createPageAi, PageAiImageInput } from '@tendriller/kit/helpers/ai';

/** The `session.content.stage` chunk size: every chunk but the last is exactly this long. */
const CAS_CHUNK_BYTES = 64 * 1024;
const MAX_EMBED_BATCH = 32;
const MAX_EMBED_CHARS = 8_192;
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

export type PageAiClient = ReturnType<typeof createPageAi>;

export interface StagedContentUpload<Reference> {
  write(index: number, bytes: Uint8Array): Promise<void>;
  commit(): Promise<Reference>;
  discard(): Promise<void>;
}

/** The part of a page session that stores bytes. */
export interface ContentStagingSession<Reference> {
  content: {
    stage(options: { bytes: number; mediaType?: string }): Promise<StagedContentUpload<Reference>>;
  };
}

const UNAVAILABLE_MESSAGES: Readonly<Record<string, string>> = Object.freeze({
  offline: 'Working offline — local editing and Save remain available; AI helpers resume when reconnected.',
  disabled: 'Page AI Compute is disabled on this page. The owner can enable it at /dashboard/cloud-agents.',
  paranoid_mode: 'Paranoid mode is active — hosted AI compute is disabled by design.',
  caller_not_permitted: 'AI helpers on this page are restricted by the owner’s caller policy.',
  premium_required: 'Page AI Compute requires a Pro, Team, or Self-Hosted plan.',
  unclaimed_page: 'Claim this page before enabling Page AI Compute.',
});

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown): string | null => typeof value === 'string' ? value : null;
const count = (value: unknown): number => typeof value === 'number' ? value : 0;

/** Who served a result and what it cost. */
function billing(result: unknown) {
  const res = record(result);
  return {
    unitsCharged: count(res.unitsCharged),
    model: text(res.model),
    provider: text(res.provider),
    isByok: Boolean(res.isByok),
  };
}

/**
 * Probe `GET /_tendril/ai` via `createPageAi().status()` and return normalized UI state.
 * Never throws when offline or unreachable.
 */
export async function probePageAi(ai: Pick<PageAiClient, 'status'>, opts: { signal?: AbortSignal } = {}) {
  let raw: Record<string, unknown>;
  try {
    raw = record(await ai.status(opts));
  } catch {
    raw = { available: false, reason: 'offline' };
  }
  if (raw.available !== true) {
    const reason = text(raw.reason) ?? 'unavailable';
    return {
      available: false,
      reason,
      message: UNAVAILABLE_MESSAGES[reason] ?? `AI helpers are currently unavailable (${reason}).`,
      tasks: { chat: false, decide: false, image: false, embed: false, audio: false },
      remainingToday: 0,
      dailyUnitCap: 0,
      isByok: false,
      provider: null,
      callerPolicy: text(raw.callerPolicy),
    };
  }
  const tasks = record(raw.tasks);
  return {
    available: true,
    reason: 'ready',
    message: raw.isByok
      ? `AI helpers ready (${String(raw.provider)}, BYOK · 0 hosted units).`
      : `AI helpers ready (${String(raw.provider)} · ${count(raw.remainingToday)} daily units left).`,
    tasks: {
      chat: Boolean(tasks.chat),
      decide: Boolean(tasks.decide),
      image: Boolean(tasks.image),
      embed: Boolean(tasks.embed),
      audio: Boolean(tasks.audio),
    },
    remainingToday: count(raw.remainingToday),
    dailyUnitCap: count(raw.dailyUnitCap),
    isByok: Boolean(raw.isByok),
    provider: text(raw.provider),
    callerPolicy: text(raw.callerPolicy) ?? 'owner_only',
  };
}

export interface TriageParams {
  input: unknown;
  questions?: Record<string, Record<string, unknown>>;
  question?: string;
  options?: string[] | Record<string, string>;
  type?: 'choice' | 'bool' | 'score';
  minConfidence?: number;
  signal?: AbortSignal;
}

/**
 * Run structured `ai.decide()` and partition high-confidence suggestions from
 * uncertain items that must stay in manual review. Never commits a Chronolog command.
 */
export async function triageWithConfidence(ai: Pick<PageAiClient, 'decide'>, params: TriageParams) {
  const minConfidence = typeof params.minConfidence === 'number'
    ? Math.max(0, Math.min(1, params.minConfidence))
    : 0.75;
  const payload: Record<string, unknown> = { input: params.input };
  if (params.questions) payload.questions = params.questions;
  else {
    payload.question = params.question;
    if (params.options) payload.options = params.options;
    if (params.type) payload.type = params.type;
  }

  const res = record(await ai.decide(payload, params.signal ? { signal: params.signal } : undefined));
  const answers: Record<string, unknown> = res.answers
    ? record(res.answers)
    : res.decision ? { decision: res.decision } : {};

  const accepted: Record<string, Record<string, unknown>> = Object.create(null);
  const needsReview: string[] = [];
  for (const [key, entry] of Object.entries(answers)) {
    const answer = record(entry);
    if (count(answer.confidence) >= minConfidence) accepted[key] = answer;
    else needsReview.push(key);
  }
  return { accepted, needsReview, answers, ...billing(res) };
}

export function decodeBase64ToBytes(raw: string): Uint8Array {
  const cleaned = raw.startsWith('data:') && raw.includes(',')
    ? raw.slice(raw.indexOf(',') + 1)
    : raw;
  const bin = atob(cleaned.replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/**
 * Generate an image via `ai.image()`, stage its bytes into Chronolog CAS in
 * 64 KiB chunks, and return an explicit `commit` / `discard` review handle.
 * Nothing is committed until the person confirms.
 */
export async function generateAndStageImage<Reference>(
  ai: Pick<PageAiClient, 'image'>,
  session: ContentStagingSession<Reference>,
  params: PageAiImageInput & { readonly signal?: AbortSignal },
) {
  const { signal, ...input } = params;
  const prompt = String(input.prompt ?? '').trim();
  if (!prompt || prompt.length > 2_000) {
    throw new RangeError('Image prompt must be 1–2000 characters.');
  }
  const res = record(await ai.image({ ...input, prompt }, signal ? { signal } : undefined));

  const declared = text(res.mimeType);
  const mimeType = declared?.startsWith('image/') ? declared : 'image/png';
  const base64 = text(res.imageBase64) ?? '';
  if (!base64) throw new Error('Page AI image response did not include imageBase64.');
  const bytes = decodeBase64ToBytes(base64);
  if (bytes.byteLength === 0) throw new Error('Generated image payload was empty.');

  const upload = await session.content.stage({ bytes: bytes.byteLength, mediaType: mimeType });
  try {
    for (let offset = 0; offset < bytes.byteLength; offset += CAS_CHUNK_BYTES) {
      if (signal?.aborted) throw new Error('Image staging aborted.');
      await upload.write(offset / CAS_CHUNK_BYTES, bytes.subarray(offset, offset + CAS_CHUNK_BYTES));
    }
  } catch (err) {
    await upload.discard();
    throw err;
  }

  let settled = false;
  return Object.freeze({
    prompt,
    mimeType,
    byteLength: bytes.byteLength,
    width: typeof res.width === 'number' ? res.width : (input.width ?? 1024),
    height: typeof res.height === 'number' ? res.height : (input.height ?? 1024),
    previewDataUrl: text(res.dataUrl) ?? `data:${mimeType};base64,${base64}`,
    ...billing(res),
    async commit(): Promise<Reference> {
      if (settled) throw new Error('Staged image candidate was already committed or discarded.');
      settled = true;
      return upload.commit();
    },
    async discard(): Promise<void> {
      if (settled) return;
      settled = true;
      await upload.discard();
    },
  });
}

export interface EmbedBatchOptions {
  maxBatchSize?: number;
  model?: string;
  provider?: string;
  fallbackEmbed?: (text: string) => number[];
  fallbackModelName?: string;
  signal?: AbortSignal;
}

/**
 * Compute embeddings in bounded batches (`<= 32` texts, `<= 8,192` chars each)
 * for `sqlite-vec` hybrid search. When Page AI is unavailable or rate-limited
 * and a `fallbackEmbed` function is supplied, returns local fallback vectors
 * labeled honestly with `source: 'local-fallback'`.
 */
export async function embedBatchForHybridSearch(
  ai: Pick<PageAiClient, 'embed'>,
  texts: readonly string[],
  opts: EmbedBatchOptions = {},
) {
  if (!Array.isArray(texts) || texts.length === 0) {
    throw new RangeError('Provide at least one non-empty string to embed.');
  }
  const clean = texts.map((t: unknown, index) => {
    const trimmed = String(t ?? '').trim();
    if (!trimmed) throw new RangeError(`Text at index ${index} must be non-empty.`);
    if (trimmed.length > MAX_EMBED_CHARS) {
      throw new RangeError(`Text at index ${index} exceeds ${MAX_EMBED_CHARS} characters.`);
    }
    return trimmed;
  });

  const batchSize = Math.max(1, Math.min(MAX_EMBED_BATCH, Math.floor(opts.maxBatchSize ?? MAX_EMBED_BATCH)));
  const embeddings: number[][] = [];
  let totalUnits = 0;
  let model: string | null = null;
  let provider: string | null = null;
  let isByok = false;

  try {
    for (let i = 0; i < clean.length; i += batchSize) {
      const slice = clean.slice(i, i + batchSize);
      const res = record(await ai.embed(slice, {
        ...(opts.model ? { model: opts.model } : {}),
        ...(opts.provider ? { provider: opts.provider } : {}),
        ...(opts.signal ? { signal: opts.signal } : {}),
      }));
      if (!Array.isArray(res.embeddings) || res.embeddings.length !== slice.length) {
        throw new Error('Embedding response length did not match requested batch size.');
      }
      embeddings.push(...res.embeddings as number[][]);
      totalUnits += count(res.unitsCharged);
      model = text(res.model) ?? model;
      provider = text(res.provider) ?? provider;
      isByok = Boolean(res.isByok);
    }
    return {
      source: 'page-ai' as const,
      model: model || opts.model || 'unknown',
      provider,
      isByok,
      dimensions: embeddings[0]?.length ?? 0,
      embeddings,
      unitsCharged: totalUnits,
    };
  } catch (err) {
    const fallback = opts.fallbackEmbed;
    if (!fallback || opts.signal?.aborted) throw err;
    const localVectors = clean.map(value => fallback(value));
    return {
      source: 'local-fallback' as const,
      model: opts.fallbackModelName || 'local-hash-v1',
      provider: 'local',
      isByok: false,
      dimensions: localVectors[0]?.length ?? 0,
      embeddings: localVectors,
      unitsCharged: 0,
      fallbackReason: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Stream chat tokens with `ai.chatStream` (Server-Sent Events), or use the single
 * JSON reply of `ai.chat()` where a client has no streaming method. Only `delta`
 * events are answer text; `thinking` events stay out of the draft. A stream error
 * rejects. Keeps partial output in UI callbacks and never writes durable state.
 */
export async function streamOrCompleteChat(
  ai: Pick<PageAiClient, 'chat'> & Partial<Pick<PageAiClient, 'chatStream'>>,
  input: Record<string, unknown>,
  opts: { onDelta?: (delta: string) => void; signal?: AbortSignal } = {},
) {
  const onDelta = opts.onDelta ?? (() => {});
  const callOpts = opts.signal ? { signal: opts.signal } : undefined;
  if (ai.chatStream) {
    let accumulated = '';
    const res = record(await ai.chatStream(input, event => {
      if (event.type === 'delta' && typeof event.delta === 'string') {
        accumulated += event.delta;
        onDelta(event.delta);
      }
    }, callOpts));
    return { text: text(res.text) || accumulated, streamed: true, ...billing(res) };
  }

  const res = record(await ai.chat(input, callOpts));
  const reply = text(res.text) ?? '';
  if (reply) onDelta(reply);
  return { text: reply, streamed: false, ...billing(res) };
}

/**
 * Transcribe bounded audio (`<= 10 MiB`) via `ai.transcribe()` into an editable
 * local draft. Never submits a durable command automatically.
 */
export async function transcribeToReviewedDraft(
  ai: Pick<PageAiClient, 'transcribe'>,
  audio: Blob | Uint8Array | string,
  opts: { mimeType?: string; language?: string; prompt?: string; maxBytes?: number; signal?: AbortSignal } = {},
) {
  const limit = Math.min(MAX_AUDIO_BYTES, Math.max(1024, Math.floor(opts.maxBytes ?? MAX_AUDIO_BYTES)));
  const size = typeof audio === 'string'
    ? Math.ceil(audio.length * 0.75)
    : audio instanceof Uint8Array
      ? audio.byteLength
      : (typeof Blob !== 'undefined' && audio instanceof Blob ? audio.size : -1);
  if (size <= 0) throw new RangeError('Audio payload must be non-empty.');
  if (size > limit) throw new RangeError(`Audio payload exceeds ${Math.round(limit / (1024 * 1024))} MiB limit.`);

  const res = record(await ai.transcribe(audio, {
    ...(opts.mimeType ? { mimeType: opts.mimeType } : {}),
    ...(opts.language ? { language: opts.language } : {}),
    ...(opts.prompt ? { prompt: opts.prompt } : {}),
    ...(opts.signal ? { signal: opts.signal } : {}),
  }));
  return {
    draftText: (text(res.text) ?? '').trim(),
    language: text(res.language) ?? opts.language ?? null,
    ...billing(res),
    requiresReview: true,
  };
}
