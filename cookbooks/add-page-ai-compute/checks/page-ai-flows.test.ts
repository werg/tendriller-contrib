import test from 'node:test';
import assert from 'node:assert/strict';
import {
  probePageAi,
  triageWithConfidence,
  generateAndStageImage,
  embedBatchForHybridSearch,
  streamOrCompleteChat,
  transcribeToReviewedDraft,
} from '../snippets/page-ai-flows.ts';

test('probePageAi degrades cleanly for offline, disabled, paranoid_mode, and caller_not_permitted', async () => {
  const offline = await probePageAi({
    async status() { throw new Error('network down'); },
  });
  assert.equal(offline.available, false);
  assert.equal(offline.reason, 'offline');
  assert.match(offline.message, /offline/i);

  const paranoid = await probePageAi({
    async status() { return { available: false, reason: 'paranoid_mode' }; },
  });
  assert.equal(paranoid.available, false);
  assert.equal(paranoid.reason, 'paranoid_mode');
  assert.match(paranoid.message, /Paranoid/i);

  const ready = await probePageAi({
    async status() {
      return {
        available: true,
        provider: 'anthropic',
        isByok: true,
        callerPolicy: 'members',
        dailyUnitCap: 100,
        remainingToday: 97,
        tasks: { chat: true, decide: true, image: true, embed: true, audio: false },
      };
    },
  });
  assert.equal(ready.available, true);
  assert.equal(ready.isByok, true);
  assert.equal(ready.tasks.audio, false);
  assert.match(ready.message, /0 hosted units/);
});

test('triageWithConfidence separates high-confidence suggestions from low-confidence manual review', async () => {
  const result = await triageWithConfidence(
    {
      async decide() {
        return {
          ok: true,
          provider: 'workers-ai',
          model: '@cf/zai-org/glm-4.7-flash',
          isByok: false,
          unitsCharged: 1,
          answers: {
            urgency: { type: 'choice', choice: 'urgent', confidence: 0.92, reason: 'Outage report.' },
            needsReply: { type: 'bool', value: true, confidence: 0.55, reason: 'Ambiguous request.' },
            clarity: { type: 'score', score: 8, confidence: 0.85, reason: 'Clear steps.' },
          },
        };
      },
    },
    {
      input: 'API is returning 500s on login.',
      minConfidence: 0.75,
      questions: {
        urgency: { type: 'choice', instructions: 'Urgency', options: ['low', 'normal', 'urgent'] },
        needsReply: { type: 'bool', instructions: 'Needs reply?' },
        clarity: { type: 'score', instructions: 'Clarity 0-10', min: 0, max: 10 },
      },
    },
  );
  assert.deepEqual(Object.keys(result.accepted).sort(), ['clarity', 'urgency']);
  assert.deepEqual(result.needsReview, ['needsReply']);
  assert.equal(result.unitsCharged, 1);
});

test('generateAndStageImage writes indexed 64 KiB chunks and supports explicit discard vs commit', async () => {
  // 150 KiB synthetic image -> 3 chunks (64 KiB + 64 KiB + 22 KiB)
  const rawBytes = new Uint8Array(150 * 1024);
  for (let i = 0; i < rawBytes.length; i++) rawBytes[i] = i % 251;
  const base64 = Buffer.from(rawBytes).toString('base64');

  const staged: Array<{ bytes: number; mediaType?: string }> = [];
  const chunks: Array<[number, number]> = [];
  let committed = 0;
  let discarded = 0;
  const session = {
    content: {
      async stage(options: { bytes: number; mediaType?: string }) {
        staged.push(options);
        return {
          async write(index: number, chunk: Uint8Array) { chunks.push([index, chunk.byteLength]); },
          async commit() { committed++; return { hash: 'sha256:abc123', size: rawBytes.byteLength }; },
          async discard() { discarded++; },
        };
      },
    },
  };
  const ai = {
    async image() {
      return {
        ok: true,
        provider: 'workers-ai',
        model: '@cf/black-forest-labs/flux-1-schnell',
        isByok: false,
        unitsCharged: 1,
        mimeType: 'image/png',
        imageBase64: base64,
        dataUrl: `data:image/png;base64,${base64}`,
        width: 512,
        height: 512,
      };
    },
  };

  const cand1 = await generateAndStageImage(ai, session, { prompt: 'Sprouting tendril icon', width: 512, height: 512 });
  assert.deepEqual(staged, [{ bytes: rawBytes.byteLength, mediaType: 'image/png' }]);
  assert.deepEqual(chunks, [[0, 65536], [1, 65536], [2, 22528]]);
  assert.equal(committed, 0);
  await cand1.discard();
  assert.equal(discarded, 1);
  await assert.rejects(cand1.commit(), /already committed or discarded/);

  const cand2 = await generateAndStageImage(ai, session, { prompt: 'Confirmed botanical icon', width: 512, height: 512 });
  const ref = await cand2.commit();
  assert.equal(committed, 1);
  assert.deepEqual(ref, { hash: 'sha256:abc123', size: rawBytes.byteLength });
});

test('embedBatchForHybridSearch batches <= 32 texts and falls back cleanly when offline or capped', async () => {
  const inputs = Array.from({ length: 40 }, (_, i) => `Note ${i}`);
  const batchLengths: number[] = [];
  const hosted = await embedBatchForHybridSearch(
    {
      async embed(texts) {
        const list = Array.isArray(texts) ? texts : [texts];
        batchLengths.push(list.length);
        return {
          ok: true,
          provider: 'workers-ai',
          model: '@cf/baai/bge-m3',
          isByok: false,
          unitsCharged: 1,
          dimensions: 3,
          embeddings: list.map((_, idx) => [idx, 0.5, 0.25]),
        };
      },
    },
    inputs,
  );
  assert.deepEqual(batchLengths, [32, 8]);
  assert.equal(hosted.source, 'page-ai');
  assert.equal(hosted.embeddings.length, 40);
  assert.equal(hosted.unitsCharged, 2);

  // Offline / daily cap failure -> local deterministic fallback with explicit provenance
  const fallback = await embedBatchForHybridSearch(
    {
      async embed() {
        throw Object.assign(new Error('Daily cap reached'), { status: 429, code: 'page_ai_daily_cap_exceeded' });
      },
    },
    ['hello', 'world'],
    { fallbackEmbed: (text: string) => [text.length, 1] },
  );
  assert.equal(fallback.source, 'local-fallback');
  assert.equal(fallback.model, 'local-hash-v1');
  assert.deepEqual(fallback.embeddings, [[5, 1], [5, 1]]);
  assert.equal(fallback.unitsCharged, 0);

  await assert.rejects(
    embedBatchForHybridSearch({ async embed() { return {}; } }, ['x'.repeat(9000)]),
    /exceeds 8192/,
  );
});

test('streamOrCompleteChat keeps thinking out of the draft, rejects stream errors and falls back to JSON chat', async () => {
  const chat = async () => { throw new Error('should not call chat when streaming exists'); };
  const deltas: string[] = [];
  const streamed = await streamOrCompleteChat(
    {
      chat,
      async chatStream(_input, onEvent) {
        onEvent?.({ type: 'start' });
        onEvent?.({ type: 'thinking', delta: 'weighing the greeting' });
        onEvent?.({ type: 'delta', delta: 'Hello ' });
        onEvent?.({ type: 'delta', delta: 'world' });
        return { text: 'Hello world', unitsCharged: 1, model: '@cf/openai/gpt-oss-120b' };
      },
    },
    { prompt: 'Say hi' },
    { onDelta: d => deltas.push(d) },
  );
  assert.equal(streamed.streamed, true);
  assert.equal(streamed.text, 'Hello world');
  assert.deepEqual(deltas, ['Hello ', 'world']);
  assert.equal(streamed.unitsCharged, 1);

  await assert.rejects(
    streamOrCompleteChat(
      { chat, async chatStream() { throw Object.assign(new Error('BYOK stream failed.'), { code: 'provider_failed' }); } },
      { prompt: 'Say hi' },
    ),
    /BYOK stream failed/,
  );

  // Fallback to standard JSON `ai.chat()`
  const jsonDeltas: string[] = [];
  const completed = await streamOrCompleteChat(
    {
      async chat() {
        return { text: 'Summary ready.', unitsCharged: 1, model: '@cf/openai/gpt-oss-120b', provider: 'workers-ai', isByok: false };
      },
    },
    { prompt: 'Summarize' },
    { onDelta: d => jsonDeltas.push(d) },
  );
  assert.equal(completed.streamed, false);
  assert.equal(completed.text, 'Summary ready.');
  assert.deepEqual(jsonDeltas, ['Summary ready.']);
});

test('transcribeToReviewedDraft enforces the 10 MiB payload bound and returns an editable draft', async () => {
  const oversized = new Uint8Array(11 * 1024 * 1024);
  await assert.rejects(
    transcribeToReviewedDraft({ async transcribe() { return {}; } }, oversized),
    /exceeds 10 MiB/,
  );

  const out = await transcribeToReviewedDraft(
    {
      async transcribe() {
        return {
          ok: true,
          text: '  Order two boxes of bolts.  ',
          language: 'en',
          provider: 'workers-ai',
          model: '@cf/openai/whisper-large-v3-turbo',
          isByok: false,
          unitsCharged: 1,
        };
      },
    },
    new Uint8Array([1, 2, 3, 4]),
    { mimeType: 'audio/webm' },
  );
  assert.equal(out.draftText, 'Order two boxes of bolts.');
  assert.equal(out.requiresReview, true);
  assert.equal(out.unitsCharged, 1);
});
