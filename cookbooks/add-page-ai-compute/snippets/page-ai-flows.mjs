// Adaptable browser helpers wrapping `@tendriller/kit/helpers/ai` (`createPageAi`).
// Keeps AI output as reviewable local drafts, stages generated images into Chronolog
// CAS in bounded <= 64 KiB chunks, batches embeddings for sqlite-vec, and degrades
// cleanly offline or when Page AI Compute is disabled / in Paranoid mode.

const MAX_CAS_CHUNK_BYTES = 64 * 1024;
const MAX_EMBED_BATCH = 32;
const MAX_EMBED_CHARS = 8_192;
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

/**
 * Structural subset of `createPageAi()` from `@tendriller/kit/helpers/ai`,
 * with optional `chatStream` when a host/kit exposes SSE streaming.
 * @typedef {ReturnType<typeof import('@tendriller/kit/helpers/ai').createPageAi> & {
 *   chatStream?: (
 *     input: Record<string, unknown>,
 *     onEvent: (event: { type?: string, delta?: string, text?: string, [key: string]: unknown }) => void,
 *     callOpts?: { signal?: AbortSignal },
 *   ) => Promise<any>,
 * }} PageAiClient
 */

/**
 * @typedef {{
 *   write(chunk: Uint8Array): Promise<void>,
 *   commit(): Promise<unknown>,
 *   discard?: () => Promise<void> | void,
 * }} StagedContentUpload
 *
 * @typedef {{
 *   content: {
 *     stage(options: { mimeType: string, size?: number }): Promise<StagedContentUpload>,
 *   },
 * }} ContentStagingSession
 */

/** @type {Readonly<Record<string, string>>} */
const UNAVAILABLE_MESSAGES = Object.freeze({
  offline: 'Working offline — local editing and Save remain available; AI helpers resume when reconnected.',
  disabled: 'Page AI Compute is disabled on this page. The owner can enable it at /dashboard/cloud-agents.',
  paranoid_mode: 'Paranoid mode is active — hosted AI compute is disabled by design.',
  caller_not_permitted: 'AI helpers on this page are restricted by the owner’s caller policy.',
  premium_required: 'Page AI Compute requires a Pro, Team, or Self-Hosted plan.',
  unclaimed_page: 'Claim this page before enabling Page AI Compute.',
});

/**
 * Probe `GET /_tendril/ai` via `createPageAi().status()` and return normalized UI state.
 * Never throws when offline or unreachable.
 * @param {Pick<PageAiClient, 'status'>} ai
 * @param {{ signal?: AbortSignal }} [opts]
 */
export async function probePageAi(ai, opts = {}) {
  let raw;
  try {
    raw = await ai.status(opts);
  } catch {
    raw = { available: false, reason: 'offline' };
  }
  if (!raw || raw.available !== true) {
    const reason = typeof raw?.reason === 'string' ? raw.reason : 'unavailable';
    return {
      available: false,
      reason,
      message: UNAVAILABLE_MESSAGES[reason] || `AI helpers are currently unavailable (${reason}).`,
      tasks: { chat: false, decide: false, image: false, embed: false, audio: false },
      remainingToday: 0,
      isByok: false,
      provider: null,
    };
  }
  return {
    available: true,
    reason: 'ready',
    message: raw.isByok
      ? `AI helpers ready (${raw.provider}, BYOK · 0 hosted units).`
      : `AI helpers ready (${raw.provider} · ${raw.remainingToday ?? 0} daily units left).`,
    tasks: {
      chat: Boolean(raw.tasks?.chat),
      decide: Boolean(raw.tasks?.decide),
      image: Boolean(raw.tasks?.image),
      embed: Boolean(raw.tasks?.embed),
      audio: Boolean(raw.tasks?.audio),
    },
    remainingToday: typeof raw.remainingToday === 'number' ? raw.remainingToday : 0,
    dailyUnitCap: typeof raw.dailyUnitCap === 'number' ? raw.dailyUnitCap : 0,
    isByok: Boolean(raw.isByok),
    provider: typeof raw.provider === 'string' ? raw.provider : null,
    callerPolicy: typeof raw.callerPolicy === 'string' ? raw.callerPolicy : 'owner_only',
  };
}

/**
 * Run structured `ai.decide()` and partition high-confidence suggestions from
 * uncertain items that must stay in manual review. Never commits a Chronolog command.
 * @param {Pick<PageAiClient, 'decide'>} ai
 * @param {{
 *   input: unknown,
 *   questions?: Record<string, Record<string, unknown>>,
 *   question?: string,
 *   options?: string[] | Record<string, string>,
 *   type?: 'choice' | 'bool' | 'score',
 *   minConfidence?: number,
 *   signal?: AbortSignal,
 * }} params
 */
export async function triageWithConfidence(ai, params) {
  const minConfidence = typeof params.minConfidence === 'number'
    ? Math.max(0, Math.min(1, params.minConfidence))
    : 0.75;
  /** @type {Record<string, unknown>} */
  const payload = { input: params.input };
  if (params.questions) payload.questions = params.questions;
  else {
    payload.question = params.question;
    if (params.options) payload.options = params.options;
    if (params.type) payload.type = params.type;
  }

  const res = await ai.decide(payload, params.signal ? { signal: params.signal } : undefined);
  /** @type {Record<string, { confidence?: number, [key: string]: unknown }>} */
  const answers = (res && typeof res.answers === 'object' && res.answers)
    ? res.answers
    : (res?.decision ? { decision: res.decision } : {});

  /** @type {Record<string, Record<string, unknown>>} */
  const accepted = Object.create(null);
  /** @type {string[]} */
  const needsReview = [];
  for (const [key, entry] of Object.entries(answers)) {
    const conf = typeof entry?.confidence === 'number' ? entry.confidence : 0;
    if (conf >= minConfidence) accepted[key] = entry;
    else needsReview.push(key);
  }
  return {
    accepted,
    needsReview,
    answers,
    unitsCharged: typeof res?.unitsCharged === 'number' ? res.unitsCharged : 0,
    model: typeof res?.model === 'string' ? res.model : null,
    provider: typeof res?.provider === 'string' ? res.provider : null,
    isByok: Boolean(res?.isByok),
  };
}

/** @param {string} raw */
export function decodeBase64ToBytes(raw) {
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
 * bounded `<= 64 KiB` chunks, and return an explicit `commit` / `discard`
 * review handle. Nothing is committed until the person confirms.
 * @param {Pick<PageAiClient, 'image'>} ai
 * @param {ContentStagingSession} session
 * @param {{
 *   prompt: string,
 *   negativePrompt?: string,
 *   width?: number,
 *   height?: number,
 *   steps?: number,
 *   seed?: number,
 *   model?: string,
 *   provider?: string,
 *   chunkBytes?: number,
 *   signal?: AbortSignal,
 * }} params
 */
export async function generateAndStageImage(ai, session, params) {
  const prompt = String(params.prompt ?? '').trim();
  if (!prompt || prompt.length > 2_000) {
    throw new RangeError('Image prompt must be 1–2000 characters.');
  }
  const chunkSize = Math.max(1024, Math.min(MAX_CAS_CHUNK_BYTES, Math.floor(params.chunkBytes ?? MAX_CAS_CHUNK_BYTES)));
  const res = await ai.image(
    {
      prompt,
      ...(params.negativePrompt ? { negativePrompt: params.negativePrompt } : {}),
      ...(params.width ? { width: params.width } : {}),
      ...(params.height ? { height: params.height } : {}),
      ...(params.steps ? { steps: params.steps } : {}),
      ...(typeof params.seed === 'number' ? { seed: params.seed } : {}),
      ...(params.model ? { model: params.model } : {}),
      ...(params.provider ? { provider: params.provider } : {}),
    },
    params.signal ? { signal: params.signal } : undefined,
  );

  const mimeType = typeof res?.mimeType === 'string' && res.mimeType.startsWith('image/')
    ? res.mimeType
    : 'image/png';
  const base64 = typeof res?.imageBase64 === 'string' ? res.imageBase64 : '';
  if (!base64) throw new Error('Page AI image response did not include imageBase64.');
  const bytes = decodeBase64ToBytes(base64);
  if (bytes.byteLength === 0) throw new Error('Generated image payload was empty.');

  const upload = await session.content.stage({ mimeType, size: bytes.byteLength });
  let settled = false;
  try {
    for (let offset = 0; offset < bytes.byteLength; offset += chunkSize) {
      if (params.signal?.aborted) {
        settled = true;
        await upload.discard?.();
        throw new Error('Image staging aborted.');
      }
      await upload.write(bytes.subarray(offset, Math.min(bytes.byteLength, offset + chunkSize)));
    }
  } catch (err) {
    if (!settled) {
      settled = true;
      await upload.discard?.();
    }
    throw err;
  }

  return Object.freeze({
    prompt,
    mimeType,
    byteLength: bytes.byteLength,
    width: typeof res.width === 'number' ? res.width : (params.width ?? 1024),
    height: typeof res.height === 'number' ? res.height : (params.height ?? 1024),
    previewDataUrl: typeof res.dataUrl === 'string' ? res.dataUrl : `data:${mimeType};base64,${base64}`,
    unitsCharged: typeof res.unitsCharged === 'number' ? res.unitsCharged : 0,
    model: typeof res.model === 'string' ? res.model : null,
    provider: typeof res.provider === 'string' ? res.provider : null,
    isByok: Boolean(res.isByok),
    async commit() {
      if (settled) throw new Error('Staged image candidate was already committed or discarded.');
      settled = true;
      return upload.commit();
    },
    async discard() {
      if (settled) return;
      settled = true;
      await upload.discard?.();
    },
  });
}

/**
 * Compute embeddings in bounded batches (`<= 32` texts, `<= 8,192` chars each)
 * for `sqlite-vec` hybrid search. When Page AI is unavailable or rate-limited
 * and a `fallbackEmbed` function is supplied, returns local fallback vectors
 * labeled honestly with `source: 'local-fallback'`.
 * @param {Pick<PageAiClient, 'embed'>} ai
 * @param {readonly string[]} texts
 * @param {{
 *   maxBatchSize?: number,
 *   model?: string,
 *   provider?: string,
 *   fallbackEmbed?: (text: string) => number[],
 *   fallbackModelName?: string,
 *   signal?: AbortSignal,
 * }} [opts]
 */
export async function embedBatchForHybridSearch(ai, texts, opts = {}) {
  if (!Array.isArray(texts) || texts.length === 0) {
    throw new RangeError('Provide at least one non-empty string to embed.');
  }
  const clean = texts.map((t, index) => {
    const trimmed = String(t ?? '').trim();
    if (!trimmed) throw new RangeError(`Text at index ${index} must be non-empty.`);
    if (trimmed.length > MAX_EMBED_CHARS) {
      throw new RangeError(`Text at index ${index} exceeds ${MAX_EMBED_CHARS} characters.`);
    }
    return trimmed;
  });

  const batchSize = Math.max(1, Math.min(MAX_EMBED_BATCH, Math.floor(opts.maxBatchSize ?? MAX_EMBED_BATCH)));
  /** @type {number[][]} */
  const embeddings = [];
  let totalUnits = 0;
  /** @type {string | null} */
  let model = null;
  /** @type {string | null} */
  let provider = null;
  let isByok = false;

  try {
    for (let i = 0; i < clean.length; i += batchSize) {
      const slice = clean.slice(i, i + batchSize);
      const res = await ai.embed(slice, {
        ...(opts.model ? { model: opts.model } : {}),
        ...(opts.provider ? { provider: opts.provider } : {}),
        ...(opts.signal ? { signal: opts.signal } : {}),
      });
      if (!Array.isArray(res?.embeddings) || res.embeddings.length !== slice.length) {
        throw new Error('Embedding response length did not match requested batch size.');
      }
      embeddings.push(...res.embeddings);
      totalUnits += typeof res.unitsCharged === 'number' ? res.unitsCharged : 0;
      if (typeof res.model === 'string') model = res.model;
      if (typeof res.provider === 'string') provider = res.provider;
      isByok = Boolean(res.isByok);
    }
    return {
      source: /** @type {'page-ai'} */ ('page-ai'),
      model: model || opts.model || 'unknown',
      provider,
      isByok,
      dimensions: embeddings[0]?.length ?? 0,
      embeddings,
      unitsCharged: totalUnits,
    };
  } catch (err) {
    if (typeof opts.fallbackEmbed !== 'function' || opts.signal?.aborted) throw err;
    const localVectors = clean.map(text => opts.fallbackEmbed ? opts.fallbackEmbed(text) : []);
    return {
      source: /** @type {'local-fallback'} */ ('local-fallback'),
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
 * Parse a `text/event-stream` response into incremental text deltas.
 * @param {Response} response
 * @param {(delta: string) => void} onDelta
 * @param {AbortSignal} [signal]
 */
async function readSseChatStream(response, onDelta, signal) {
  if (!response.body) throw new Error('Streaming response had no readable body.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  /** @type {Record<string, unknown> | null} */
  let finalMeta = null;

  try {
    for (;;) {
      if (signal?.aborted) {
        await reader.cancel();
        throw new Error('Chat stream aborted.');
      }
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        /** @type {Record<string, unknown>} */
        let parsed;
        try { parsed = JSON.parse(payload); }
        catch { continue; }
        const delta = typeof parsed.delta === 'string'
          ? parsed.delta
          : typeof parsed.token === 'string'
            ? parsed.token
            : '';
        if (delta) {
          fullText += delta;
          onDelta(delta);
        }
        if (parsed.type === 'done' || parsed.done === true || typeof parsed.unitsCharged === 'number') {
          finalMeta = parsed;
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
  return { text: fullText, meta: finalMeta };
}

/**
 * Stream chat tokens when the kit (`ai.chatStream`) or host (`text/event-stream`)
 * supports SSE, or fall back seamlessly to standard JSON `ai.chat()`.
 * Keeps partial output in ephemeral UI callbacks—never writes durable state.
 * @param {Pick<PageAiClient, 'chat' | 'chatStream'>} ai
 * @param {Record<string, unknown>} input
 * @param {{
 *   onDelta?: (delta: string) => void,
 *   base?: string,
 *   fetch?: typeof globalThis.fetch,
 *   signal?: AbortSignal,
 * }} [opts]
 */
export async function streamOrCompleteChat(ai, input, opts = {}) {
  const onDelta = opts.onDelta ?? (() => {});
  if (typeof ai.chatStream === 'function') {
    let accumulated = '';
    const res = await ai.chatStream(
      { ...input, stream: true },
      event => {
        const delta = typeof event?.delta === 'string' ? event.delta : '';
        if (delta) {
          accumulated += delta;
          onDelta(delta);
        }
      },
      opts.signal ? { signal: opts.signal } : undefined,
    );
    const text = typeof res?.text === 'string' && res.text ? res.text : accumulated;
    return {
      text,
      streamed: true,
      unitsCharged: typeof res?.unitsCharged === 'number' ? res.unitsCharged : 0,
      model: typeof res?.model === 'string' ? res.model : null,
      provider: typeof res?.provider === 'string' ? res.provider : null,
      isByok: Boolean(res?.isByok),
    };
  }

  if (typeof opts.fetch === 'function') {
    const base = opts.base ? (opts.base.endsWith('/') ? opts.base : `${opts.base}/`) : './';
    const res = await opts.fetch(`${base}_tendril/ai/chat`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream, application/json' },
      body: JSON.stringify({ ...input, stream: true }),
      ...(opts.signal ? { signal: opts.signal } : {}),
    });
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('text/event-stream')) {
      const { text, meta } = await readSseChatStream(res, onDelta, opts.signal);
      return {
        text,
        streamed: true,
        unitsCharged: typeof meta?.unitsCharged === 'number' ? meta.unitsCharged : 0,
        model: typeof meta?.model === 'string' ? meta.model : null,
        provider: typeof meta?.provider === 'string' ? meta.provider : null,
        isByok: Boolean(meta?.isByok),
      };
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const err = /** @type {Error & { status?: number, code?: string }} */ (
        new Error(data?.error?.message || `Page AI chat failed (${res.status})`)
      );
      err.status = res.status;
      err.code = data?.error?.code || 'page_ai_failed';
      throw err;
    }
    const text = typeof data?.text === 'string' ? data.text : '';
    if (text) onDelta(text);
    return {
      text,
      streamed: false,
      unitsCharged: typeof data?.unitsCharged === 'number' ? data.unitsCharged : 0,
      model: typeof data?.model === 'string' ? data.model : null,
      provider: typeof data?.provider === 'string' ? data.provider : null,
      isByok: Boolean(data?.isByok),
    };
  }

  const res = await ai.chat(input, opts.signal ? { signal: opts.signal } : undefined);
  const text = typeof res?.text === 'string' ? res.text : '';
  if (text) onDelta(text);
  return {
    text,
    streamed: false,
    unitsCharged: typeof res?.unitsCharged === 'number' ? res.unitsCharged : 0,
    model: typeof res?.model === 'string' ? res.model : null,
    provider: typeof res?.provider === 'string' ? res.provider : null,
    isByok: Boolean(res?.isByok),
  };
}

/**
 * Transcribe bounded audio (`<= 10 MiB`) via `ai.transcribe()` into an editable
 * local draft. Never submits a durable command automatically.
 * @param {Pick<PageAiClient, 'transcribe'>} ai
 * @param {Blob | Uint8Array | string} audio
 * @param {{ mimeType?: string, language?: string, prompt?: string, maxBytes?: number, signal?: AbortSignal }} [opts]
 */
export async function transcribeToReviewedDraft(ai, audio, opts = {}) {
  const limit = Math.min(MAX_AUDIO_BYTES, Math.max(1024, Math.floor(opts.maxBytes ?? MAX_AUDIO_BYTES)));
  const size = typeof audio === 'string'
    ? Math.ceil(audio.length * 0.75)
    : audio instanceof Uint8Array
      ? audio.byteLength
      : (typeof Blob !== 'undefined' && audio instanceof Blob ? audio.size : -1);
  if (size <= 0) throw new RangeError('Audio payload must be non-empty.');
  if (size > limit) throw new RangeError(`Audio payload exceeds ${Math.round(limit / (1024 * 1024))} MiB limit.`);

  const res = await ai.transcribe(audio, {
    ...(opts.mimeType ? { mimeType: opts.mimeType } : {}),
    ...(opts.language ? { language: opts.language } : {}),
    ...(opts.prompt ? { prompt: opts.prompt } : {}),
    ...(opts.signal ? { signal: opts.signal } : {}),
  });
  return {
    draftText: typeof res?.text === 'string' ? res.text.trim() : '',
    language: typeof res?.language === 'string' ? res.language : (opts.language ?? null),
    unitsCharged: typeof res?.unitsCharged === 'number' ? res.unitsCharged : 0,
    model: typeof res?.model === 'string' ? res.model : null,
    provider: typeof res?.provider === 'string' ? res.provider : null,
    isByok: Boolean(res?.isByok),
    requiresReview: true,
  };
}
